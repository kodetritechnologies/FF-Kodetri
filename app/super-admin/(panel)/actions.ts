"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Types } from "mongoose";
import { z } from "zod";
import { hashPassword, passwordSchema, verifyPassword } from "@/lib/auth/password";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { isId, linesOf, typeFrom, withDescendants, wouldLoop } from "@/lib/master/common";
import { createWebsiteSsoUrl, requireSuperAdmin } from "@/lib/platform/auth";
import { addCustomDomain, removeCustomDomain, setPrimaryDomainForWebsite, verifyCustomDomain } from "@/lib/platform/domains";
import { syncHostMap } from "@/lib/platform/host-map";
import { createAndSeedWebsite, deleteWebsiteCompletely, sanitizeSiteSlug } from "@/lib/platform/seed-website";
import { clearWebsiteLookupCache } from "@/lib/tenant/context";
import {
  assignCategoriesToTheme,
  setThemeApprovalStatus,
  uniqueThemeCategorySlug,
} from "@/lib/theme/categories";
import { deleteCatalogTheme, deleteStarterTheme } from "@/lib/theme/upload";
import { Admin } from "@/models/Admin";
import { Domain } from "@/models/Domain";
import { Role } from "@/models/Role";
import { SuperAdmin } from "@/models/SuperAdmin";
import { ThemeCategory } from "@/models/ThemeCategory";
import { ThemeMeta } from "@/models/ThemeMeta";
import { Website } from "@/models/Website";
import { runWithoutWebsiteScope } from "@/lib/tenant/context";

function refreshSuperAdmin() {
  revalidatePath("/super-admin", "layout");
  revalidatePath("/super-admin/admins");
  revalidatePath("/super-admin/websites");
  revalidatePath("/super-admin/categories");
  revalidatePath("/super-admin/theme-categories");
  revalidatePath("/super-admin/themes");
  revalidatePath("/admin/register");
}

function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

const createAdminSchema = z.object({
  websiteId: z.string().regex(/^[0-9a-f]{24}$/, "Pick a website"),
  first_name: z.string().trim().min(1, "First name is required").max(80),
  last_name: z.string().trim().max(80).default(""),
  email: z.email("Enter a valid email"),
  password: passwordSchema,
  phone: z.string().trim().max(30).default(""),
});

