import "server-only";
import { notFound } from "next/navigation";
import { getDefaultCurrency } from "@/lib/currency";
import { getSite } from "@/lib/site";

/** The store pages exist only when the website type is e-commerce. */
export async function requireStore(): Promise<{ symbol: string; code: string }> {
  const site = await getSite();
  if (site?.type !== "ecommerce") notFound();
  const def = await getDefaultCurrency();
  return { symbol: site.currency?.symbol || def.symbol, code: site.currency?.code || def.code };
}

export async function isStore(): Promise<boolean> {
  return (await getSite())?.type === "ecommerce";
}
