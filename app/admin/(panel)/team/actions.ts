"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { logActivity } from "@/lib/activity";
import { authorize, type CurrentAdmin } from "@/lib/auth/current";
import { revokeAllSessions } from "@/lib/auth/session";
import { hashToken, newToken } from "@/lib/auth/tokens";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { getRequestMeta } from "@/lib/http/request-meta";
import { sendMail } from "@/lib/mail";
import { roleWithinAccess } from "@/lib/permissions";
import { getSite, getSiteUrl } from "@/lib/site";
import { Admin } from "@/models/Admin";
import { Role } from "@/models/Role";

const INVITE_DAYS = 7;
const objectId = z.string().regex(/^[0-9a-f]{24}$/);

/** An admin may only hand out a role that is no stronger than their own. */
async function assignableRole(actor: CurrentAdmin, roleId: string) {
  const role = await Role.findById(roleId).lean();
  if (!role) return null;
  if (!roleWithinAccess(actor.access, role)) return null;
  return role;
}

async function sendInvite(
  adminId: string,
  email: string,
  firstName: string,
): Promise<string | null> {
  const token = newToken();
  await Admin.updateOne(
    { _id: adminId },
    {
      $set: {
        invite_token_hash: hashToken(token),
        invite_expires_at: new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000),
      },
    },
  );
  const [site, base] = await Promise.all([getSite(), getSiteUrl()]);
  const url = `${base}/admin/accept-invite?token=${token}`;
  const siteName = site?.name || "the website";
  const sent = await sendMail({
    source: "Team invitation",
    to: email,
    subject: `You are invited to manage ${siteName}`,
    text: `Hello ${firstName},\n\nYou have been invited to the admin panel of ${siteName}. Use the link below to choose a password and activate your account. The link works for ${INVITE_DAYS} days.`,
    action: { label: "Accept invitation", url },
    template: {
      type: "team_invitation",
      vars: { name: firstName, email, link: url, days: String(INVITE_DAYS), site_name: siteName },
    },
  });
  // When the email could not go out, hand the link to the inviter to pass on.
  return sent ? null : url;
}

const inviteSchema = z.object({
  firstName: z.string().trim().min(1, "First name is required").max(60),
  lastName: z.string().trim().max(60),
  email: z.email("Enter a valid email address"),
  role: objectId,
});

export async function inviteMemberAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await authorize("Team", "create");
  if (!actor) return { error: "You do not have permission to invite team members." };

  const parsed = inviteSchema.safeParse({
    firstName: formData.get("firstName"),
    lastName: formData.get("lastName") ?? "",
    email: formData.get("email"),
    role: formData.get("role"),
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    if (fieldErrors.role) fieldErrors.role = "Pick a role";
    return { fieldErrors };
  }

  await connectDb();
  const email = parsed.data.email.toLowerCase().trim();
  if (await Admin.exists({ email })) {
    return { fieldErrors: { email: "A team member with this email already exists" } };
  }
  const role = await assignableRole(actor, parsed.data.role);
  if (!role) return { fieldErrors: { role: "You cannot assign this role" } };

  const member = await new Admin({
    email,
    first_name: parsed.data.firstName,
    last_name: parsed.data.lastName,
    role: role._id,
    status: "invited",
  }).save();

  const manualLink = await sendInvite(String(member._id), email, parsed.data.firstName);
  const meta = await getRequestMeta();
  await logActivity({
    module: "Team",
    action: "invited",
    actorId: actor.id,
    actorName: actor.name,
    targetId: String(member._id),
    summary: `Invited ${email} as ${role.name}`,
    ip: meta.ip,
  });

  revalidatePath("/admin/team");
  return {
    ok: true,
    message: manualLink
      ? `Invitation created, but the email could not be sent. Share this link with them: ${manualLink}`
      : `Invitation sent to ${email}.`,
  };
}

type Guarded = { actor: CurrentAdmin; member: NonNullable<Awaited<ReturnType<typeof loadMember>>> };

async function loadMember(id: string) {
  return Admin.findById(id).lean();
}

