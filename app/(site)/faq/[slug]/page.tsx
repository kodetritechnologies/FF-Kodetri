import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JsonLd, faqPageSchema } from "@/components/site/json-ld";
import { FaqList } from "@/components/site/content";
import { PageTitle } from "@/components/site/page-title";
import { FaqAccordion } from "@/components/vyapaar/faq-accordion";
import { getFaq } from "@/lib/site/content";
import { pageMetadata } from "@/lib/site/seo";
import { BuiltinScope } from "@/components/site/builtin-scope";
import { resolveActiveTheme } from "@/lib/theme/loader";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const faq = await getFaq((await params).slug);
  if (!faq) return { title: { absolute: "Not found" }, robots: { index: false } };
  return pageMetadata({
    title: faq.title,
    description:
      faq.slug === "kodetri-qa"
        ? "Answers about website setup, the 10-day free trial, ₹399 and ₹499 plans, OTP sign-in, and custom domains."
        : `Frequently asked questions about ${faq.title}.`,
    path: `/faq/${faq.slug}`,
  });
}

async function FaqPageContent({ params }: Props) {
  const faq = await getFaq((await params).slug);
  if (!faq) notFound();
  const theme = await resolveActiveTheme();
  const isKodetri = theme?.info.id === "kodetri-portfolio";
  return (
    <>
      <JsonLd data={faqPageSchema(faq.items)} />
      <PageTitle title={faq.title} />
      {isKodetri ? (
        <section className="vy-section">
          <div className="vy-container">
            <FaqAccordion items={faq.items} />
          </div>
        </section>
      ) : (
        <div className="container py-5" style={{ maxWidth: 860 }}>
          <FaqList slug={faq.slug} showTitle={false} />
        </div>
      )}
    </>
  );
}

/** On a theme website this page is built-in content, so it gets the built-in styles. */
export default function FaqPage(props: Props) {
  return (
    <BuiltinScope>
      <FaqPageContent {...props} />
    </BuiltinScope>
  );
}
