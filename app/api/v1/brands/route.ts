import { absolute, preflight } from "@/lib/api-v1/handler";
import { storeV1 } from "@/lib/api-v1/store";
import { connectDb } from "@/lib/db";
import { mediaUrl } from "@/lib/files";
import { ok } from "@/lib/http/response";
import { Brand } from "@/models/Brand";
import { File } from "@/models/File";

/** GET /api/v1/brands: every brand with its logo. */
export const GET = storeV1(async () => {
  await connectDb();
  const rows = await Brand.find({}).sort({ name: 1 }).lean();
  const files = new Map((await File.find({ _id: { $in: rows.map((row) => row.featured_image).filter(Boolean) } }).select("path").lean()).map((file) => [String(file._id), mediaUrl(file.path)]));
  return ok(rows.map((row) => ({ id: String(row._id), name: row.name, slug: row.slug, logo: row.featured_image ? absolute(files.get(String(row.featured_image))) : null })));
});

export const OPTIONS = preflight;
