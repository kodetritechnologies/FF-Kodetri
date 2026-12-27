import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { PageHeader } from "@/components/admin/page-header";
import { CURRENCIES } from "@/lib/install/data";
import { requireSuperAdmin } from "@/lib/platform/auth";
import { platformRootDomain } from "@/lib/platform/hosts";
import { installedThemes, loadTheme } from "@/lib/theme/loader";
import { superCreateWebsiteAction } from "../../actions";
import { SuperCreateWebsiteForm } from "../../forms";

export const metadata: Metadata = { title: "Create Website" };
export const dynamic = "force-dynamic";

export default async function SuperAdminNewWebsitePage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; firstName?: string; lastName?: string; phone?: string }>;
}) {
  await requireSuperAdmin();
  const sp = await searchParams;
  const reqHost = (await headers()).get("x-platform-host") || (await headers()).get("host");
  const themes = installedThemes().map((id) => ({ id, name: loadTheme(id, null)?.info.name ?? id }));
  const zones = Intl.supportedValuesOf("timeZone");

  const defaultAdmin = sp.email
    ? {
        email: sp.email,
        firstName: sp.firstName ?? "",
        lastName: sp.lastName ?? "",
        phone: sp.phone ?? "",
      }
    : undefined;

  return (
    <>
      <PageHeader
        title="Create Website"
        description="Provision a new isolated website and its primary Admin panel."
        action={
          <Link href="/super-admin/websites" className="btn btn-outline-secondary btn-sm">
            ← Back to Websites
          </Link>
        }
      />

      <div className="card u-medium">
        <div className="card-body">
          <SuperCreateWebsiteForm
            themes={themes}
            timezones={zones.includes("UTC") ? zones : ["UTC", ...zones]}
            currencies={CURRENCIES.map((c) => ({ code: c.code, name: c.name }))}
            defaultAdmin={defaultAdmin}
            rootDomain={platformRootDomain(reqHost)}
            action={superCreateWebsiteAction}
          />
        </div>
      </div>
    </>
  );
}
