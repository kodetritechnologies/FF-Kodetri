import type { Metadata } from "next";
import { mailConfig } from "@/lib/credentials";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/admin/page-header";
import { requirePermission } from "@/lib/auth/current";
import { getEnv } from "@/lib/config/env";
import { connectDb } from "@/lib/db";
import { can } from "@/lib/permissions";
import { getSeoSettings } from "@/lib/settings";
import { getAdminThemeSettings } from "@/lib/admin/theme";
import { getSite, getSiteUrl } from "@/lib/site";
import { Language } from "@/models/Language";
import { AppearanceForm } from "./appearance-form";
import { GeneralForm, SeoForm, TestEmailForm } from "./settings-forms";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requirePermission("Setting", "view");
  const readOnly = !can(admin.access, "Setting", "update");

  const tabs = [
    { id: "general", label: "General" },
    { id: "seo", label: "SEO" },
    { id: "email", label: "Email" },
    { id: "appearance", label: "Appearance" },
  ];
  const requested = (await searchParams).tab;
  // Payments moved to Website Settings → Payment.
  if (requested === "payments") redirect("/admin/setting/payment");
  const tab = tabs.some((t) => t.id === requested) ? (requested as string) : "general";

  return (
    <>
      <PageHeader
        title="Settings"
        description={readOnly ? "You can view these settings but not change them." : undefined}
      />

      <ul className="nav nav-tabs mb-4" aria-label="Settings sections">
        {tabs.map((t) => (
          <li className="nav-item" key={t.id}>
            <Link
              href={t.id === "general" ? "/admin/settings" : `/admin/settings?tab=${t.id}`}
              aria-current={tab === t.id ? "page" : undefined}
              className={`nav-link ${tab === t.id ? "active fw-semibold" : ""}`}
            >
              {t.label}
            </Link>
          </li>
        ))}
      </ul>

      {tab === "general" ? <GeneralTab readOnly={readOnly} /> : null}
      {tab === "seo" ? <SeoForm values={await getSeoSettings()} readOnly={readOnly} /> : null}
      {tab === "email" ? <EmailTab readOnly={readOnly} /> : null}
      {tab === "appearance" ? (
        <AppearanceForm values={await getAdminThemeSettings()} readOnly={readOnly} />
      ) : null}
    </>
  );
}

async function GeneralTab({ readOnly }: { readOnly: boolean }) {
  const site = await getSite();
  await connectDb();
  const languages = await Language.find({ is_active: true }).sort({ name: 1 }).lean();
  const zones = Intl.supportedValuesOf("timeZone");

  return (
    <GeneralForm
      readOnly={readOnly}
      timezones={zones.includes("UTC") ? zones : ["UTC", ...zones]}
      languages={languages.map((l) => ({ code: l.code, name: l.name }))}
      values={{
        name: site?.name ?? "",
        url: await getSiteUrl(),
        timezone: site?.timezone ?? "UTC",
        type: site?.type ?? "informative",
        defaultLanguage: site?.defaultLanguage ?? "en",
      }}
    />
  );
}

async function EmailTab({ readOnly }: { readOnly: boolean }) {
  const smtp = await mailConfig(getEnv());
  const ready = Boolean(smtp.host && smtp.fromAddress);
  const rows: Array<[string, string]> =
    smtp.source === "super_admin"
      ? [
          ["Delivery mode", "Super Admin Platform SMTP (Fallback)"],
          ["Encryption", smtp.secure ? "SSL/TLS" : "STARTTLS when available"],
          ["Sender address", "Managed by Super Admin"],
          ["Status", "Active · Ready for customer OTPs & notifications"],
        ]
      : [
          ["SMTP host", smtp.host ? `${smtp.host}:${smtp.port}` : "Not set"],
          ["Encryption", smtp.secure ? "SSL/TLS" : "STARTTLS when available"],
          ["Username", smtp.user || "None"],
          ["Password", smtp.pass ? "Saved" : "None"],
          [
            "Sender",
            smtp.fromAddress ? `${smtp.fromName || "Website"} <${smtp.fromAddress}>` : "Not set",
          ],
        ];

  return (
    <div className="card u-narrow">
      <div className="card-header card-header-primary">
        <div className="fw-semibold">{ready ? "Email is set up" : "Email is not set up"}</div>
        <div className="text-body-secondary small">
          {smtp.source === "credentials" ? (
            <>
              Using the SMTP settings from Website Settings →{" "}
              <Link href="/admin/setting/credentials">Credentials Setting</Link>.
            </>
          ) : smtp.source === "super_admin" ? (
            <>
              Custom website SMTP is not switched on, so outgoing emails (including customer OTPs
              and notifications) automatically use Super Admin&apos;s platform SMTP. To use your own
              sender instead, switch on SMTP under Website Settings →{" "}
              <Link href="/admin/setting/credentials">Credentials Setting</Link>.
            </>
          ) : (
            <>
              These values come from the <code>.env.local</code> file on the server (SMTP_HOST,
              SMTP_PORT, SMTP_USER, SMTP_PASS, EMAIL_FROM_ADDRESS). To set them from the admin panel
              instead, switch on SMTP under Website Settings →{" "}
              <Link href="/admin/setting/credentials">Credentials Setting</Link>.
            </>
          )}
        </div>
      </div>
      <ul className="list-group list-group-flush">
        {rows.map(([label, value]) => (
          <li key={label} className="list-group-item d-flex justify-content-between gap-3">
            <span className="text-body-secondary">{label}</span>
            <span className="fw-medium text-break">{value}</span>
          </li>
        ))}
      </ul>
      {ready && !readOnly ? (
        <div className="card-body">
          <TestEmailForm />
        </div>
      ) : null}
    </div>
  );
}
