import "server-only";
import { getDefaultCurrency } from "@/lib/currency";
import { connectDb } from "@/lib/db";
import { ModuleRecord } from "@/models/ModuleRecord";
import { getModuleBySlug } from "./load";
import { loadLookups } from "./values";

export interface PublicTourOption {
  id: string;
  slug: string;
  name: string;
  price: number;
  duration: string;
  rating: string;
  image: string | null;
}

/** Loads published Tour Packages and the site's default currency symbol for booking forms. */
export async function getTourBookingOptions(): Promise<{
  tours: PublicTourOption[];
  currencySymbol: string;
}> {
  await connectDb();
  const [def, currency] = await Promise.all([getModuleBySlug("tours"), getDefaultCurrency()]);
  if (!def) return { tours: [], currencySymbol: currency.symbol };

  const rows = await ModuleRecord.find({
    module: def.id,
    deleted_at: null,
    slug: { $gt: "" },
    ...(def.statusColumn ? { status: "active" } : {}),
  })
    .sort({ created_at: -1 })
    .limit(100)
    .lean();

  const lookups = await loadLookups(def, rows);
  const tours: PublicTourOption[] = rows.map((row) => {
    const data = (row.data ?? {}) as Record<string, unknown>;
    const imageId = String(data.image ?? "");
    const priceNum = Number(data.price);
    return {
      id: String(row._id),
      slug: row.slug ?? "",
      name: String(data.name ?? row.slug ?? "Tour Package"),
      price: Number.isFinite(priceNum) ? priceNum : 0,
      duration: String(data.duration ?? ""),
      rating: String(data.rating ?? ""),
      image: imageId ? (lookups.files.get(imageId)?.url ?? null) : null,
    };
  });

  return { tours, currencySymbol: currency.symbol };
}
