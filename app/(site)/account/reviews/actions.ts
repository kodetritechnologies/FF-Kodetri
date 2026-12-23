"use server";

import { revalidatePath } from "next/cache";
import { connectDb } from "@/lib/db";
import { currentCustomer } from "@/lib/store/customer-auth";
import { plainText } from "@/lib/security/sanitize";
import { Review } from "@/models/Review";
import { Product } from "@/models/Product";

export interface ReviewState {
  ok?: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
}

export async function submitReviewAction(
  _prev: ReviewState,
  formData: FormData,
): Promise<ReviewState> {
  const customer = await currentCustomer();
  if (!customer) return { error: "You must be signed in to submit a review." };

  const ratingNum = parseInt(String(formData.get("rating") ?? "5"), 10);
  const rating = Number.isFinite(ratingNum) && ratingNum >= 1 && ratingNum <= 5 ? ratingNum : 5;
  const title = plainText(String(formData.get("title") ?? "")).trim().slice(0, 200);
  const comment = plainText(String(formData.get("comment") ?? "")).trim().slice(0, 2000);
  const productId = String(formData.get("productId") ?? "").trim();

  if (!comment) {
    return { error: "Please provide a review comment.", fieldErrors: { comment: "Comment is required." } };
  }

  await connectDb();
  let productName = "";
  let productObjId = null;

  if (productId && /^[0-9a-f]{24}$/.test(productId)) {
    const prod = await Product.findById(productId).select("name").lean();
    if (prod) {
      productName = prod.name;
      productObjId = prod._id;
    }
  }

  try {
    await Review.create({
      product: productObjId,
      product_name: productName,
      customer: customer.id,
      customer_name: customer.name,
      rating,
      title,
      comment,
      status: "active",
    });

    revalidatePath("/account/reviews");
    return { ok: true };
  } catch (err) {
    return { error: (err as Error).message || "Failed to submit review." };
  }
}
