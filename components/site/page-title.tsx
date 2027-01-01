import fs from "fs";
import path from "path";
import Link from "next/link";
import { resolveActiveTheme } from "@/lib/theme/loader";

/** The band at the top of public pages: title and an optional trail back to the parent pages. */
export async function PageTitle({
  title,
  trail = [],
  meta,
}: {
  title: string;
  trail?: Array<{ href: string; label: string }>;
  meta?: React.ReactNode;
}) {
  const theme = await resolveActiveTheme();
  if (theme) {
    if (theme.info.id === "kodetri-portfolio") {
      return (
        <section className="vy-banner" style={{ paddingBlock: "36px" }}>
          <div className="vy-container">
            <nav aria-label="Breadcrumb" style={{ fontSize: "0.86rem", color: "#CBD5E1", marginBottom: 10 }}>
              <Link href="/" style={{ color: "#93C5FD", textDecoration: "none" }}>
                Home
              </Link>
              {trail.map((crumb) => (
                <span key={crumb.href}>
                  {" / "}
                  <Link href={crumb.href} style={{ color: "#93C5FD", textDecoration: "none" }}>
                    {crumb.label}
                  </Link>
                </span>
              ))}
              {" / "}
              <span aria-current="page" style={{ color: "#FFFFFF" }}>
                {title}
              </span>
            </nav>
            <h1 style={{ marginBottom: meta ? 8 : 0 }}>{title}</h1>
            {meta ? <div style={{ color: "#CBD5E1", fontSize: "0.94rem" }}>{meta}</div> : null}
          </div>
        </section>
      );
    }
    if (theme.info.id === "magic-teeth-cleaner") {
      return (
        <section className="page-hero mtc-page-hero">
          <div className="container">
            <nav aria-label="Breadcrumb" className="mtc-breadcrumb">
              <Link href="/">Home</Link>
              {trail.map((crumb) => (
                <span key={crumb.href} className="mtc-breadcrumb__item">
                  <span aria-hidden="true">/</span>
                  <Link href={crumb.href}>{crumb.label}</Link>
                </span>
              ))}
              <span aria-hidden="true">/</span>
              <span aria-current="page" className="mtc-breadcrumb__current">
                {title}
              </span>
            </nav>
            <h1 className="page-hero__title">{title}</h1>
            {meta ? <div className="page-hero__subtitle mt-2">{meta}</div> : null}
          </div>
        </section>
      );
    }
    if (theme.info.id === "flyroots") {
      return (
        <section className="ahero pdhero">
          <div
            className="ahero-bg"
            style={{ backgroundImage: 'url("/theme/assets/images/places/ladakh.jpg")', backgroundPosition: "center 45%" }}
          />
          <svg aria-hidden="true" className="ahero-route" preserveAspectRatio="none" viewBox="0 0 1200 300">
            <path d="M-20 240 C 240 50, 560 60, 780 180 S 1090 240, 1230 60" id="aRoute" />
          </svg>
          <div className="ahero-in pdhero-in">
            <nav aria-label="Breadcrumb" className="pdcrumbs">
              <Link href="/">Home</Link>
              {trail.map((crumb) => (
                <span key={crumb.href} style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  <span aria-hidden="true">/</span>
                  <Link href={crumb.href}>{crumb.label}</Link>
                </span>
              ))}
              <span aria-hidden="true">/</span>
              <span aria-current="page">{title}</span>
            </nav>
            <h1 className="ahero-title pdtitle">
              <span>{title}</span>
            </h1>
            {meta ? <div className="pdmeta" style={{ color: "rgba(255,255,255,0.88)", fontSize: 14 }}>{meta}</div> : null}
          </div>
        </section>
      );
    }
    const hasTourmBanner =
      theme.info.id === "tour-travel-third" ||
      theme.info.id === "travel" ||
      fs.existsSync(path.join(/* turbopackIgnore: true */ theme.dir, "assets", "img", "bg", "breadcumb-bg.jpg"));

    if (hasTourmBanner) {
      return (
        <div
          className="breadcumb-wrapper"
          style={{
            backgroundImage:
              'linear-gradient(180deg, rgba(17,61,72,0.58), rgba(11,31,42,0.72)), url("/theme/assets/img/bg/breadcumb-bg.jpg")',
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        >
          <div className="container">
            <div className="breadcumb-content">
              <h1 className="breadcumb-title">{title}</h1>
              <ul className="breadcumb-menu">
                <li>
                  <Link href="/">Home</Link>
                </li>
                {trail.map((crumb) => (
                  <li key={crumb.href}>
                    <Link href={crumb.href}>{crumb.label}</Link>
                  </li>
                ))}
                <li>
                  <span>{title}</span>
                </li>
              </ul>
              {meta ? <div className="mt-3 text-white small">{meta}</div> : null}
            </div>
          </div>
        </div>
      );
    }

    return (
      <section className="site-page-banner">
        <div className="container">
          <nav aria-label="Breadcrumb" className="site-page-breadcrumb">
            <Link href="/">Home</Link>
            {trail.map((crumb) => (
              <span key={crumb.href} className="site-page-breadcrumb-item">
                <span aria-hidden="true">/</span>
                <Link href={crumb.href}>{crumb.label}</Link>
              </span>
            ))}
            <span aria-hidden="true">/</span>
            <span aria-current="page" className="site-page-breadcrumb-current">
              {title}
            </span>
          </nav>
          <h1 className="site-page-title">{title}</h1>
          {meta ? <div className="site-page-meta mt-2">{meta}</div> : null}
        </div>
      </section>
    );
  }

  return (
    <div className="site-title-band">
      <div className="container">
        {trail.length > 0 ? (
          <nav aria-label="Breadcrumb">
            <ol className="breadcrumb mb-2">
              <li className="breadcrumb-item">
                <Link href="/">Home</Link>
              </li>
              {trail.map((crumb) => (
                <li key={crumb.href} className="breadcrumb-item">
                  <Link href={crumb.href}>{crumb.label}</Link>
                </li>
              ))}
              <li className="breadcrumb-item active" aria-current="page">
                {title}
              </li>
            </ol>
          </nav>
        ) : null}
        <h1 className="mb-0">{title}</h1>
        {meta ? <div className="site-title-meta mt-2">{meta}</div> : null}
      </div>
    </div>
  );
}
