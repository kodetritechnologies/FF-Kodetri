import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FaqList } from "@/components/site/content";
import { PageTitle } from "@/components/site/page-title";
import { getFaq } from "@/lib/site/content";
import { pageMetadata } from "@/lib/site/seo";
import { BuiltinScope } from "@/components/site/builtin-scope";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const faq = await getFaq((await params).slug);
  if (!faq) return { title: { absolute: "Not found" }, robots: { index: false } };
  return pageMetadata({ title: faq.title, path: `/faq/${faq.slug}` });
}

async function FaqPageContent({ params }: Props) {
  const faq = await getFaq((await params).slug);
  if (!faq) notFound();
  return (
    <>
      <PageTitle title={faq.title} />
      <div className="container py-5" style={{ maxWidth: 860 }}>
        <FaqList slug={faq.slug} showTitle={false} />
      </div>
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
