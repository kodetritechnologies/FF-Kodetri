import "server-only";
import { cookies } from "next/headers";
import { newToken } from "@/lib/auth/tokens";
import { getEnv } from "@/lib/config/env";
import { connectDb } from "@/lib/db";
import { mediaUrl } from "@/lib/files";
import { getSite } from "@/lib/site";
import { getWebsiteSettings } from "@/lib/website-settings";
import { Cart } from "@/models/Cart";
import { File as FileModel } from "@/models/File";
import { Product } from "@/models/Product";
import { ProductVariant } from "@/models/ProductVariant";
import { publicProductFilter } from "./catalog";
import { apiIdentity } from "./api-identity";
import { currentCustomer } from "./customer-auth";
import { effectivePrice } from "./stock";

export const CART_COOKIE = "cart_key";
const GUEST_DAYS = 30;
const MAX_LINES = 50;
const MAX_QUANTITY = 999;

export class CartError extends Error {}

const round = (value: number) => Math.round(value * 100) / 100;

/** The cart of this browser: the customer's when signed in, otherwise the visitor's. */
async function ownCart(create: boolean) {
  await connectDb();
  const customer = await currentCustomer();
  if (customer) {
    const found = await Cart.findOne({ customer: customer.id });
    return found ?? (create ? await Cart.create({ customer: customer.id, items: [] }) : null);
  }
  const api = apiIdentity();
  const store = api ? null : await cookies();
  let key = api ? api.cartKey : (store!.get(CART_COOKIE)?.value ?? "");
  if (!/^[\w-]{20,64}$/.test(key)) key = "";
  if (key) {
    const found = await Cart.findOne({ guest_key: key });
    if (found) return found;
  }
  if (!create) return null;
  key = newToken(24);
  if (api) {
    api.cartKey = key;
    api.issuedCartKey = key;
  } else store!.set(CART_COOKIE, key, { httpOnly: true, sameSite: "lax", secure: getEnv().APP_URL.startsWith("https://"), path: "/", maxAge: GUEST_DAYS * 86400 });
  return Cart.create({ guest_key: key, items: [], expires_at: new Date(Date.now() + GUEST_DAYS * 86400_000) });
}

/** A variant that may be sold right now, with how many are left (null: unlimited). */
async function sellable(variantId: string) {
  const variant = await ProductVariant.findById(variantId).select("product track_stock stock").lean();
  if (!variant) throw new CartError("This product is no longer available.");
  const product = await Product.findOne({ ...publicProductFilter(new Date()), _id: variant.product }).select("_id").lean();
  if (!product) throw new CartError("This product is no longer available.");
  return { variant, left: variant.track_stock ? variant.stock : null };
}

export async function addToCart(variantId: string, quantity: number): Promise<number> {
  const { variant, left } = await sellable(variantId);
  const cart = await ownCart(true);
  if (!cart) throw new CartError("The cart could not be opened.");
  const line = cart.items.find((item) => String(item.variant) === String(variant._id));
  const wanted = Math.min(MAX_QUANTITY, (line?.quantity ?? 0) + Math.max(1, Math.trunc(quantity) || 1));
  if (left !== null && wanted > left) throw new CartError(left === 0 ? "Sorry, this is out of stock." : `Only ${left} left in stock.`);
  if (line) line.quantity = wanted;
  else {
    if (cart.items.length >= MAX_LINES) throw new CartError(`A cart can hold up to ${MAX_LINES} different products.`);
    cart.items.push({ product: variant.product, variant: variant._id, quantity: wanted });
  }
  if (cart.guest_key) cart.expires_at = new Date(Date.now() + GUEST_DAYS * 86400_000);
  await cart.save();
  return cart.items.reduce((sum, item) => sum + item.quantity, 0);
}

export async function setCartQuantity(variantId: string, quantity: number): Promise<void> {
  const cart = await ownCart(false);
  if (!cart) return;
  const amount = Math.trunc(quantity);
  if (amount <= 0) {
    await Cart.updateOne({ _id: cart._id }, { $pull: { items: { variant: variantId } } });
    return;
  } else {
    const { left } = await sellable(variantId);
    if (left !== null && amount > left) throw new CartError(left === 0 ? "Sorry, this is out of stock." : `Only ${left} left in stock.`);
    const line = cart.items.find((item) => String(item.variant) === variantId);
    if (line) line.quantity = Math.min(MAX_QUANTITY, amount);
  }
  await cart.save();
}

export async function clearCart(): Promise<void> {
  const cart = await ownCart(false);
  if (cart) await Cart.updateOne({ _id: cart._id }, { $set: { items: [], coupon: "" } });
}

export async function setCartCoupon(code: string): Promise<void> {
  const cart = await ownCart(true);
  if (cart) await Cart.updateOne({ _id: cart._id }, { $set: { coupon: code.trim().toUpperCase().slice(0, 50) } });
}

/** At sign-in the visitor's cart is added to the customer's. */
export async function mergeGuestCart(customerId: string): Promise<void> {
  const api = apiIdentity();
  const store = api ? null : await cookies();
  const key = api ? api.cartKey : store!.get(CART_COOKIE)?.value;
  if (!key) return;
  await connectDb();
  const guest = await Cart.findOne({ guest_key: key });
  if (api) {
    api.cartKey = "";
    api.issuedCartKey = "";
  } else store!.delete(CART_COOKIE);
  if (!guest || !guest.items.length) {
    if (guest) await guest.deleteOne();
    return;
  }
  const own = (await Cart.findOne({ customer: customerId })) ?? new Cart({ customer: customerId, items: [] });
  for (const item of guest.items) {
    const line = own.items.find((row) => String(row.variant) === String(item.variant));
    if (line) line.quantity = Math.min(MAX_QUANTITY, line.quantity + item.quantity);
    else if (own.items.length < MAX_LINES) own.items.push({ product: item.product, variant: item.variant, quantity: item.quantity });
  }
  if (!own.coupon && guest.coupon) own.coupon = guest.coupon;
  await own.save();
  await guest.deleteOne();
}

