import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import type { Section } from "@/lib/builder/types";
import { listWebsitePlans } from "@/lib/platform/plans";
import { getFaq } from "@/lib/site/content";
import { JsonLd, faqPageSchema } from "@/components/site/json-ld";
import type { VyapaarExampleItem } from "./portfolio-filter";
import type { VyapaarPlanItem } from "./pricing-plans-client";
import type { VyapaarFaqItem } from "./faq-accordion";

const PricingPlansClient = dynamic(() =>
  import("./pricing-plans-client").then((m) => m.PricingPlansClient),
);
const PortfolioFilterGrid = dynamic(() =>
  import("./portfolio-filter").then((m) => m.PortfolioFilterGrid),
);
const FaqAccordion = dynamic(() =>
  import("./faq-accordion").then((m) => m.FaqAccordion),
);
const VyapaarContactForm = dynamic(() =>
  import("./contact-form").then((m) => m.VyapaarContactForm),
);

const DEFAULT_PLANS: VyapaarPlanItem[] = [
  {
    id: "standard-plan",
    slug: "standard-plan",
    name: "Informative & Business",
    tagline: "Best for Hospitals, Pharmacies, Gyms, Travel Agencies & Company Websites",
    badge: "Best Value",
    currencySymbol: "₹",
    monthlyPrice: 399,
    yearlyPrice: 3974,
    trialDays: 10,
    isPopular: false,
    isCustom: false,
    websiteType: "informative",
    features: [
      "Hospital, Clinic, Gym & Business Websites",
      "Custom Domain, Subdomain & Free SSL",
      "Visual Page Builder & Live Code Editor",
      "Dynamic Module & Custom Field Builder",
      "Lead Inquiry Forms, Blog, FAQ & SEO",
      "Admin OTP Login & Custom SMTP Email",
    ],
  },
  {
    id: "ecommerce-store-plan",
    slug: "ecommerce-store-plan",
    name: "E-Commerce Store",
    tagline: "Built for Kirana & Grocery, Medical Stores, Fashion, Brands & D2C Shops",
    badge: "Most Popular",
    currencySymbol: "₹",
    monthlyPrice: 499,
    yearlyPrice: 4970,
    trialDays: 10,
    isPopular: true,
    isCustom: false,
    websiteType: "ecommerce",
    features: [
      "Grocery / Kirana, Pharmacy & Fashion Storefront",
      "Unlimited Products, Categories & Variants",
      "Cart, Checkout, Customer OTP Portal & Orders",
      "Razorpay, Stripe, PhonePe, Paytm & COD",
      "Coupons, Tax Rules, Inventory & Warehouses",
      "Custom Domain, Analytics & Priority Support",
    ],
  },
  {
    id: "custom-enterprise-plan",
    slug: "custom-enterprise-plan",
    name: "Custom & Enterprise",
    tagline: "Tailor-made websites, bespoke themes, mobile apps & custom workflows",
    badge: "Customised",
    currencySymbol: "₹",
    monthlyPrice: 0,
    yearlyPrice: 0,
    trialDays: 0,
    isPopular: false,
    isCustom: true,
    websiteType: "all",
    features: [
      "Bespoke UI/UX & Custom Business Themes",
      "Android Mobile App & Store REST APIs",
      "Custom Checkout, ERP & Logistics Workflows",
      "Dedicated Engineering & Migration Support",
      "Multi-Branch / Custom Module Development",
      "Custom SLA, Hosting & Onboarding",
    ],
  },
];