export async function createAdminAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireSuperAdmin();
  const parsed = createAdminSchema.safeParse({
    websiteId: formData.get("websiteId"),
    first_name: formData.get("first_name"),
    last_name: formData.get("last_name") ?? "",
    email: formData.get("email"),
    password: formData.get("password"),
    phone: formData.get("phone") ?? "",
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  await connectDb();
  const email = parsed.data.email.toLowerCase().trim();
  const isPrimary = formData.get("is_primary") === "on";
  const site = await Website.findById(parsed.data.websiteId).lean();
  if (!site) return { error: "Website not found." };

  const passwordHash = await hashPassword(parsed.data.password);
  let createdId = "";
  let duplicate = false;

  await runWithoutWebsiteScope(async () => {
    const exists = await Admin.exists({ website_id: site._id, email, deleted_at: null });
    if (exists) {
      duplicate = true;
      return;
    }

    let role = await Role.findOne({ website_id: site._id, slug: "administrator" }).lean();
    if (!role) {
      role = await Role.findOne({ website_id: site._id, full_access: true }).lean();
    }
    if (!role) {
      role = await Role.findOneAndUpdate(
        { website_id: site._id, slug: "administrator" },
        {
          $set: {
            website_id: site._id,
            name: "Administrator",
            description: "Full access to everything",
            full_access: true,
            is_system: true,
          },
        },
        { upsert: true, returnDocument: "after" },
      ).lean();
    }

    const doc = await new Admin({
      website_id: site._id,
      email,
      password_hash: passwordHash,
      first_name: parsed.data.first_name,
      last_name: parsed.data.last_name,
      phone: parsed.data.phone,
      role: role!._id,
      is_primary: isPrimary,
      status: "active",
      email_verified_at: new Date(),
    }).save();
    createdId = String(doc._id);

    if (isPrimary) {
      await Admin.updateMany(
        { website_id: site._id, _id: { $ne: doc._id }, is_primary: true },
        { $set: { is_primary: false } },
      );
      await Website.updateOne(
        { _id: site._id },
        { $set: { admin_id: doc._id, admin_email: doc.email } },
      );
    }
  });

  if (duplicate) {
    return { fieldErrors: { email: "An admin with this email already exists on that website." } };
  }

  clearWebsiteLookupCache();
  await syncHostMap();
  refreshSuperAdmin();
  redirect(`/super-admin/admins/${createdId}`);
}

export async function updateAdminAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireSuperAdmin();
  const id = String(formData.get("id") ?? "");
  if (!/^[0-9a-f]{24}$/.test(id)) return { error: "Admin not found." };

  const schema = z.object({
    first_name: z.string().trim().min(1, "First name is required").max(80),
    last_name: z.string().trim().max(80).default(""),
    phone: z.string().trim().max(30).default(""),
  });
  const parsed = schema.safeParse({
    first_name: formData.get("first_name"),
    last_name: formData.get("last_name") ?? "",
    phone: formData.get("phone") ?? "",
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  await connectDb();
  await runWithoutWebsiteScope(async () => {
    await Admin.updateOne({ _id: id }, { $set: parsed.data });
  });
  clearWebsiteLookupCache();
  await syncHostMap();
  refreshSuperAdmin();
  return { ok: true, message: "Admin updated." };
}

export async function toggleAdminStatusAction(formData: FormData): Promise<void> {
  await requireSuperAdmin();
  const id = String(formData.get("id") ?? "");
  if (!/^[0-9a-f]{24}$/.test(id)) return;
  await connectDb();
  await runWithoutWebsiteScope(async () => {
    const admin = await Admin.findById(id);
    if (!admin) return;
    admin.status = admin.status === "active" ? "inactive" : "active";
    await admin.save();
  });
  clearWebsiteLookupCache();
  await syncHostMap();
  refreshSuperAdmin();
}

export async function resetAdminPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireSuperAdmin();
  const id = String(formData.get("id") ?? "");
  if (!/^[0-9a-f]{24}$/.test(id)) return { error: "Admin not found." };
  const parsed = z.object({ password: passwordSchema }).safeParse({ password: formData.get("password") });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const passwordHash = await hashPassword(parsed.data.password);
  await connectDb();
  await runWithoutWebsiteScope(async () => {
    await Admin.updateOne({ _id: id }, { $set: { password_hash: passwordHash } });
  });
  return { ok: true, message: "Admin password updated." };
}

const createWebsiteSchema = z.object({
  name: z.string().trim().min(1, "Website name is required").max(120),
  slug: z.string().trim().min(1, "Subdomain slug is required").max(63),
  type: z.enum(["informative", "ecommerce"]).default("informative"),
  theme: z.string().trim().default(""),
  timezone: z.string().trim().default("UTC"),
  defaultLanguage: z.string().trim().default("en"),
  currencyCode: z.string().trim().default("USD"),
  adminFirstName: z.string().trim().min(1, "Admin first name is required").max(80),
  adminLastName: z.string().trim().max(80).default(""),
  adminEmail: z.email("Enter a valid admin email"),
  adminPhone: z.string().trim().max(30).default(""),
  adminPassword: z.string().default(""),
});

export async function superCreateWebsiteAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireSuperAdmin();
  const parsed = createWebsiteSchema.safeParse({
    name: formData.get("name"),
    slug: sanitizeSiteSlug(String(formData.get("slug") ?? "")),
    type: formData.get("type") === "ecommerce" ? "ecommerce" : "informative",
    theme: formData.get("theme") ?? "",
    timezone: formData.get("timezone") ?? "UTC",
    defaultLanguage: formData.get("defaultLanguage") ?? "en",
    currencyCode: formData.get("currencyCode") ?? "USD",
    adminFirstName: formData.get("adminFirstName"),
    adminLastName: formData.get("adminLastName") ?? "",
    adminEmail: formData.get("adminEmail"),
    adminPhone: formData.get("adminPhone") ?? "",
    adminPassword: String(formData.get("adminPassword") ?? ""),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const adminEmail = parsed.data.adminEmail.toLowerCase().trim();
  const rawPassword = parsed.data.adminPassword;

  await connectDb();
  let passwordHash = "";
  if (rawPassword) {
    const pwParsed = passwordSchema.safeParse(rawPassword);
    if (!pwParsed.success) {
      return { fieldErrors: { adminPassword: pwParsed.error.issues[0]?.message ?? "Invalid password" } };
    }
    passwordHash = await hashPassword(pwParsed.data);
  } else {
    await runWithoutWebsiteScope(async () => {
      const existing = await Admin.findOne({ email: adminEmail, deleted_at: null })
        .sort({ is_primary: -1, created_at: 1 })
        .select("+password_hash")
        .lean();
      if (existing?.password_hash) passwordHash = existing.password_hash;
    });
    if (!passwordHash) {
      return {
        fieldErrors: {
          adminPassword: "Password is required for a new admin email.",
        },
      };
    }
  }

  try {
    const site = await createAndSeedWebsite({
      name: parsed.data.name,
      slug: parsed.data.slug,
      type: parsed.data.type,
      theme: parsed.data.theme,
      timezone: parsed.data.timezone,
      defaultLanguage: parsed.data.defaultLanguage,
      currencyCode: parsed.data.currencyCode,
      adminFirstName: parsed.data.adminFirstName,
      adminLastName: parsed.data.adminLastName,
      adminEmail,
      adminPhone: parsed.data.adminPhone,
      adminPasswordHash: passwordHash,
      importSample: formData.get("importSample") === "on",
    });
    refreshSuperAdmin();
    redirect(`/super-admin/websites/${site._id}`);
  } catch (error) {
    if ((error as { digest?: string })?.digest?.startsWith("NEXT_REDIRECT")) throw error;
    return { error: (error as Error).message };
  }
}

export async function superUpdateWebsiteAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireSuperAdmin();
  const id = String(formData.get("id") ?? "");
  if (!/^[0-9a-f]{24}$/.test(id)) return { error: "Website not found." };
  const name = String(formData.get("name") ?? "").trim();
  const adminId = String(formData.get("adminId") ?? "").trim();
  const status = String(formData.get("status") ?? "active");
  if (!name) return { fieldErrors: { name: "Website name is required." } };
  if (!["active", "draft", "suspended"].includes(status)) return { error: "Invalid status." };

  await connectDb();
  const update: Record<string, unknown> = {
    name,
    status: status as "active" | "draft" | "suspended",
  };

  if (/^[0-9a-f]{24}$/.test(adminId)) {
    const targetAdmin = await Admin.findOne({ _id: adminId, website_id: id, deleted_at: null })
      .select("_id email")
      .setOptions({ skipWebsiteScope: true })
      .lean();
    if (!targetAdmin) return { fieldErrors: { adminId: "Select a valid admin on this website." } };
    update.admin_id = targetAdmin._id;
    update.admin_email = targetAdmin.email;
    await runWithoutWebsiteScope(async () => {
      await Admin.updateMany({ website_id: id }, { $set: { is_primary: false } });
      await Admin.updateOne({ _id: targetAdmin._id }, { $set: { is_primary: true } });
    });
  }

  await Website.updateOne({ _id: id }, { $set: update });
  clearWebsiteLookupCache();
  await syncHostMap();
  refreshSuperAdmin();
  return { ok: true, message: "Website updated." };
}

export async function toggleWebsiteStatusAction(formData: FormData): Promise<void> {
  await requireSuperAdmin();
  const id = String(formData.get("id") ?? "");
  if (!/^[0-9a-f]{24}$/.test(id)) return;
  await connectDb();
  const site = await Website.findById(id);
  if (!site) return;
  if (site.status === "suspended") {
    site.status = site.status_before_suspension && site.status_before_suspension !== "suspended" ? site.status_before_suspension : "active";
    site.status_before_suspension = null;
  } else {
    site.status_before_suspension = site.status;
    site.status = "suspended";
  }
  await site.save();
  clearWebsiteLookupCache();
  await syncHostMap();
  refreshSuperAdmin();
}

export async function superOpenSiteAdminAction(formData: FormData): Promise<void> {
  const user = await requireSuperAdmin();
  const id = String(formData.get("id") ?? "");
  const url = await createWebsiteSsoUrl({
    websiteId: id,
    actorType: "super_admin",
    impersonatedBy: user.email,
  });
  redirect(url);
}

export async function superDeleteWebsiteAction(formData: FormData): Promise<void> {
  await requireSuperAdmin();
  const id = String(formData.get("id") ?? "");
  if (!/^[0-9a-f]{24}$/.test(id)) return;
  await deleteWebsiteCompletely(id);
  refreshSuperAdmin();
  redirect("/super-admin/websites");
}

export async function superAddDomainAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireSuperAdmin();
  const websiteId = String(formData.get("websiteId") ?? "");
  const domain = String(formData.get("domain") ?? "");
  await connectDb();
  const site = await Website.findById(websiteId).lean();
  if (!site) return { error: "Website not found." };
  try {
    await addCustomDomain(websiteId, domain);
    refreshSuperAdmin();
    return { ok: true, message: "Domain added. Verify DNS or approve below." };
  } catch (error) {
    return { error: (error as Error).message };
  }
}

