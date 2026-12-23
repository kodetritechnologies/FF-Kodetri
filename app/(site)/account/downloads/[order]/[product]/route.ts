import fs from "fs";
import path from "path";
import { connectDb } from "@/lib/db";
import { resolveUploadFile } from "@/lib/files";
import { currentCustomer } from "@/lib/store/customer-auth";
import { downloadState } from "@/lib/store/downloads";
import { File as FileModel } from "@/models/File";
import { Order } from "@/models/Order";
import { Product } from "@/models/Product";

/** A bought file, for its buyer only, counted against the download limit. */
export async function GET(_request: Request, { params }: { params: Promise<{ order: string; product: string }> }) {
  const customer = await currentCustomer();
  if (!customer) return new Response("Please sign in.", { status: 401 });
  const { order: number, product } = await params;
  if (!/^[0-9a-f]{24}$/.test(product)) return new Response("Not found", { status: 404 });
  await connectDb();
  const order = await Order.findOne({ number: decodeURIComponent(number), customer: customer.id, deleted_at: null, payment_status: "paid", "items.product": product, "items.digital": true }).lean();
  if (!order) return new Response("Not found", { status: 404 });
  const state = await downloadState(order, product);
  if (!state.allowed) {
    const message =
      state.reason === "Link expired"
        ? `This download link expired on ${state.expires?.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}. Please contact the store if you need the file again.`
        : state.reason === "Download limit reached"
          ? "You have used all downloads for this product. Please contact the store if you need the file again."
          : state.reason;
    return new Response(message, { status: state.reason === "Link expired" ? 410 : 403, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
  const item = await Product.findById(product).select("digital_file").lean();
  const file = item?.digital_file ? await FileModel.findById(item.digital_file).select("path original_name mime").lean() : null;
  if (!file) return new Response("The file is not available any more. Please contact the store.", { status: 410 });
  const full = await resolveUploadFile(file.path);
  if (!full) return new Response("The file is not available any more. Please contact the store.", { status: 410 });
  // Counted first, atomically, so two clicks at once cannot pass the limit.
  const counted = await Order.updateOne(
    { _id: order._id, downloads: { $not: { $elemMatch: { product, count: { $gte: state.limit ?? Number.MAX_SAFE_INTEGER } } } } },
    { $inc: { "downloads.$[entry].count": 1 } },
    { arrayFilters: [{ "entry.product": product }] },
  );
  if (counted.modifiedCount === 0) {
    const pushed = await Order.updateOne({ _id: order._id, "downloads.product": { $ne: product } }, { $push: { downloads: { product, count: 1, limit: state.limit, expires_at: state.expires } } });
    if (pushed.modifiedCount === 0) return new Response("Download limit reached for this product.", { status: 403 });
  }
  const name = (file.original_name || path.basename(file.path)).replace(/["\r\n]/g, "");
  return new Response(fs.readFileSync(full), { headers: { "Content-Type": file.mime || "application/octet-stream", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "private, no-store" } });
}
