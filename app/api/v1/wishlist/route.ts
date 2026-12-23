import { preflight } from "@/lib/api-v1/handler";
import { card, storeV1 } from "@/lib/api-v1/store";
import { connectDb } from "@/lib/db";
import { ok } from "@/lib/http/response";
import { shopCardsByIds } from "@/lib/store/catalog";
import { requestNow } from "@/lib/site/now";
import { Wishlist } from "@/models/Wishlist";

/** GET /api/v1/wishlist: saved products, newest first. */
export const GET = storeV1(
  async (_request, _context, { customer }) => {
    await connectDb();
    const list = await Wishlist.findOne({ customer: customer!.id }).lean();
    const cards = await shopCardsByIds([...(list?.items ?? [])].reverse().map((item) => String(item.product)), requestNow());
    return ok(cards.map(card));
  },
  { signedIn: true },
);

export const OPTIONS = preflight;