export async function superVerifyDomainAction(formData: FormData): Promise<void> {
  await requireSuperAdmin();
  const id = String(formData.get("id") ?? "");
  const approve = formData.get("approve") === "1";
  await verifyCustomDomain(id, approve);
  refreshSuperAdmin();
}

export async function superSetPrimaryDomainAction(formData: FormData): Promise<void> {
  await requireSuperAdmin();
  const websiteId = String(formData.get("websiteId") ?? "");
  const domain = String(formData.get("domain") ?? "");
  await setPrimaryDomainForWebsite(websiteId, domain);
  refreshSuperAdmin();
}

export async function superRemoveDomainAction(formData: FormData): Promise<void> {
  await requireSuperAdmin();
  const id = String(formData.get("id") ?? "");
  await removeCustomDomain(id);
  refreshSuperAdmin();
}

export async function superUpdateAccountAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await requireSuperAdmin();
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { fieldErrors: { name: "Name is required." } };
  await connectDb();
  await SuperAdmin.updateOne({ _id: me.id }, { $set: { name } });
  refreshSuperAdmin();
  return { ok: true, message: "Profile updated." };
}

export async function superChangePasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await requireSuperAdmin();
  const currentPassword = String(formData.get("currentPassword") ?? "");
  const parsed = z
    .object({ newPassword: passwordSchema, confirmPassword: z.string() })
    .refine((v) => v.newPassword === v.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match" })
    .safeParse({ newPassword: formData.get("newPassword"), confirmPassword: formData.get("confirmPassword") });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  await connectDb();
  const user = await SuperAdmin.findById(me.id).select("+password_hash");
  if (!user || !(await verifyPassword(currentPassword, user.password_hash))) {
    return { fieldErrors: { currentPassword: "Current password is incorrect." } };
  }
  user.password_hash = await hashPassword(parsed.data.newPassword);
  await user.save();
  return { ok: true, message: "Password changed." };
}

