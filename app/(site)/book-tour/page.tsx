import type { Metadata } from "next";
import { BuiltinScope } from "@/components/site/builtin-scope";
import { PageTitle } from "@/components/site/page-title";
import { TourBookingForm } from "@/components/site/tour-booking-form";
import { getTourBookingOptions } from "@/lib/modules/tour-booking";
import { pageMetadata } from "@/lib/site/seo";

export const dynamic = "force-dynamic";

export function generateMetadata(): Promise<Metadata> {
  return pageMetadata({
    title: "Book Tour Package",
    description: "Reserve your selected tour package online.",
    path: "/book-tour",
  });
}

export default async function BookTourPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const resolved = await searchParams;
  const rawTour = typeof resolved.tour === "string" ? resolved.tour : "";
  const rawDest = typeof resolved.destination === "string" ? resolved.destination.toLowerCase().trim() : "";
  const { tours, currencySymbol } = await getTourBookingOptions();
  const matchedTour =
    rawTour ||
    (rawDest
      ? tours.find(
          (t) => t.slug.toLowerCase().includes(rawDest) || t.name.toLowerCase().includes(rawDest),
        )?.slug ?? ""
      : "");

  return (
    <BuiltinScope>
      <>
        <PageTitle
          title="Book Tour Package"
          trail={[{ href: "/tour", label: "Tours" }]}
        />
        <div className="container py-5">
          <TourBookingForm
            tours={tours}
            initialTourSlug={matchedTour}
            currencySymbol={currencySymbol}
          />
        </div>
      </>
    </BuiltinScope>
  );
}
