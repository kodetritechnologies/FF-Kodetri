"use server";

import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import {
  addCustomDomainsWithCompanion,
  removeCustomDomain,
  setPrimaryDomainForWebsite,
  verifyCustomDomain,
} from "@/lib/platform/domains";

type ActionResult = { ok: boolean; message: string };

function refreshDomainViews() {
  revalidatePath("/admin/domains");
  revalidatePath("/admin");
  revalidatePath("/super-admin/domains");
  revalidatePath("/super-admin/websites");
  revalidatePath("/", "layout");
}

export async function addAdminDomainAction(input: {
  domain: string;
  includeWww?: boolean;
}): Promise<ActionResult> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { ok: false, message: "You do not have permission to manage custom domains." };

  try {
    const res = await addCustomDomainsWithCompanion(
      actor.websiteId,
      input.domain,
      input.includeWww !== false,
    );
    await logActivity({
      module: "Setting",
      action: "updated",
      actorId: actor.id,
      actorName: actor.name,
      summary: `Added custom domain(s): ${res.added.join(", ")}`,
    });
    refreshDomainViews();
    const warnText = res.warnings.length ? ` Note: ${res.warnings.join(" ")}` : "";
    return {
      ok: true,
      message: `Added ${res.added.join(" & ")}. Point your DNS records in GoDaddy/Hostinger below, then click Verify & Activate.${warnText}`,
    };
  } catch (err) {
    return { ok: false, message: (err as Error).message || "Could not add custom domain." };
  }
}

export async function verifyAdminDomainAction(domainId: string): Promise<ActionResult> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { ok: false, message: "You do not have permission to manage custom domains." };
  if (!/^[0-9a-f]{24}$/.test(domainId)) return { ok: false, message: "Invalid domain ID." };

  try {
    const res = await verifyCustomDomain(domainId, false, actor.websiteId);
    if (res.ok) {
      await logActivity({
        module: "Setting",
        action: "updated",
        actorId: actor.id,
        actorName: actor.name,
        summary: res.message,
      });
    }
    refreshDomainViews();
    return res;
  } catch (err) {
    return { ok: false, message: (err as Error).message || "DNS verification failed." };
  }
}

export async function setAdminPrimaryDomainAction(domain: string): Promise<ActionResult> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { ok: false, message: "You do not have permission to change the primary domain." };

  try {
    await setPrimaryDomainForWebsite(actor.websiteId, domain);
    await logActivity({
      module: "Setting",
      action: "updated",
      actorId: actor.id,
      actorName: actor.name,
      summary: `Set primary domain to ${domain}`,
    });
    refreshDomainViews();
    return { ok: true, message: `Primary domain updated to ${domain}.` };
  } catch (err) {
    return { ok: false, message: (err as Error).message || "Could not update primary domain." };
  }
}

export async function removeAdminDomainAction(domainId: string): Promise<ActionResult> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { ok: false, message: "You do not have permission to remove custom domains." };
  if (!/^[0-9a-f]{24}$/.test(domainId)) return { ok: false, message: "Invalid domain ID." };

  try {
    await removeCustomDomain(domainId, actor.websiteId);
    await logActivity({
      module: "Setting",
      action: "updated",
      actorId: actor.id,
      actorName: actor.name,
      summary: "Removed a custom domain",
    });
    refreshDomainViews();
    return { ok: true, message: "Custom domain removed." };
  } catch (err) {
    return { ok: false, message: (err as Error).message || "Could not remove custom domain." };
  }
}
