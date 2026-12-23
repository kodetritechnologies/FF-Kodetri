import type { Metadata } from "next";
import Link from "next/link";
import { requirePermission } from "@/lib/auth/current";
import { can } from "@/lib/permissions";
import { seoHealth } from "@/lib/seo/health";
import { ClearCacheButton } from "./clear-cache";

export const metadata: Metadata = { title: "SEO & Speed Health" };
export const dynamic = "force-dynamic";

const ICON = { good: "check-circle-fill text-success", improvement: "exclamation-circle-fill text-warning", problem: "x-circle-fill text-danger" } as const;

export default async function SeoHealthPage() {
  const admin = await requirePermission("Setting", "view");
  const checks = await seoHealth();
  const score = Math.round((checks.filter((check) => check.status === "good").length / checks.length) * 100);
  return (
    <>
      <div className="page-bar">
        <div>
          <h1 className="page-title mb-0">SEO &amp; Speed Health</h1>
          <div className="small text-body-secondary">What search engines and visitors run into on your website, and where to fix it.</div>
        </div>
        {can(admin.access, "Setting", "update") ? <ClearCacheButton /> : null}
      </div>
      <div className="card mb-3">
        <div className="card-body d-flex align-items-center gap-3">
          <div className={`health-score ${score >= 80 ? "is-good" : score >= 50 ? "is-ok" : "is-bad"}`} data-testid="health-score">
            {score}
          </div>
          <div>
            <div className="fw-semibold">Health score</div>
            <div className="small text-body-secondary">
              {checks.filter((check) => check.status === "problem").length} problem(s) · {checks.filter((check) => check.status === "improvement").length} improvement(s) · {checks.filter((check) => check.status === "good").length} good
            </div>
          </div>
        </div>
      </div>
      {(["SEO", "Speed"] as const).map((group) => (
        <div key={group} className="card mb-3">
          <div className="card-header bg-white fw-semibold">{group}</div>
          <ul className="list-group list-group-flush">
            {checks
              .filter((check) => check.group === group)
              .sort((a, b) => ["problem", "improvement", "good"].indexOf(a.status) - ["problem", "improvement", "good"].indexOf(b.status))
              .map((check) => (
                <li key={check.title} className="list-group-item d-flex gap-3">
                  <i className={`bi bi-${ICON[check.status]} fs-5`} aria-hidden="true" />
                  <div className="flex-grow-1">
                    <div className="fw-semibold">{check.title}</div>
                    <div className="small text-body-secondary">{check.detail}</div>
                    {check.items?.length ? (
                      <details className="small mt-1">
                        <summary>Show them</summary>
                        <ul className="mb-0">
                          {check.items.map((item) => (
                            <li key={item.href}>
                              <Link href={item.href}>{item.name}</Link>
                            </li>
                          ))}
                        </ul>
                      </details>
                    ) : null}
                  </div>
                  {check.href ? (
                    <a href={check.href} className="btn btn-sm btn-outline-primary align-self-start" target={check.href.startsWith("http") ? "_blank" : undefined} rel="noreferrer">
                      Open
                    </a>
                  ) : null}
                </li>
              ))}
          </ul>
        </div>
      ))}
    </>
  );
}
