import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/auth/current";
import { isPlatformHost, normalizeHost } from "@/lib/platform/hosts";
import { resolveWebsiteContext } from "@/lib/tenant/context";
import { AutoDismissAlert } from "@/components/ui/auto-dismiss-alert";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: { absolute: "Website Admin Sign In | Kodetri" },
  description: "Sign in to manage your business website or online store using a 6-digit OTP.",
  alternates: { canonical: "/admin/login" },
  robots: { index: false, follow: false },
};

const NOTICES: Record<string, string> = {
  reset: "Your password has been changed. Sign in with the new password.",
  joined: "Your account is ready. Sign in to continue.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await resolveWebsiteContext();
  if (await getCurrentAdmin()) redirect("/admin");

  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : "/admin";
  const hdrs = await headers();
  const host = normalizeHost(hdrs.get("x-platform-host") || hdrs.get("x-forwarded-host") || hdrs.get("host"));
  const registerHref = host && isPlatformHost(host) ? "/admin/register" : undefined;
  const suspended = params.suspended === "1" || !ctx || ctx.status === "suspended" || !ctx.adminActive;
  const notice = Object.keys(NOTICES).find((key) => params[key] === "1");

  return (
    <div className="card shadow">
      <div className="card-body p-4">
        <h1 className="h4 mb-1">Admin Sign in</h1>
        <p className="text-body-secondary">
          {ctx
            ? `Enter your email to get a 6-digit OTP and manage ${ctx.name}.`
            : "Enter your email to get a 6-digit OTP."}
        </p>
        {suspended ? (
          <div className="alert alert-warning" role="alert">
            This website is currently suspended or unavailable.
          </div>
        ) : null}
        {notice ? (
          <AutoDismissAlert className="alert alert-success" role="alert" clearUrlParams>
            {NOTICES[notice]}
          </AutoDismissAlert>
        ) : null}
        <LoginForm next={next} registerHref={registerHref} />
      </div>
    </div>
  );
}