export interface CartLine {
  product: string;
  variant: string;
  slug: string;
  name: string;
  variantName: string;
  sku: string;
  image: string | null;
  quantity: number;
  unitPrice: number;
  mrp: number;
  total: number;
  taxable: boolean;
  /** The product's own rate, or null for the store's rules. */
  taxRate: number | null;
  digital: boolean;
  requiresShipping: boolean;
  /** null: unlimited. */
  stock: number | null;
}

export interface CartView {
  lines: CartLine[];
  count: number;
  subtotal: number;
  savings: number;
  coupon: string;
  /** Products taken out or reduced since they were added (sold out, no longer sold). */
  notices: string[];
  currency: { code: string; symbol: string };
}

/** The cart with today's prices and stock. Lines that cannot be bought any more are dropped. */
export async function readCart(): Promise<CartView> {
  const site = await getSite();
  const currency = { code: site?.currency?.code ?? "", symbol: site?.currency?.symbol ?? "" };
  const cart = await ownCart(false);
  const empty: CartView = { lines: [], count: 0, subtotal: 0, savings: 0, coupon: "", notices: [], currency };
  if (!cart || !cart.items.length) return { ...empty, coupon: cart?.coupon ?? "" };
  const [variants, products] = await Promise.all([
    ProductVariant.find({ _id: { $in: cart.items.map((item) => item.variant) } }).lean(),
    Product.find({ ...publicProductFilter(new Date()), _id: { $in: cart.items.map((item) => item.product) } }).lean(),
  ]);
  const files = new Map((await FileModel.find({ _id: { $in: [...variants.map((v) => v.image), ...products.map((p) => p.featured_image)].filter(Boolean) } }).select("path").lean()).map((file) => [String(file._id), mediaUrl(file.path)]));
  const notices: string[] = [];
  const lines: CartLine[] = [];
  let changed = false;
  for (const item of cart.items) {
    const variant = variants.find((row) => String(row._id) === String(item.variant));
    const product = products.find((row) => String(row._id) === String(item.product));
    if (!variant || !product) {
      notices.push("A product in your cart is no longer available and was removed.");
      changed = true;
      continue;
    }
    let quantity = item.quantity;
    if (variant.track_stock && variant.stock < quantity) {
      if (variant.stock <= 0) {
        notices.push(`${product.name} is sold out and was removed from your cart.`);
        changed = true;
        continue;
      }
      notices.push(`Only ${variant.stock} of ${product.name} left: the quantity was lowered.`);
      quantity = variant.stock;
      changed = true;
    }
    const unitPrice = effectivePrice(variant);
    lines.push({
      product: String(product._id),
      variant: String(variant._id),
      slug: product.slug,
      name: product.name,
      variantName: product.type === "variable" ? variant.name : "",
      sku: variant.sku,
      image: (variant.image && files.get(String(variant.image))) || (product.featured_image && files.get(String(product.featured_image))) || null,
      quantity,
      unitPrice,
      mrp: variant.price,
      total: round(unitPrice * quantity),
      taxable: product.taxable,
      taxRate: product.tax_rate ?? null,
      digital: product.is_digital,
      requiresShipping: product.requires_shipping && !product.is_digital,
      stock: variant.track_stock ? variant.stock : null,
    });
  }
  if (changed) {
    await Cart.updateOne({ _id: cart._id }, { $set: { items: lines.map((line) => ({ product: line.product, variant: line.variant, quantity: line.quantity })) } });
  }
  return {
    lines,
    count: lines.reduce((sum, line) => sum + line.quantity, 0),
    subtotal: round(lines.reduce((sum, line) => sum + line.total, 0)),
    savings: round(lines.reduce((sum, line) => sum + (line.mrp - line.unitPrice) * line.quantity, 0)),
    coupon: cart.coupon ?? "",
    notices,
    currency,
  };
}

/** Number of items, for the cart button. */
export async function cartCount(): Promise<number> {
  const cart = await ownCart(false);
  return cart ? cart.items.reduce((sum, item) => sum + item.quantity, 0) : 0;
}

/** Shipping for a subtotal, from Website Setting → Standard Shipping. */
export async function shippingFor(subtotal: number, needsShipping: boolean): Promise<number> {
  if (!needsShipping) return 0;
  const settings = await getWebsiteSettings();
  const shipping = settings.shipping;
  if (shipping?.shipping_type === "fixed") return Math.max(0, Number(shipping.shipping_fixed_price) || 0);
  for (const range of shipping?.shipping_ranges ?? []) {
    const min = Number(range.min_price) || 0;
    const max = range.max_price === "" ? Infinity : Number(range.max_price);
    if (subtotal >= min && subtotal <= (Number.isFinite(max) ? max : Infinity)) return Math.max(0, Number(range.price) || 0);
  }
  // No matching range: free shipping.
  return 0;
}

/** The store's tax rate for an address (Website Setting → Tax Rules), as a percentage. */
export async function storeTaxRate(countryId: string, stateId: string): Promise<{ rate: number; name: string }> {
  const settings = await getWebsiteSettings();
  for (const rule of settings.tax_rules ?? []) {
    if (rule.region !== countryId) continue;
    if (rule.states.length && !rule.states.includes(stateId)) continue;
    return { rate: Math.max(0, Number(rule.percent) || 0), name: rule.name || "Tax" };
  }
  return { rate: 0, name: "Tax" };
}
