import type { Metadata } from "next";
import Link from "next/link";
import { ProductCards } from "@/components/store/product-cards";
import { connectDb } from "@/lib/db";
import { requestNow } from "@/lib/site/now";
import { shopCardsByIds } from "@/lib/store/catalog";
import { requireStore } from "@/lib/store/site";
import { Wishlist } from "@/models/Wishlist";
import { AccountShell, requireCustomer } from "../shell";

export const metadata: Metadata = { title: "Wishlist", robots: { index: false, follow: false } };

export default async function WishlistPage() {
  const customer = await requireCustomer("/account/wishlist");
  const store = await requireStore();
  await connectDb();
  const list = await Wishlist.findOne({ customer: customer.id }).lean();
  // Newest first; products no longer on sale are left out.
  const cards = await shopCardsByIds([...(list?.items ?? [])].reverse().map((item) => String(item.product)), requestNow());
  return (
    <AccountShell title="Wishlist" active="/account/wishlist" customer={customer}>
      {cards.length ? (
        <ProductCards items={cards} symbol={store.symbol} />
      ) : (
        <p className="text-body-secondary">
          Nothing saved yet. Tap the heart on a product to keep it here. <Link href="/shop">Go to the shop</Link>
        </p>
      )}
    </AccountShell>
  );
}
