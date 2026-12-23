import type { Metadata } from "next";
import { Flash, PageHeader } from "@/components/admin/page-header";
import { requireAdmin } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { getSite } from "@/lib/site";
import { Session } from "@/models/Session";
import { revokeOtherSessionsAction, revokeSessionAction } from "./actions";
import { PasswordForm, ProfileForm } from "./profile-forms";
import { PhotoCard, TwoFactorCard } from "./security-cards";
import { Admin } from "@/models/Admin";

export const metadata: Metadata = { title: "My profile" };

const MESSAGES: Record<string, string> = {
  session_ended: "That device has been signed out.",
  others_ended: "All other devices have been signed out.",
};

/** "Chrome on Linux" from a user-agent string; good enough to recognise your own devices. */
function describeDevice(userAgent: string): string {
  const browser = /Edg\//.test(userAgent)
    ? "Edge"
    : /OPR\//.test(userAgent)
      ? "Opera"
      : /Chrome\//.test(userAgent)
        ? "Chrome"
        : /Firefox\//.test(userAgent)
          ? "Firefox"
          : /Safari\//.test(userAgent)
            ? "Safari"
            : "Unknown browser";
  const system = /Windows/.test(userAgent)
    ? "Windows"
    : /Android/.test(userAgent)
      ? "Android"
      : /iPhone|iPad/.test(userAgent)
        ? "iOS"
        : /Mac OS X/.test(userAgent)
          ? "macOS"
          : /Linux/.test(userAgent)
            ? "Linux"
            : "unknown system";
  return `${browser} on ${system}`;
}

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requireAdmin();
  const params = await searchParams;
  await connectDb();
  const [sessions, site] = await Promise.all([
    Session.find({ admin: admin.id, expires_at: { $gt: new Date() } })
      .sort({ last_used_at: -1 })
      .lean(),
    getSite(),
  ]);
  const security = await Admin.findById(admin.id).select("+two_factor_backup_hashes +trusted_devices +password_hash").lean();
  const initials = `${admin.firstName[0] ?? ""}${admin.lastName[0] ?? ""}`.toUpperCase() || "A";

  return (
    <>
      <PageHeader title="My profile" description={`Role: ${admin.roleName}`} />
      <Flash params={params} messages={MESSAGES} />

      <div className="card mb-4">
        <div className="card-header bg-white fw-semibold">Profile Photo</div>
        <div className="card-body">
          <PhotoCard avatar={admin.avatar} initials={initials} />
        </div>
      </div>

      <div className="card mb-4">
        <div className="card-header bg-white fw-semibold">Details</div>
        <div className="card-body">
          <ProfileForm
            values={{
              firstName: admin.firstName,
              lastName: admin.lastName,
              phone: admin.phone,
              email: admin.email,
              address: { street: security?.address?.street ?? "", city: security?.address?.city ?? "", state: security?.address?.state ?? "", country: security?.address?.country ?? "", zip: security?.address?.zip ?? "" },
            }}
          />
        </div>
      </div>

      <div className="card mb-4">
        <div className="card-header bg-white">
          <div className="fw-semibold">Password</div>
          <div className="text-body-secondary small">
            Changing your password signs out your other devices.
          </div>
        </div>
        <div className="card-body">
          <PasswordForm />
        </div>
      </div>

      <div className="card mb-4">
        <div className="card-header bg-white">
          <div className="fw-semibold">Two-Factor Authentication</div>
          <div className="text-body-secondary small">A code from your phone at every sign-in, after the password or email code.</div>
        </div>
        <div className="card-body">
          <TwoFactorCard
            enabled={security?.two_factor_enabled === true}
            enabledAt={security?.two_factor_enabled_at ? formatDateTime(security.two_factor_enabled_at, site?.timezone) : ""}
            backupLeft={security?.two_factor_backup_hashes?.length ?? 0}
            trusted={(security?.trusted_devices ?? []).filter((device) => device.expires_at && new Date(device.expires_at) > new Date()).length}
            hasPassword={Boolean(security?.password_hash)}
          />
        </div>
      </div>

      <div className="card">
        <div className="card-header bg-white">
          <div className="fw-semibold">Signed-in devices</div>
          <div className="text-body-secondary small">Sign out any device you do not recognise.</div>
        </div>
        <ul className="list-group list-group-flush">
          {sessions.map((session) => {
            const current = session.token_hash === admin.sessionHash;
            return (
              <li
                key={String(session._id)}
                className="list-group-item d-flex flex-wrap align-items-center justify-content-between gap-3"
              >
                <div>
                  <div className="fw-medium">
                    {describeDevice(session.user_agent)}{" "}
                    {current ? <span className="badge bg-primary">This device</span> : null}
                  </div>
                  <div className="text-body-secondary small">
                    {session.ip || "Unknown IP"} · last active{" "}
                    {formatDateTime(session.last_used_at, site?.timezone)}
                  </div>
                </div>
                {current ? null : (
                  <form action={revokeSessionAction}>
                    <input type="hidden" name="id" value={String(session._id)} />
                    <button type="submit" className="btn btn-sm btn-outline-primary">
                      Sign out
                    </button>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
        {sessions.length > 1 ? (
          <div className="card-footer bg-white">
            <form action={revokeOtherSessionsAction}>
              <button type="submit" className="btn btn-sm btn-outline-primary">
                Sign out all other devices
              </button>
            </form>
          </div>
        ) : null}
      </div>
    </>
  );
}