const SHOWCASE_EXAMPLES: VyapaarExampleItem[] = [
  {
    id: "ex-fashion",
    title: "Fashion & Saree Storefront",
    category: "Fashion",
    filterKey: "fashion e-commerce",
    image: "/images/vyapaar/showcase-1.webp",
    alt: "Fashion and ethnic saree online store homepage layout on Kodetri",
    summary: "Built for boutiques and apparel shops selling sizes, fabrics, and curated collections.",
  },
  {
    id: "ex-health",
    title: "Dental & Health Care Product Store",
    category: "Healthcare",
    filterKey: "healthcare e-commerce",
    image: "/images/vyapaar/showcase-2.webp",
    alt: "Healthcare and dental product store homepage design built on Kodetri",
    summary: "Clear product benefits and direct ordering for health and wellness brands.",
  },
  {
    id: "ex-fmcg",
    title: "Grocery & FMCG Retail Storefront",
    category: "Grocery & FMCG",
    filterKey: "fmcg e-commerce",
    image: "/images/vyapaar/showcase-3.webp",
    alt: "Interactive packaged grocery and FMCG retail storefront preview",
    summary: "Easy product showcase for packaged goods, local supermarkets, and food brands.",
  },
  {
    id: "ex-travel-1",
    title: "Holiday & Destination Agency Site",
    category: "Travel",
    filterKey: "travel",
    image: "/images/vyapaar/showcase-4.webp",
    alt: "Mountain destination travel website design with tour booking call to action",
    summary: "Showcases tour packages and collects customer trip inquiries directly online.",
  },
  {
    id: "ex-travel-2",
    title: "International Tour Operator Portal",
    category: "Travel",
    filterKey: "travel",
    image: "/images/vyapaar/showcase-5.webp",
    alt: "Global tour operator website hero layout with interactive destination display",
    summary: "Highlights curated destinations, itineraries, and direct inquiry forms.",
  },
  {
    id: "ex-travel-3",
    title: "Holiday Packages & Inquiry Site",
    category: "Travel",
    filterKey: "travel",
    image: "/images/vyapaar/showcase-6.webp",
    alt: "Coastal holiday packages travel agency storefront design on Kodetri",
    summary: "Mobile-ready travel layout designed for clear browsing and trip leads.",
  },
];

const CATEGORIES = [
  {
    code: "GR",
    title: "Grocery & Kirana Shops",
    description: "List daily essentials with pack weights, cart checkout, and Cash on Delivery.",
  },
  {
    code: "HS",
    title: "Hospitals & Clinics",
    description: "Share doctor schedules, department details, and patient appointment forms.",
  },
  {
    code: "PH",
    title: "Pharmacy & Medical Stores",
    description: "Publish health products, store timings, and quick customer order inquiries.",
  },
  {
    code: "GY",
    title: "Gyms & Fitness Studios",
    description: "Show membership plans, batch timings, and trainer profiles in one place.",
  },
  {
    code: "FS",
    title: "Fashion & Boutiques",
    description: "Sell clothing with size or colour choices and customer wishlists.",
  },
  {
    code: "TR",
    title: "Travel & Tour Agencies",
    description: "Promote holiday packages and receive booking inquiries from every device.",
  },
  {
    code: "PF",
    title: "Local Businesses & Agencies",
    description: "Introduce your services, work samples, and contact details cleanly online.",
  },
  {
    code: "CS",
    title: "Custom Websites & Apps",
    description: "Request tailored store designs, Android apps, or custom business workflows.",
  },
];

const FALLBACK_FAQS: VyapaarFaqItem[] = [
  {
    question: "How do I start a website or online store?",
    answer:
      "Go to the registration page and follow the 6 steps: enter your shop name, choose Informative or E-Commerce, pick language and currency, optionally add payment details, verify your email with a 6-digit OTP, select a theme, and publish.",
  },
  {
    question: "How does the 10-day free trial work?",
    answer:
      "When you register on the ₹399/mo Informative plan or ₹499/mo E-Commerce plan, you get 10 days free to set up your pages, products, and settings before choosing monthly or yearly billing.",
  },
  {
    question: "Can I use my own domain like www.myshop.com?",
    answer:
      "Yes. You start right away with a free yourbrand.kodetri.com web address, and you can connect your own domain from GoDaddy, Hostinger, or Cloudflare inside Website Admin → Custom Domains.",
  },
  {
    question: "How do I sign in and update my website later?",
    answer:
      "Open Website Admin, enter your email, and sign in with a 6-digit OTP. From there you can edit text, upload photos, add products, manage orders, and connect your payment gateways.",
  },
];

const BANNER_IMAGES: Record<string, { src: string; alt: string }> = {
  "how-it-works": {
    src: "/images/vyapaar/cover-how-it-works.webp",
    alt: "Step-by-step website registration and custom domain connection guide illustration",
  },
  services: {
    src: "/images/vyapaar/cover-services.webp",
    alt: "Business websites, online stores, and custom mobile software tools illustration",
  },
  portfolio: {
    src: "/images/vyapaar/cover-portfolio.webp",
    alt: "Collection of website and online store examples for small businesses",
  },
  pricing: {
    src: "/images/vyapaar/cover-pricing.webp",
    alt: "Business website and e-commerce monthly and yearly plan overview illustration",
  },
  about: {
    src: "/images/vyapaar/cover-about.webp",
    alt: "Kodetri Technologies web software platform engineering illustration",
  },
  contact: {
    src: "/images/vyapaar/cover-contact.webp",
    alt: "Direct customer support and project contact illustration for Kodetri",
  },
};

