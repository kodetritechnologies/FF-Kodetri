import type { CSSProperties } from "react";
import type { FlyrootsPackageDetail as FlyrootsPackageDetailData, FlyrootsPackageFact } from "@/lib/modules/site";

interface Props {
  pkg: FlyrootsPackageDetailData;
  phoneDisplay?: string;
}

function FactIcon({ kind }: { kind: FlyrootsPackageFact["icon"] }) {
  switch (kind) {
    case "duration":
      return (
        <svg viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case "best_time":
      return (
        <svg viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      );
    case "group_size":
      return (
        <svg viewBox="0 0 24 24">
          <circle cx="9" cy="8" r="3.5" />
          <path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5" />
          <circle cx="17" cy="9" r="2.5" />
          <path d="M16.5 14c2.6 0 4.4 1.6 5 4.5" />
        </svg>
      );
    case "starts_from":
      return (
        <svg viewBox="0 0 24 24">
          <path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z" />
        </svg>
      );
    case "transport":
      return (
        <svg viewBox="0 0 24 24">
          <rect height="10" rx="3" width="18" x="3" y="7" />
          <circle cx="7.5" cy="17.5" r="1.8" />
          <circle cx="16.5" cy="17.5" r="1.8" />
        </svg>
      );
  }
}

/**
 * Renders any Tour Package or Destination record in the exact Flyroots Kashmir
 * package-detail design (hero, 5 quick facts, sticky section tabs, overview bento gallery,
 * accordion itinerary, inclusions/exclusions, hotels, policies, FAQs, reviews,
 * interactive WhatsApp booking calculator, similar packages, and mobile enquiry bar).
 */
export function FlyrootsPackageDetail({ pkg, phoneDisplay = "98765 43210" }: Props) {
  const digits = phoneDisplay.replace(/[^\d+]/g, "");
  const telHref = digits ? `tel:${digits}` : "tel:9876543210";
  const initialTotal = `₹${(pkg.priceNumber * 2).toLocaleString("en-IN")}`;

  return (
    <>
      {/* Package Banner Hero */}
      <section className="ahero pdhero">
        <div
          className="ahero-bg"
          id="aHeroBg"
          style={{ backgroundImage: `url('${pkg.heroImage}')`, backgroundPosition: "center 55%" }}
        />
        <svg aria-hidden="true" className="ahero-route" preserveAspectRatio="none" viewBox="0 0 1200 300">
          <path d="M-20 240 C 240 50, 560 60, 780 180 S 1090 240, 1230 60" id="aRoute" />
        </svg>
        <div className="ahero-in pdhero-in">
          <nav className="pdcrumbs" aria-label="Breadcrumb">
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- full navigation re-initializes Flyroots theme scripts */}
            <a href="/">Home</a>
            <span aria-hidden="true">/</span>
            <a href={pkg.crumbListHref}>{pkg.crumbListLabel}</a>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{pkg.title}</span>
          </nav>

          <div className="pdtags">
            {pkg.badge ? <span className="pdtag gold">{pkg.badge}</span> : null}
            <span className="pdtag">{pkg.regionLabel}</span>
            {pkg.themeTags.map((tag) => (
              <span className="pdtag" key={tag}>
                {tag}
              </span>
            ))}
          </div>

          <h1 aria-label={`${pkg.title}, ${pkg.subtitle}`} className="ahero-title pdtitle">
            <span>{pkg.title}</span> <span>{pkg.subtitle}</span>
          </h1>

          <ul className="pdmeta">
            <li>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z" />
                <circle cx="12" cy="10" r="2.5" />
              </svg>
              {pkg.location}
            </li>
            <li>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 2" />
              </svg>
              {pkg.duration}
            </li>
            <li className="pdstars">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />
              </svg>
              <b>{pkg.rating}</b>
              ({pkg.reviewCount})
            </li>
          </ul>
        </div>
      </section>

      {/* 5 Quick Facts */}
      <section className="pdfacts" aria-label="Trip at a glance">
        {pkg.facts.map((fact) => (
          <div className="pdfact" key={fact.label}>
            <span className="ci" aria-hidden="true">
              <FactIcon kind={fact.icon} />
            </span>
            <div>
              <small>{fact.label}</small>
              <b>{fact.value}</b>
            </div>
          </div>
        ))}
      </section>

      {/* Sticky Section Anchor Tabs */}
      <nav className="pdtabs" id="pdTabs" aria-label="On this page">
        <a href="#overview" className="on">Overview</a>
        <a href="#itinerary">Itinerary</a>
        <a href="#inclusions">Inclusions</a>
        <a href="#hotels">Hotels</a>
        <a href="#policies">Policies</a>
        <a href="#faqs">FAQs</a>
        <a href="#reviews">Reviews</a>
      </nav>

      {/* Main Content + Sticky Enquiry Sidebar */}
      <div className="pdlayout">
        <div className="pdmain">
          {/* Overview */}
          <section className="pdsec" id="overview">
            <p className="eyebrow">Overview</p>
            <h2>
              {pkg.overviewTitle.before}
              <em>{pkg.overviewTitle.emphasis}</em>
              {pkg.overviewTitle.after}
            </h2>

            {pkg.paragraphs.map((para, idx) => (
              <p className="pdlead" key={idx}>
                {para}
              </p>
            ))}

            {pkg.detailsHtml ? (
              <div
                className="pdlead"
                style={{ marginTop: "14px" }}
                dangerouslySetInnerHTML={{ __html: pkg.detailsHtml }}
              />
            ) : null}

            <div className="pdgallery">
              {pkg.gallery.map((photo, idx) => (
                <figure
                  className={idx === 0 ? "g-big" : undefined}
                  key={`${photo.image}-${idx}`}
                  style={{ backgroundImage: `url('${photo.image}')` }}
                  aria-label={photo.alt}
                >
                  <figcaption>{photo.caption}</figcaption>
                </figure>
              ))}
            </div>

            <h3 className="pdsub">Trip highlights</h3>
            <ul className="pdhigh">
              {pkg.highlights.map((item, idx) => (
                <li key={idx}>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                  {item}
                </li>
              ))}
            </ul>
          </section>

          {/* Day-by-Day Itinerary */}
          <section className="pdsec" id="itinerary">
            <div className="pdsec-head">
              <div>
                <p className="eyebrow">Day by day</p>
                <h2>Your <em>itinerary</em></h2>
              </div>
              <button type="button" className="pdtoggle" id="pdToggleDays">
                Expand all
              </button>
            </div>

            <div className="pddays">
              {pkg.itinerary.map((day, idx) => (
                <details className="pdday" open={idx === 0} key={`day-${day.day}`}>
                  <summary>
                    <span className="pdday-no">Day {day.day}</span>
                    <span className="pdday-t">{day.title}</span>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M6 9l6 6 6-6" />
                    </svg>
                  </summary>
                  <div className="pdday-body">
                    <p>{day.summary}</p>
                    {day.tags.length > 0 ? (
                      <ul className="pdday-tags">
                        {day.tags.map((tag, tidx) => (
                          <li key={tidx}>{tag}</li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                </details>
              ))}
            </div>
          </section>

          {/* Inclusions & Exclusions */}
          <section className="pdsec" id="inclusions">
            <p className="eyebrow">What you get</p>
            <h2>Inclusions &amp; <em>exclusions</em></h2>
            <div className="pdinc">
              <div className="pdinc-col yes">
                <h3>Included</h3>
                <ul>
                  {pkg.inclusions.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
              <div className="pdinc-col no">
                <h3>Not included</h3>
                <ul>
                  {pkg.exclusions.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          {/* Hotels */}
          <section className="pdsec" id="hotels">
            <p className="eyebrow">Where you stay</p>
            <h2>Hotels <em>(or similar)</em></h2>
            <div className="pdhotels">
              {pkg.hotels.map((hotel, idx) => (
                <article className="pdhotel" key={idx}>
                  <span className="pdhotel-n">{hotel.nightsLabel}</span>
                  <h3>{hotel.name}</h3>
                  <p>{hotel.place}</p>
                  <span className="pdhotel-s">{hotel.stars}</span>
                </article>
              ))}
            </div>
            <p className="pdnote">{pkg.hotelNote}</p>
          </section>

          {/* Policies & Things to Carry */}
          <section className="pdsec" id="policies">
            <p className="eyebrow">Good to know</p>
            <h2>Payment &amp; <em>cancellation</em></h2>
            <div className="pdpolicy">
              <div className="pdpolicy-card">
                <h3>Payment</h3>
                <ol className="pdsteps">
                  <li>
                    <b>25%</b>
                    <span>to confirm the booking</span>
                  </li>
                  <li>
                    <b>50%</b>
                    <span>30 days before travel</span>
                  </li>
                  <li>
                    <b>25%</b>
                    <span>7 days before travel</span>
                  </li>
                </ol>
              </div>
              <div className="pdpolicy-card">
                <h3>Cancellation</h3>
                <ul className="pdcancel">
                  <li>
                    <span>30+ days before travel</span>
                    <b>10% charge</b>
                  </li>
                  <li>
                    <span>15 – 29 days before</span>
                    <b>25% charge</b>
                  </li>
                  <li>
                    <span>7 – 14 days before</span>
                    <b>50% charge</b>
                  </li>
                  <li>
                    <span>Less than 7 days</span>
                    <b>No refund</b>
                  </li>
                </ul>
                <p className="pdnote">Flight tickets follow the airline’s own rules.</p>
              </div>
            </div>

            <h3 className="pdsub">Things to carry</h3>
            <ul className="pdcarry">
              {pkg.thingsToCarry.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </section>

          {/* FAQs */}
          <section className="pdsec" id="faqs">
            <p className="eyebrow">Questions</p>
            <h2>Frequently <em>asked</em></h2>
            <div className="pdfaq">
              {pkg.faqs.map((faq, idx) => (
                <details open={idx === 0} key={idx}>
                  <summary>
                    {faq.question}
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                  </summary>
                  <p>{faq.answer}</p>
                </details>
              ))}
            </div>
          </section>

          {/* Reviews */}
          <section className="pdsec" id="reviews">
            <p className="eyebrow">Travellers say</p>
            <h2>Guest <em>reviews</em></h2>
            <div className="pdrating">
              <div className="pdrating-score">
                <b>{pkg.rating}</b>
                <span aria-hidden="true">★★★★★</span>
                <small>{pkg.reviewCount}</small>
              </div>
              <ul className="pdrating-bars">
                {pkg.ratingBreakdown.map((bar) => (
                  <li key={bar.stars}>
                    <span>{bar.stars}★</span>
                    <i style={{ "--share": `${bar.pct}%` } as CSSProperties} />
                    <small>{bar.pct}%</small>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pdreviews">
              {pkg.reviews.map((rev, idx) => (
                <article className="pdreview" key={idx}>
                  <header>
                    <span className="pdavatar" aria-hidden="true">
                      {rev.initials}
                    </span>
                    <div>
                      <b>{rev.name}</b>
                      <small>{rev.meta}</small>
                    </div>
                    <span className="pdreview-stars">{rev.stars}</span>
                  </header>
                  <p>{rev.comment}</p>
                </article>
              ))}
            </div>
          </section>
        </div>

        {/* Sticky Enquiry & Calculator Sidebar */}
        <aside className="pdbook" id="book" aria-label="Book this package">
          <div className="pdbook-card">
            <div className="pdbook-top">
              {pkg.discountBadge ? (
                <span className="pdbook-off">{pkg.discountBadge}</span>
              ) : null}
              <small>Starting from</small>
              <div className="pdbook-price">
                <b>{pkg.priceDisplay}</b>
                {pkg.originalPrice ? <s>{pkg.originalPrice}</s> : null}
              </div>
              <small>{pkg.priceNote}</small>
            </div>

            <form
              className="pdform"
              id="pdForm"
              data-package={`${pkg.title} – ${pkg.subtitle} (${pkg.duration})`}
              data-price={String(pkg.priceNumber)}
              noValidate
            >
              <label className="pdfield">
                <span>Travel date</span>
                <input type="date" id="pdDate" name="date" required />
              </label>

              <div className="pdfield">
                <span id="pdPeopleLabel">Travellers</span>
                <div className="pdcount" role="group" aria-labelledby="pdPeopleLabel">
                  <button
                    type="button"
                    data-step="-1"
                    aria-label="One traveller less"
                  >
                    −
                  </button>
                  <output id="pdPeople" aria-live="polite" htmlFor="pdDate">
                    2
                  </output>
                  <button
                    type="button"
                    data-step="1"
                    aria-label="One traveller more"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="pdtotal">
                <span>Estimated total</span>
                <b id="pdTotal">{initialTotal}</b>
              </div>

              <p className="ferr" id="pdErr" role="alert" />

              <button type="submit" className="abtn pdgo">
                Enquire on WhatsApp{" "}
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </button>

              <a href={telHref} className="pdcall">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" />
                </svg>
                Or call {phoneDisplay}
              </a>
            </form>

            <ul className="pdtrust">
              <li>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
                  <path d="M8.5 12l2.5 2.5 4.5-5" />
                </svg>
                No hidden charges
              </li>
              <li>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7v5l3 2" />
                </svg>
                Reply within 1 hour
              </li>
              <li>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M3 21l1.6-4.8A8.5 8.5 0 1 1 8 19.4z" />
                </svg>
                24×7 help on the trip
              </li>
            </ul>
          </div>
        </aside>
      </div>

      {/* Similar Packages */}
      {pkg.similarPackages.length > 0 ? (
        <section className="pdmore" aria-label="Similar packages">
          <div className="pkhead">
            <div>
              <p className="eyebrow">You may also like</p>
              <h2>Similar <em>packages</em></h2>
            </div>
            <a href={pkg.crumbListHref} className="abtn">
              All packages{" "}
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </a>
          </div>
          <div className="pdmore-grid">
            {pkg.similarPackages.map((sim) => (
              <a href={sim.url} className="pdmini" key={sim.url}>
                <span
                  className="pic"
                  style={{
                    backgroundImage: `url('${sim.image}')`,
                    backgroundColor: sim.tintStart,
                  }}
                />
                <span className="pdmini-dur">{sim.duration}</span>
                <span className="pdmini-txt">
                  <b>{sim.title}</b>
                  <small>{sim.location}</small>
                  <strong>
                    From <span>{sim.priceDisplay}</span>
                  </strong>
                </span>
              </a>
            ))}
          </div>
        </section>
      ) : null}

      {/* Mobile Bottom Booking Bar */}
      <div className="pdbar" id="pdBar">
        <div>
          <small>From</small>
          <b>{pkg.priceDisplay}</b>
          <small>/ person</small>
        </div>
        <a href="#book" className="abtn light">
          Book now
        </a>
      </div>
    </>
  );
}
