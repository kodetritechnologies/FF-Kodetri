import type { Metadata } from "next";
import { headers } from "next/headers";
import { RegisterWebsiteWizard, type ThemeChoice } from "@/components/admin/register-wizard";
import { VyapaarShell } from "@/components/vyapaar/vyapaar-chrome";
import { ensurePlatformBootstrapped } from "@/lib/platform/bootstrap";
import { platformOrigin, platformRootDomain } from "@/lib/platform/hosts";
import {
  listPlatformCurrencies,
  listPlatformLanguages,
  listPlatformRegions,
  listPlatformTimezones,
} from "@/lib/platform/masters";
import { platformIconsMetadata } from "@/lib/site/favicon";
import { listThemeCategories, themeMetaMap } from "@/lib/theme/categories";
import { themeSample } from "@/lib/theme/choice";
import { catalogThemes, loadTheme } from "@/lib/theme/loader";

export const metadata: Metadata = {
  title: { absolute: "Create Your Website or Online Store | Kodetri" },
  description:
    "Register your business website or online store in 6 guided steps with a 10-day free trial and custom domain support.",
  alternates: { canonical: "/admin/register" },
  icons: platformIconsMetadata(),
};
export const dynamic = "force-dynamic";

export default async function AdminRegisterPage() {
  const hdr = await headers();
  await ensurePlatformBootstrapped();
  const reqHost = hdr.get("x-platform-host") || hdr.get("x-forwarded-host") || hdr.get("host");
  const originUrl = new URL(platformOrigin(reqHost));
  const rootDomain = platformRootDomain(reqHost);
  const port = originUrl.port ? `:${originUrl.port}` : "";
  const scheme = originUrl.protocol;

  const [
    activeCategories,
    metaMap,
    platformTimezones,
    platformCurrencies,
    platformLanguages,
    platformRegions,
  ] = await Promise.all([
    listThemeCategories({ activeOnly: true, type: "theme" }),
    themeMetaMap({ activeOnlyCategories: true }),
    listPlatformTimezones({ activeOnly: true }),
    listPlatformCurrencies({ activeOnly: true }),
    listPlatformLanguages({ activeOnly: true }),
    listPlatformRegions({ activeOnly: true }),
  ]);

  const approvedCatalog = catalogThemes().filter((entry) => {
    const status = metaMap.get(entry.id)?.approvalStatus ?? "approved";
    return status === "approved";
  });

  const themes: ThemeChoice[] = approvedCatalog.map((entry) => {
    const loaded = loadTheme(entry.id, entry.siteId, entry.adminId);
    const meta = metaMap.get(entry.id);
    const sample = themeSample(entry.id, entry.siteId, entry.adminId);
    const summaryParts = sample
      ? [
          sample.pages?.length ? `${sample.pages.length} sample pages` : "",
          sample.menus?.length ? `${sample.menus.length} menus` : "",
        ].filter(Boolean)
      : [];

    const sectionInfo = loaded
      ? `${loaded.sections.size} sections, ${loaded.partials.size} partials`
      : `Custom theme "${entry.id}"`;

    return {
      id: entry.id,
      name: loaded?.info.name ?? entry.id,
      version: loaded?.info.version || "1.0.0",
      description: sectionInfo,
      sampleSummary: summaryParts.length > 0 ? summaryParts.join(", ") : undefined,
      categories: meta?.categories.map((c) => ({ id: c.id, name: c.name, slug: c.slug })) ?? [],
    };
  });

  const themeCategories = activeCategories.map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    description: c.description,
  }));

  const timezones =
    platformTimezones.length > 0
      ? platformTimezones.map((t) => ({ name: t.name, label: t.label, isDefault: t.isDefault }))
      : [{ name: "UTC", label: "UTC — Coordinated Universal Time", isDefault: true }];

  const currencies = platformCurrencies.map((c) => ({
    code: c.code,
    name: c.name,
    symbol: c.symbol,
    isDefault: c.isDefault,
  }));

  const languages = platformLanguages.map((l) => ({
    code: l.code,
    name: l.name,
    direction: l.direction,
    isDefault: l.isDefault,
  }));

  const regions = platformRegions.map((r) => ({
    id: r.id,
    name: r.name,
    type: r.type,
    parent: r.parent,
    isFeatured: r.isFeatured,
  }));

  return (
    <VyapaarShell currentPath="/admin/register">
      <div className="vy-section" style={{ paddingBlock: "36px 56px" }}>
        <div className="container" style={{ maxWidth: 960 }}>
          <div className="text-center mb-4">
            <h1 className="h2 fw-bold mb-2">Create Your Business Website or Online Store</h1>
            <p className="mb-0" style={{ color: "#334155" }}>
              Follow these 6 simple steps to launch your website and sign in to your Admin dashboard.
            </p>
          </div>

          <RegisterWebsiteWizard
            themes={themes}
            themeCategories={themeCategories}
            timezones={timezones}
            currencies={currencies}
            languages={languages}
            regions={regions}
            rootDomain={rootDomain}
            port={port}
            scheme={scheme}
          />
        </div>
      </div>
    </VyapaarShell>
  );
}
