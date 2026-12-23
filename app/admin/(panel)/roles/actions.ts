"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { logActivity } from "@/lib/activity";
import { authorize, type CurrentAdmin } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { slugify } from "@/lib/format";
import { can, roleWithinAccess, type Action, type GrantableModule, type PermissionSet } from "@/lib/permissions";
import { grantableModules } from "./grantable";
import { Admin } from "@/models/Admin";
import { Role } from "@/models/Role";

const roleSchema = z.object({
  name: z.string().trim().min(2, "Enter a role name").max(60),
  description: z.string().trim().max(200),
});

/**
 * Reads the ticked boxes (named "perm:Module:action") into a permission map.
 * Only known modules and actions are kept, and a limited admin can only grant what
 * they hold themselves — otherwise editing roles would be a way to gain access.
 */
function readPermissions(
  formData: FormData,
  actor: CurrentAdmin,
  modules: GrantableModule[],
): Record<string, PermissionSet> {
  const permissions: Record<string, PermissionSet> = {};
  for (const mod of modules) {
    const set: PermissionSet = {
      view: false,
      create: false,
      update: false,
      delete: false,
      trash: false,
    };
    let any = false;
    for (const action of mod.actions as readonly Action[]) {
      if (
        formData.get(`perm:${mod.key}:${action}`) === "on" &&
        can(actor.access, mod.key, action)
      ) {
        set[action] = true;
        any = true;
      }
    }
    // Any other permission on a module is useless without being able to see it.
    if (any) set.view = true;
    permissions[mod.key] = set;
  }
  return permissions;
}

function validate(formData: FormData) {
  return roleSchema.safeParse({
    name: formData.get("name"),
    description: formData.get("description") ?? "",
  });
}

function toFieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) out[String(issue.path[0])] ??= issue.message;
  return out;
}

export async function createRoleAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await authorize("Role", "create");
  if (!actor) return { error: "You do not have permission to create roles." };

  const parsed = validate(formData);
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };

  await connectDb();
  const slug = slugify(parsed.data.name);
  if (!slug) return { fieldErrors: { name: "Use letters or numbers in the name" } };
  if (await Role.exists({ slug }))
    return { fieldErrors: { name: "A role with this name already exists" } };

  const role = await new Role({
    name: parsed.data.name,
    slug,
    description: parsed.data.description,
    permissions: readPermissions(formData, actor, await grantableModules()),
  }).save();

  await logActivity({
    module: "Role",
    action: "created",
    actorId: actor.id,
    actorName: actor.name,
    targetId: String(role._id),
    summary: `Created role ${role.name}`,
  });
  redirect("/admin/roles?notice=created");
}

export async function updateRoleAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await authorize("Role", "update");
  if (!actor) return { error: "You do not have permission to edit roles." };

  const id = String(formData.get("id") ?? "");
  if (!/^[0-9a-f]{24}$/.test(id)) return { error: "This role no longer exists." };

  const parsed = validate(formData);
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };

  await connectDb();
  const role = await Role.findById(id);
  if (!role) return { error: "This role no longer exists." };
  if (role.is_system) return { error: "The built-in role cannot be edited." };
  if (id === actor.roleId) return { error: "You cannot edit your own role. Ask another admin." };
  if (!roleWithinAccess(actor.access, role)) {
    return { error: "This role has permissions you do not have, so you cannot edit it." };
  }

  const slug = slugify(parsed.data.name);
  if (!slug) return { fieldErrors: { name: "Use letters or numbers in the name" } };
  if (await Role.exists({ slug, _id: { $ne: role._id } })) {
    return { fieldErrors: { name: "A role with this name already exists" } };
  }

  role.name = parsed.data.name;
  role.slug = slug;
  role.description = parsed.data.description;
  role.set("permissions", readPermissions(formData, actor, await grantableModules()));
  await role.save();

  await logActivity({
    module: "Role",
    action: "updated",
    actorId: actor.id,
    actorName: actor.name,
    targetId: id,
    summary: `Updated role ${role.name}`,
  });
  revalidatePath("/admin/roles");
  redirect("/admin/roles?notice=updated");
}

export async function deleteRoleAction(formData: FormData): Promise<void> {
  const actor = await authorize("Role", "delete");
  if (!actor) redirect("/admin/roles?error=forbidden");

  const id = String(formData.get("id") ?? "");
  if (!/^[0-9a-f]{24}$/.test(id)) redirect("/admin/roles?error=not_found");

  await connectDb();
  const role = await Role.findById(id).lean();
  if (!role) redirect("/admin/roles?error=not_found");
  if (role.is_system) redirect("/admin/roles?error=system");
  if (await Admin.exists({ role: role._id })) redirect("/admin/roles?error=in_use");

  await Role.deleteOne({ _id: role._id });
  await logActivity({
    module: "Role",
    action: "deleted",
    actorId: actor.id,
    actorName: actor.name,
    targetId: id,
    summary: `Deleted role ${role.name}`,
  });
  redirect("/admin/roles?notice=deleted");
}

/** "Duplicate Role": a copy with the same permissions, named "<name> (Copy)", opened for editing. */
export async function duplicateRoleAction(formData: FormData): Promise<void> {
  const actor = await authorize("Role", "create");
  if (!actor) redirect("/admin/roles?error=forbidden");

  const id = String(formData.get("id") ?? "");
  if (!/^[0-9a-f]{24}$/.test(id)) redirect("/admin/roles?error=not_found");

  await connectDb();
  const role = await Role.findById(id).lean();
  if (!role) redirect("/admin/roles?error=not_found");
  // The built-in full-access role is not copied, and nobody copies a role stronger than their own.
  if (role.full_access || role.is_system) redirect("/admin/roles?error=system_copy");
  if (!roleWithinAccess(actor.access, role)) redirect("/admin/roles?error=too_strong");

  let name = `${role.name} (Copy)`.slice(0, 60);
  for (let n = 2; await Role.exists({ name }); n++) name = `${role.name} (Copy ${n})`.slice(0, 60);
  let slug = slugify(name) || "role";
  for (let n = 2; await Role.exists({ slug }); n++) slug = `${slugify(name)}-${n}`;
  const permissions = role.permissions instanceof Map ? Object.fromEntries(role.permissions) : (role.permissions ?? {});
  const copy = await new Role({ name, slug, description: role.description ?? "", permissions }).save();
  await logActivity({
    module: "Role",
    action: "created",
    actorId: actor.id,
    actorName: actor.name,
    targetId: String(copy._id),
    summary: `Duplicated role ${role.name} as ${name}`,
  });
  revalidatePath("/admin/roles");
  redirect(`/admin/roles/${String(copy._id)}?notice=duplicated`);
}