/** Shared checks for actions on an existing member. Redirects with an error code when refused. */
async function guard(formData: FormData, action: "update" | "delete"): Promise<Guarded> {
  const actor = await authorize("Team", action);
  if (!actor) redirect("/admin/team?error=forbidden");

  const id = objectId.safeParse(formData.get("id"));
  if (!id.success) redirect("/admin/team?error=not_found");

  await connectDb();
  const member = await loadMember(id.data);
  if (!member) redirect("/admin/team?error=not_found");
  if (member.is_primary) redirect("/admin/team?error=primary");
  if (String(member._id) === actor.id) redirect("/admin/team?error=self");

  // A limited admin must not manage someone whose role is stronger than their own.
  const currentRole = await Role.findById(member.role).lean();
  if (currentRole && !roleWithinAccess(actor.access, currentRole)) redirect("/admin/team?error=forbidden");

  return { actor, member };
}

export async function changeRoleAction(formData: FormData): Promise<void> {
  const { actor, member } = await guard(formData, "update");
  const roleId = objectId.safeParse(formData.get("role"));
  const role = roleId.success ? await assignableRole(actor, roleId.data) : null;
  if (!role) redirect("/admin/team?error=role");

  await Admin.updateOne({ _id: member._id }, { $set: { role: role._id } });
  await logActivity({
    module: "Team",
    action: "role_changed",
    actorId: actor.id,
    actorName: actor.name,
    targetId: String(member._id),
    summary: `Changed role of ${member.email} to ${role.name}`,
  });
  redirect("/admin/team?notice=role_changed");
}

export async function setStatusAction(formData: FormData): Promise<void> {
  const { actor, member } = await guard(formData, "update");
  if (member.status === "invited") redirect("/admin/team?error=invited");

  const activate = formData.get("status") === "active";
  await Admin.updateOne(
    { _id: member._id },
    { $set: { status: activate ? "active" : "inactive" } },
  );
  if (!activate) await revokeAllSessions(String(member._id));
  await logActivity({
    module: "Team",
    action: activate ? "activated" : "deactivated",
    actorId: actor.id,
    actorName: actor.name,
    targetId: String(member._id),
    summary: `${activate ? "Activated" : "Deactivated"} ${member.email}`,
  });
  redirect(`/admin/team?notice=${activate ? "activated" : "deactivated"}`);
}

export async function resendInviteAction(formData: FormData): Promise<void> {
  const { member } = await guard(formData, "update");
  if (member.status !== "invited") redirect("/admin/team?error=not_invited");
  const manualLink = await sendInvite(String(member._id), member.email, member.first_name);
  redirect(`/admin/team?notice=${manualLink ? "invite_not_sent" : "invite_sent"}`);
}

export async function removeMemberAction(formData: FormData): Promise<void> {
  const { actor, member } = await guard(formData, "delete");
  await revokeAllSessions(String(member._id));
  // Removed for good (not trashed), so the email address can be invited again later.
  await Admin.deleteOne({ _id: member._id });
  await logActivity({
    module: "Team",
    action: "removed",
    actorId: actor.id,
    actorName: actor.name,
    targetId: String(member._id),
    summary: `Removed ${member.email}`,
  });
  redirect("/admin/team?notice=removed");
}

const memberSchema = z.object({
  firstName: z.string().trim().min(1, "First name is required").max(60),
  lastName: z.string().trim().max(60),
  phone: z.string().trim().max(30).regex(/^[0-9+\-\s()]*$/, "Enter a valid phone number"),
});

/** Member page → "Save": name and phone of a team member. */
export async function updateMemberAction(formData: FormData): Promise<void> {
  const { actor, member } = await guard(formData, "update");
  const id = String(member._id);
  const parsed = memberSchema.safeParse({ firstName: formData.get("firstName"), lastName: formData.get("lastName") ?? "", phone: formData.get("phone") ?? "" });
  if (!parsed.success) redirect(`/admin/team/${id}?error=invalid`);
  await Admin.updateOne({ _id: member._id }, { $set: { first_name: parsed.data.firstName, last_name: parsed.data.lastName, phone: parsed.data.phone } });
  await logActivity({ module: "Team", action: "updated", actorId: actor.id, actorName: actor.name, targetId: id, summary: `Updated the details of ${member.email}` });
  revalidatePath("/admin/team");
  redirect(`/admin/team/${id}?notice=updated`);
}