export async function superCreateOperatorAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireSuperAdmin();
  const parsed = z
    .object({
      name: z.string().trim().min(1, "Name is required").max(120),
      email: z.email("Enter a valid email"),
      password: passwordSchema,
    })
    .safeParse({ name: formData.get("name"), email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  await connectDb();
  const email = parsed.data.email.toLowerCase().trim();
  if (await SuperAdmin.exists({ email })) return { fieldErrors: { email: "Already exists." } };

  await new SuperAdmin({
    name: parsed.data.name,
    email,
    password_hash: await hashPassword(parsed.data.password),
    status: "active",
    is_primary: false,
  }).save();
  refreshSuperAdmin();
  return { ok: true, message: `Added Super Admin ${email}.` };
}

export async function superCountDomainsForSite(websiteId: string) {
  await connectDb();
  return Domain.countDocuments({ website_id: websiteId });
}

export async function superSetThemeApprovalAction(formData: FormData): Promise<void> {
  const admin = await requireSuperAdmin();
  const themeId = String(formData.get("themeId") ?? "").trim();
  const statusRaw = String(formData.get("status") ?? "").trim();
  if (!themeId || !/^[a-z0-9][a-z0-9_-]{0,62}$/i.test(themeId)) return;
  if (statusRaw !== "approved" && statusRaw !== "rejected") return;
  await setThemeApprovalStatus(themeId, statusRaw, {
    approvedBy: admin.email,
  });
  refreshSuperAdmin();
  revalidatePath("/admin/theme");
  revalidatePath("/", "layout");
}

export async function superDeleteThemeAction(formData: FormData): Promise<void> {
  await requireSuperAdmin();
  const id = String(formData.get("themeId") ?? "").trim();
  if (!id) return;
  deleteCatalogTheme(id);
  await connectDb();
  await ThemeMeta.deleteMany({ theme_id: id });
  refreshSuperAdmin();
  revalidatePath("/admin/theme");
  revalidatePath("/", "layout");
}

export async function superDeleteStarterThemeAction(formData: FormData): Promise<void> {
  await requireSuperAdmin();
  const id = String(formData.get("themeId") ?? "").trim();
  if (!id) return;
  deleteStarterTheme(id);
  refreshSuperAdmin();
  revalidatePath("/admin/register");
  revalidatePath("/admin/theme");
  revalidatePath("/", "layout");
}

export async function superSaveThemeCategoryAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireSuperAdmin();
  const id = String(formData.get("id") ?? "").trim();
  if (id && !isId(id)) return { error: "Category not found." };

  const type = typeFrom(formData);
  const rawName = String(formData.get("name") ?? "");
  const names = linesOf(id ? rawName.replace(/\r?\n/g, " ") : rawName, 150, id ? 1 : 50);
  const parentId =
    type && String(formData.get("type")) !== "other" ? String(formData.get("parent") ?? "").trim() : "";

  const errors: Record<string, string> = {};
  if (!type) {
    errors.type =
      String(formData.get("type")) === "other"
        ? "Please specify the new module name."
        : "Please select a Module / Type.";
  }
  if (names.length === 0) {
    errors.name = id ? "Category Name is required." : "Enter at least one category name (one per line).";
  }
  if (Object.keys(errors).length > 0) return { fieldErrors: errors };

  await connectDb();
  const existing = id ? await ThemeCategory.findById(id) : null;
  if (id && !existing) return { error: "This category no longer exists." };

  let parent: Types.ObjectId | null = null;
  if (parentId) {
    const found = isId(parentId) ? await ThemeCategory.findById(parentId).lean() : null;
    const foundType = (found as unknown as { type?: string } | null)?.type || "theme";
    if (!found || foundType !== type) {
      return { fieldErrors: { parent: "Pick a parent of the same module." } };
    }
    if (existing && (await wouldLoop(ThemeCategory, String(existing._id), parentId))) {
      return { fieldErrors: { parent: "A category cannot sit inside itself." } };
    }
    parent = new Types.ObjectId(parentId);
  }

  if (existing) {
    const slug = await uniqueThemeCategorySlug(names[0], id);
    existing.set({
      name: names[0],
      slug,
      type,
      parent,
    });
    if (existing.isModified("type")) {
      const branch = await withDescendants(ThemeCategory, String(existing._id));
      await ThemeCategory.updateMany({ _id: { $in: branch } }, { $set: { type } });
    }
    await existing.save();
    refreshSuperAdmin();
    redirect("/super-admin/categories?saved=updated");
  }

  for (const name of names) {
    const slug = await uniqueThemeCategorySlug(name);
    await new ThemeCategory({
      name,
      slug,
      type,
      parent,
      is_active: true,
    }).save();
  }

  refreshSuperAdmin();
  redirect(`/super-admin/categories?saved=created&count=${names.length}`);
}