function CategoryIcon({ code }: { code: string }) {
  return <span className="vy-icon-badge" aria-hidden="true">{code}</span>;
}

function VyapaarHero() {
  return (
    <section className="vy-hero">
      <div className="vy-container">
        <div className="vy-hero__grid">
          <div className="vy-hero__copy">
            <span className="vy-eyebrow">Vyapaar by Kodetri</span>
            <h1>Create a Website or Online Store for Your Business</h1>
            <p className="vy-hero__lead">
              Build your online store or business website. Made for shops, clinics, gyms and boutiques in India.
            </p>
            <div className="vy-hero__actions">
              <Link href="/admin/register" className="vy-btn vy-btn--primary">
                Start Free Trial
              </Link>
              <Link href="/how-it-works" className="vy-link">
                See how it works →
              </Link>
            </div>
            <p className="vy-hero__subnote">10-day free trial · Plans from ₹399/month</p>
          </div>

          <div className="vy-hero__visual">
            <div className="vy-device-stage">
              <div className="vy-laptop">
                <div className="vy-laptop__lid">
                  <div className="vy-laptop__cam" aria-hidden="true" />
                  <div className="vy-laptop__screen">
                    <Image
                      src="/images/vyapaar/hero-store-laptop.webp"
                      alt="Online store product catalog displayed on a laptop screen"
                      width={960}
                      height={542}
                      preload
                      sizes="(max-width: 959px) 90vw, 560px"
                    />
                  </div>
                </div>
                <div className="vy-laptop__base" aria-hidden="true">
                  <span />
                </div>
              </div>

              <div className="vy-phone">
                <div className="vy-phone__notch" aria-hidden="true" />
                <div className="vy-phone__screen">
                  <Image
                    src="/images/vyapaar/hero-store-phone.webp"
                    alt="Online store product page displayed on a mobile phone screen"
                    width={412}
                    height={735}
                    preload
                    sizes="(max-width: 959px) 32vw, 190px"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function VyapaarCategories() {
  return (
    <section className="vy-section">
      <div className="vy-container">
        <header className="vy-section-head vy-section-head--center">
          <span className="vy-eyebrow">Business Categories</span>
          <h2>Built for Shops, Clinics, Gyms, and Service Teams</h2>
          <p>Choose a website layout made for the kind of business you run.</p>
        </header>

        <div className="vy-grid-4">
          {CATEGORIES.map((cat) => (
            <article key={cat.code} className="vy-card">
              <CategoryIcon code={cat.code} />
              <h3>{cat.title}</h3>
              <p>{cat.description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function VyapaarExamples({ fullPortfolio }: { fullPortfolio: boolean }) {
  return (
    <section className={`vy-section ${fullPortfolio ? "" : "vy-section--white"}`}>
      <div className="vy-container">
        <header className="vy-section-head vy-section-head--center">
          <span className="vy-eyebrow">Examples</span>
          <h2>
            {fullPortfolio
              ? "Filter Designs by Industry"
              : "Website and Online Store Examples"}
          </h2>
          <p>
            {fullPortfolio
              ? "Browse ready-to-use layouts across fashion, healthcare, grocery, and travel businesses."
              : "Preview how different businesses present their brand and products on Kodetri."}
          </p>
        </header>

        {fullPortfolio ? (
          <PortfolioFilterGrid items={SHOWCASE_EXAMPLES} />
        ) : (
          <>
            <div className="vy-grid-2">
              {SHOWCASE_EXAMPLES.slice(0, 4).map((item) => (
                <article key={item.id} className="vy-example-card">
                  <div className="vy-example-card__img">
                    <Image
                      src={item.image}
                      alt={item.alt}
                      width={1248}
                      height={640}
                      loading="lazy"
                      sizes="(max-width: 640px) 100vw, 50vw"
                    />
                  </div>
                  <div className="vy-example-card__body">
                    <span className="vy-example-card__tag">{item.category}</span>
                    <h3>{item.title}</h3>
                    <p>{item.summary}</p>
                  </div>
                </article>
              ))}
            </div>
            <div style={{ textAlign: "center", marginTop: 28 }}>
              <Link href="/portfolio" className="vy-link">
                See all design examples →
              </Link>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

async function VyapaarPricing({ showComparison }: { showComparison: boolean }) {
  const dbPlans = await listWebsitePlans({ activeOnly: true }).catch(() => []);
  const plans: VyapaarPlanItem[] =
    dbPlans.length > 0
      ? dbPlans.map((p) => ({
          id: p.id,
          slug: p.slug,
          name: p.name,
          tagline: p.tagline,
          badge: p.badge,
          currencySymbol: p.currency === "USD" ? "$" : "₹",
          monthlyPrice: p.monthlyPrice,
          yearlyPrice: p.yearlyPrice,
          trialDays: p.trialDays,
          isPopular: p.isPopular,
          isCustom: p.isCustom,
          features: p.features,
          websiteType: p.websiteType,
        }))
      : DEFAULT_PLANS;

  return (
    <section className={`vy-section ${showComparison ? "" : "vy-section--white"}`} id="pricing">
      <div className="vy-container">
        <header className="vy-section-head vy-section-head--center">
          <span className="vy-eyebrow">Pricing</span>
          <h2>Simple Monthly and Yearly Plans</h2>
          <p>Start with a free 10-day trial on Informative or E-Commerce plans, save 17% yearly, or ask for a custom build.</p>
        </header>

        <PricingPlansClient plans={plans} showComparison={showComparison} />
      </div>
    </section>
  );
}

async function VyapaarFaq({ isPricingPage }: { isPricingPage: boolean }) {
  const dbFaq = await getFaq("kodetri-qa").catch(() => null);
  const allItems: VyapaarFaqItem[] =
    dbFaq && dbFaq.items.length > 0
      ? dbFaq.items.map((item) => ({ question: item.question, answer: item.answer }))
      : FALLBACK_FAQS;

  const items = isPricingPage
    ? allItems.filter((item) =>
        /trial|plan|price|399|499|billing|domain|gateway/i.test(`${item.question} ${item.answer}`),
      )
    : allItems.slice(0, 4);

  const visibleItems = items.length > 0 ? items : allItems.slice(0, 4);

  return (
    <section className="vy-section vy-section--white" id="faq">
      <JsonLd data={faqPageSchema(visibleItems)} />
      <div className="vy-container">
        <header className="vy-section-head vy-section-head--center">
          <span className="vy-eyebrow">FAQ</span>
          <h2>{isPricingPage ? "Pricing and Billing Questions" : "Common Questions"}</h2>
          <p>Clear answers for business owners getting started on Kodetri.</p>
        </header>

        <FaqAccordion items={visibleItems} />
      </div>
    </section>
  );
}

function VyapaarPageBanner({
  pageSlug,
  props,
}: {
  pageSlug: string;
  props: Record<string, unknown>;
}) {
  const imgMeta = BANNER_IMAGES[pageSlug] ?? BANNER_IMAGES.portfolio;
  const fallbackCopy: Record<
    string,
    { eyebrow: string; h1: string; desc: string; ctaLabel: string; ctaHref: string }
  > = {
    "how-it-works": {
      eyebrow: "Step-by-Step Guide",
      h1: "How to Set Up Your Website and Custom Domain",
      desc: "See the exact 6 registration steps and how to link your own domain name after setup.",
      ctaLabel: "Create Your Website",
      ctaHref: "/admin/register",
    },
    services: {
      eyebrow: "Platform Services",
      h1: "What You Get for Your Website or Store",
      desc: "Everything a shop, clinic, gym, or service business needs to sell and manage inquiries online.",
      ctaLabel: "Compare Plans",
      ctaHref: "/pricing",
    },
    portfolio: {
      eyebrow: "Design Examples",
      h1: "Website and Online Store Examples",
      desc: "Look at ready themes you can pick for clothing stores, health clinics, grocery shops, and travel agencies.",
      ctaLabel: "Create Your Website",
      ctaHref: "/admin/register",
    },
    pricing: {
      eyebrow: "Plans & Pricing",
      h1: "Plans for Business Websites and Online Stores",
      desc: "Compare monthly and yearly billing clearly before you start.",
      ctaLabel: "Start 10-Day Free Trial",
      ctaHref: "/admin/register",
    },
    about: {
      eyebrow: "About Kodetri",
      h1: "Practical Web Software for Growing Businesses",
      desc: "Kodetri builds self-serve websites, online stores, and custom business applications from Indore, India.",
      ctaLabel: "Contact Our Team",
      ctaHref: "/contact",
    },
    contact: {
      eyebrow: "Contact Us",
      h1: "Get in Touch With Kodetri Technologies",
      desc: "Ask a question, request a custom theme or mobile app, or call our support desk during office hours.",
      ctaLabel: "Call +91 62660 21949",
      ctaHref: "tel:+916266021949",
    },
  };

  const defaults = fallbackCopy[pageSlug] ?? fallbackCopy.portfolio;
  const rawHeadline = typeof props.headline === "string" && props.headline.trim() ? props.headline.trim() : defaults.h1;
  const rawDesc = typeof props.subtitle === "string" && props.subtitle.trim() ? props.subtitle.trim() : defaults.desc;
  const ctaHref = typeof props.cta_button_href === "string" && props.cta_button_href.trim() ? props.cta_button_href : defaults.ctaHref;
  const ctaLabel = pageSlug === "contact" ? defaults.ctaLabel : typeof props.cta_button === "string" && props.cta_button.trim() ? props.cta_button.replace(/\s*→$/, "") : defaults.ctaLabel;

  return (
    <section className="vy-banner">
      <div className="vy-container">
        <div className="vy-banner__grid">
          <div>
            <span className="vy-banner__eyebrow">{defaults.eyebrow}</span>
            <h1>{rawHeadline}</h1>
            <p>{rawDesc}</p>
            <Link
              href={ctaHref}
              className="vy-btn vy-btn--primary"
            >
              {ctaLabel}
            </Link>
          </div>

          <div className="vy-banner__media">
            <Image
              src={imgMeta.src}
              alt={imgMeta.alt}
              width={960}
              height={540}
              preload
              sizes="(max-width: 960px) 100vw, 44vw"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

function VyapaarHowItWorksSteps() {
  const steps = [
    {
      num: "01",
      title: "Enter Business Name & Address",
      text: "Open Create Website, type your business name, pick Informative or E-Commerce, and claim your free yourbrand.kodetri.com link.",
    },
    {
      num: "02",
      title: "Choose Language, Currency & Region",
      text: "Select your preferred currency (such as INR ₹ or USD $), local timezone, and business city or service location.",
    },
    {
      num: "03",
      title: "Pick Your Payment Options",
      text: "For online stores, turn on Cash on Delivery or enter keys for Razorpay, Stripe, PhonePe, Paytm, or PayPal—now or later in Settings.",
    },
    {
      num: "04",
      title: "Verify Your Email With 6-Digit OTP",
      text: "Enter your owner email, click Verify, and type the 6-digit OTP sent to your inbox to secure your Admin account.",
    },
    {
      num: "05",
      title: "Preview and Choose a Theme",
      text: "Check mobile and desktop previews across industry designs and choose whether to load sample pages with your theme.",
    },
    {
      num: "06",
      title: "Launch Site & Website Admin",
      text: "Review your selections and launch immediately. You get your live website URL and private /admin dashboard right away.",
    },
  ];

  return (
    <section className="vy-section">
      <div className="vy-container">
        <header className="vy-section-head vy-section-head--center">
          <span className="vy-eyebrow">Registration Steps</span>
          <h2>6 Guided Steps Inside Create Website</h2>
          <p>Everything in our onboarding wizard follows this simple order from start to finish.</p>
        </header>

        <div className="vy-grid-3">
          {steps.map((s) => (
            <article key={s.num} className="vy-card">
              <span className="vy-icon-badge" aria-hidden="true">{s.num}</span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function VyapaarCustomDomainGuide() {
  return (
    <section className="vy-section vy-section--white" id="custom-domain">
      <div className="vy-container">
        <div className="vy-domain-grid">
          <div>
            <span className="vy-eyebrow">Custom Domain Setup</span>
            <h2 style={{ marginBottom: 12 }}>Connect Your Own Domain Anytime</h2>
            <p style={{ marginBottom: 22 }}>
              You do not need a domain before registering. Start on <strong>yourbrand.kodetri.com</strong> and point domains from GoDaddy, Hostinger, or Cloudflare later in Website Admin → Custom Domains.
            </p>

            <div style={{ display: "grid", gap: 16 }}>
              <div>
                <h3 style={{ fontSize: "1.02rem", marginBottom: 4 }}>1. Add Your Domain in Admin</h3>
                <p style={{ margin: 0, fontSize: "0.94rem" }}>
                  Open Custom Domains inside your dashboard and enter your domain name (for example, yourshop.com or www.yourshop.com).
                </p>
              </div>
              <div>
                <h3 style={{ fontSize: "1.02rem", marginBottom: 4 }}>2. Copy DNS Records to Your Registrar</h3>
                <p style={{ margin: 0, fontSize: "0.94rem" }}>
                  Copy the A/CNAME record and TXT verification token into your GoDaddy, Hostinger, or Cloudflare DNS panel.
                </p>
              </div>
              <div>
                <h3 style={{ fontSize: "1.02rem", marginBottom: 4 }}>3. Verify and Go Live With SSL</h3>
                <p style={{ margin: 0, fontSize: "0.94rem" }}>
                  Click Verify DNS once records propagate. Both your customer site and /admin/login work securely over HTTPS on your domain.
                </p>
              </div>
            </div>
          </div>

          <div className="vy-card">
            <h3 style={{ marginBottom: 12 }}>Example DNS Records</h3>
            <table className="vy-dns-table">
              <thead>
                <tr>
                  <th scope="col">Type</th>
                  <th scope="col">Host / Name</th>
                  <th scope="col">Target Value</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><code>CNAME / A</code></td>
                  <td><code>@ / www</code></td>
                  <td><code>vyapaar.kodetri.com</code></td>
                </tr>
                <tr>
                  <td><code>TXT</code></td>
                  <td><code>_kodetri-verify</code></td>
                  <td><code>Verification token shown in Admin</code></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}

function VyapaarServicesGrid() {
  const services = [
    {
      code: "01",
      title: "Informative Business Websites",
      text: "Present your clinic, hospital, gym, travel agency, or service business with clean pages, photo galleries, and lead forms.",
    },
    {
      code: "02",
      title: "Online Storefronts & Carts",
      text: "Add unlimited products with size or weight options, stock counts, coupons, shopping cart, and customer order tracking.",
    },
    {
      code: "03",
      title: "Ready Industry Themes",
      text: "Start with layouts built specifically for kirana stores, pharmacies, sarees & boutiques, dental clinics, and holiday agencies.",
    },
    {
      code: "04",
      title: "Custom Pages & Dynamic Modules",
      text: "Reorder page sections visually, add custom fields like doctor timings or fabric details, and edit pages right inside Admin.",
    },
    {
      code: "05",
      title: "Payments, Email & WhatsApp Desk",
      text: "Accept Cash on Delivery, Razorpay, Stripe, PhonePe, Paytm, or PayPal, send customer order emails, and add a WhatsApp button.",
    },
    {
      code: "06",
      title: "Custom Web & Android App Builds",
      text: "Need a tailored design, custom ERP integration, or dedicated Android mobile app screens? Request a custom plan scoped to your work.",
    },
  ];

  return (
    <section className="vy-section">
      <div className="vy-container">
        <header className="vy-section-head vy-section-head--center">
          <span className="vy-eyebrow">What Is Included</span>
          <h2>Tools Built for Everyday Shop &amp; Business Owners</h2>
          <p>Simple controls inside one dashboard—no coding knowledge needed to run your site.</p>
        </header>

        <div className="vy-grid-3">
          {services.map((s) => (
            <article key={s.code} className="vy-card">
              <span className="vy-icon-badge" aria-hidden="true">{s.code}</span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function VyapaarAboutStory() {
  return (
    <section className="vy-section">
      <div className="vy-container">
        <div className="vy-contact-grid">
          <div>
            <span className="vy-eyebrow">Our Approach</span>
            <h2 style={{ marginBottom: 14 }}>Built So Small Businesses Own Their Website</h2>
            <p style={{ marginBottom: 14 }}>
              Kodetri Technologies builds software for local stores, healthcare clinics, pharmacies, gyms, fashion boutiques, travel operators, and growing Indian companies from our base in Indore, Madhya Pradesh.
            </p>
            <p style={{ marginBottom: 0 }}>
              Every website created on vyapaar.kodetri.com keeps your pages, customer orders, images, domain routing, and payment keys in your own workspace—and our team is directly reachable whenever you need custom design or development work.
            </p>
          </div>

          <div style={{ display: "grid", gap: 16 }}>
            <div className="vy-card">
              <h3>Self-Serve Website Platform</h3>
              <p>Launch a mobile-friendly business site or online store yourself with OTP sign-in and easy page editing.</p>
            </div>
            <div className="vy-card">
              <h3>Custom Design &amp; App Support</h3>
              <p>Request tailored industry themes, Android mobile apps, or custom integrations when your requirements expand.</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function VyapaarContactSection({ initialSubject }: { initialSubject?: string }) {
  return (
    <section className="vy-section">
      <div className="vy-container">
        <div className="vy-contact-grid">
          <div className="vy-card">
            <h2 style={{ marginBottom: 8 }}>Send Us a Message</h2>
            <p style={{ marginBottom: 20 }}>Tell us about your shop, clinic, or project requirements.</p>
            <VyapaarContactForm initialSubject={initialSubject} />
          </div>

          <div style={{ display: "grid", gap: 16 }}>
            <div className="vy-card">
              <h2 style={{ fontSize: "1.2rem", marginBottom: 14 }}>Direct Contact Details</h2>
              <div style={{ display: "grid", gap: 14 }}>
                <div>
                  <h3 style={{ fontSize: "0.96rem", marginBottom: 2 }}>Official Email</h3>
                  <a href="mailto:info@kodetri.com" className="vy-link">info@kodetri.com</a>
                </div>
                <div>
                  <h3 style={{ fontSize: "0.96rem", marginBottom: 2 }}>Phone &amp; WhatsApp</h3>
                  <a href="tel:+916266021949" className="vy-link">+91 62660 21949</a>
                </div>
                <div>
                  <h3 style={{ fontSize: "0.96rem", marginBottom: 2 }}>Office Location</h3>
                  <p style={{ margin: 0 }}>Kodetri Technologies, Indore, Madhya Pradesh, India</p>
                </div>
                <div>
                  <h3 style={{ fontSize: "0.96rem", marginBottom: 2 }}>Working Hours</h3>
                  <p style={{ margin: 0 }}>Monday – Saturday, 10:00 AM – 7:00 PM IST</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export async function VyapaarSectionRenderer({
  sections,
  path,
  contactSubject,
}: {
  sections: Section[];
  path: string;
  contactSubject?: string;
}) {
  const cleanPath = path.replace(/^\/+|\/+$/g, "") || "home";
  const hasHero = sections.some((s) => s.theme?.type?.replace(/^theme:/, "") === "hero");
  const isHomePage = cleanPath === "home";
  const isPricingPage = cleanPath === "pricing";
  const isPortfolioPage = cleanPath === "portfolio";
  const seen = new Set<string>();

  return (
    <>
      {sections.map((section) => {
        const type = section.theme?.type?.replace(/^theme:/, "");
        if (!type) return null;
        const props = (section.theme?.props ?? {}) as Record<string, unknown>;

        if (type === "hero") return <VyapaarHero key={section.id} />;
        if (type === "page-banner") {
          if (hasHero) return null;
          return <VyapaarPageBanner key={section.id} pageSlug={cleanPath} props={props} />;
        }
        if (type === "industries") {
          if (!isHomePage) return null;
          return <VyapaarCategories key={section.id} />;
        }
        if (type === "portfolio-work") {
          return <VyapaarExamples key={section.id} fullPortfolio={isPortfolioPage} />;
        }
        if (type === "pricing-plans") {
          return <VyapaarPricing key={section.id} showComparison={isPricingPage} />;
        }
        if (type === "faq") return <VyapaarFaq key={section.id} isPricingPage={isPricingPage} />;
        if (type === "saas-guide" || type === "process-steps") {
          if (seen.has("steps")) return null;
          seen.add("steps");
          return <VyapaarHowItWorksSteps key={section.id} />;
        }
        if (type === "custom-domain") return <VyapaarCustomDomainGuide key={section.id} />;
        if (type === "services") return <VyapaarServicesGrid key={section.id} />;
        if (type === "about-story") return <VyapaarAboutStory key={section.id} />;
        if (type === "contact-main") {
          return <VyapaarContactSection key={section.id} initialSubject={contactSubject} />;
        }
        return null;
      })}
    </>
  );
}
