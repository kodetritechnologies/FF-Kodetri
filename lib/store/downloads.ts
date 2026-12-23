import "server-only";
import { Product } from "@/models/Product";

const DAY = 86400_000;

/** Whether a buyer may download a product of an order now: limit and days since payment. */
export async function downloadState(order: { payments?: Array<{ status?: string | null; at?: Date | null }>; downloads?: Array<{ product?: unknown; count?: number | null; expires_at?: Date | null }>; created_at?: Date }, productId: string) {
  const product = await Product.findById(productId).select("download_limit download_days digital_file").lean();
  const limit = product?.download_limit ?? null;
  const entry = order.downloads?.find((row) => String(row.product) === productId);
  const used = entry?.count ?? 0;
  const paidAt = order.payments?.filter((payment) => payment.status === "paid").map((payment) => payment.at).filter(Boolean).sort().at(0) ?? order.created_at ?? new Date();
  // The expiry set when the order was paid wins; older orders work it out from the product.
  const expires = entry?.expires_at ? new Date(entry.expires_at) : product?.download_days ? new Date(new Date(paidAt as Date).getTime() + product.download_days * DAY) : null;
  const left = limit === null ? null : Math.max(0, limit - used);
  let reason = "";
  if (!product?.digital_file) reason = "File not available";
  else if (expires && expires < new Date()) reason = "Link expired";
  else if (left === 0) reason = "Download limit reached";
  return { allowed: !reason, reason, limit, left, expires };
}

interface StampableOrder {
  items: Array<{ product?: unknown; digital?: boolean | null }>;
  downloads: Array<{ product?: unknown; count?: number | null; limit?: number | null; expires_at?: Date | null }>;
}

/**
 * When an order becomes paid: fixes each digital item's download expiry (paid time + the product's
 * "download link valid for" days) and limit on the order, so later product changes do not move it.
 * Changes the document only; the caller saves it.
 */
export async function stampDownloadExpiry(order: StampableOrder, paidAt = new Date()): Promise<void> {
  const ids = [...new Set(order.items.filter((item) => item.digital && item.product).map((item) => String(item.product)))];
  if (!ids.length) return;
  const products = await Product.find({ _id: { $in: ids } }).select("download_limit download_days").lean();
  for (const product of products) {
    const id = String(product._id);
    const expires = product.download_days ? new Date(paidAt.getTime() + product.download_days * DAY) : null;
    const entry = order.downloads.find((row) => String(row.product) === id);
    if (entry) {
      if (!entry.expires_at) entry.expires_at = expires;
    } else order.downloads.push({ product: product._id, count: 0, limit: product.download_limit ?? null, expires_at: expires });
  }
}