export async function superToggleThemeCategoryAction(formData: FormData): Promise<void> {
  await requireSuperAdmin();
  const id = String(formData.get("id") ?? "").trim();
  if (!isId(id)) return;
  await connectDb();
  const cat = await ThemeCategory.findById(id);
  if (!cat) return;
  cat.is_active = !cat.is_active;
  await cat.save();
  refreshSuperAdmin();
}

export async function superDeleteThemeCategoryAction(formData: FormData): Promise<void> {
  await requireSuperAdmin();
  const id = String(formData.get("id") ?? "").trim();
  if (!isId(id)) return;
  await connectDb();
  const branch = await withDescendants(ThemeCategory, id);
  const branchOids = branch.map((bid) => new Types.ObjectId(bid));
  await ThemeCategory.deleteMany({ _id: { $in: branchOids } });
  await ThemeMeta.updateMany({}, { $pull: { category_ids: { $in: branchOids } } });
  refreshSuperAdmin();
}

export async function superSaveThemeCategoriesAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireSuperAdmin();
  const themeId = String(formData.get("themeId") ?? "").trim();
  if (!themeId || !/^[a-z0-9][a-z0-9_-]{0,62}$/i.test(themeId)) {
    return { error: "Invalid theme." };
  }
  const categoryIds = formData.getAll("categoryIds").map((v) => String(v));
  await assignCategoriesToTheme(themeId, categoryIds);
  refreshSuperAdmin();
  return { ok: true, message: "Saved." };
}
