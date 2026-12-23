import { saveAddressAction } from "@/app/(site)/account/actions";
import { preflight } from "@/lib/api-v1/handler";
import { done, jsonBody, storeV1 } from "@/lib/api-v1/store";
import { connectDb } from "@/lib/db";
import { ok } from "@/lib/http/response";
import { Customer } from "@/models/Customer";

/** GET /api/v1/addresses: the address book. */
export const GET = storeV1(
  async (_request, _context, { customer }) => {
    await connectDb();
    const doc = await Customer.findById(customer!.id).select("addresses").lean();
    return ok(
      (doc?.addresses ?? []).map((row) => ({ id: String(row._id), name: row.name, phone: row.phone ?? "", line1: row.line1, landmark: row.landmark ?? "", city: row.city, state: row.state ?? "", state_id: row.state_id ?? "", country: row.country ?? "", country_id: row.country_id ?? "", pincode: row.pincode, type: row.type, is_default: row.is_default })),
    );
  },
  { signedIn: true },
);

/** POST /api/v1/addresses {id?, name, phone, line1, landmark, city, pincode, country_id, state_id, type, is_default}: adds or updates one. */
export const POST = storeV1(
  async (request) => {
    const body = await jsonBody(request);
    const text = (name: string) => String(body[name] ?? "");
    return done(await saveAddressAction({ id: text("id") || undefined, name: text("name"), phone: text("phone"), line1: text("line1"), landmark: text("landmark"), city: text("city"), pincode: text("pincode"), country_id: text("country_id"), state_id: text("state_id"), type: text("type") || "both", is_default: body.is_default === true }));
  },
  { signedIn: true },
);

export const OPTIONS = preflight;
