import "server-only";
import { connectDb } from "@/lib/db";
import { currencySymbolMap, getDefaultCurrency, listCurrencies } from "@/lib/currency";
import { fetchPublic } from "@/lib/http/public-fetch";
import { plainText, richText } from "@/lib/security/sanitize";
import { toSlug, uniqueSlug } from "@/lib/cms/slug";
import { Brand } from "@/models/Brand";
import { Category } from "@/models/Category";
import { Customer } from "@/models/Customer";
import { File as FileModel } from "@/models/File";
import { Order, type OrderStatus, type PaymentStatus } from "@/models/Order";
import { Product } from "@/models/Product";
import { ProductVariant } from "@/models/ProductVariant";
import { maxFileBytes, saveUpload, todayFolder } from "@/lib/files";

export interface ShopifyShopInfo {
  name: string;
  email: string;
  domain: string;
  currency: string;
}

export interface ShopifyApiImportResult {
  ok: boolean;
  shop?: ShopifyShopInfo;
  error?: string;
  customers: { created: number; updated: number; failed: number };
  products: { created: number; updated: number; failed: number };
  orders: { created: number; skipped: number; failed: number };
}

function normalizeDomain(domain: string): string {
  let clean = domain.trim().toLowerCase();
  clean = clean.replace(/^https?:\/\//, "");
  clean = clean.replace(/\/.*$/, "");
  if (!clean.includes(".")) clean = `${clean}.myshopify.com`;
  return clean;
}

export async function testShopifyCredentials(
  domain: string,
  accessToken: string,
): Promise<{ ok: boolean; shop?: ShopifyShopInfo; error?: string }> {
  const cleanDomain = normalizeDomain(domain);
  const token = accessToken.trim();
  if (!cleanDomain || !token) {
    return { ok: false, error: "Shopify domain and access token are required." };
  }

  try {
    const url = `https://${cleanDomain}/admin/api/2024-01/shop.json`;
    const res = await fetch(url, {
      headers: {
        "X-Shopify-Access-Token": token,
        "Content-Type": "application/json",
      },
    });

    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        return { ok: false, error: "Invalid Shopify API access token or unauthorized store." };
      }
      if (res.status === 404) {
        return { ok: false, error: "Shopify store domain not found." };
      }
      return { ok: false, error: `Shopify API returned status ${res.status}.` };
    }

    const data = await res.json();
    const shop = data?.shop;
    if (!shop) return { ok: false, error: "Unexpected response from Shopify." };

    const defCurrency = await getDefaultCurrency();
    return {
      ok: true,
      shop: {
        name: shop.name || "",
        email: shop.email || "",
        domain: shop.myshopify_domain || cleanDomain,
        currency: shop.currency || defCurrency.code,
      },
    };
  } catch (err) {
    return { ok: false, error: `Failed to connect to Shopify: ${(err as Error).message}` };
  }
}

interface ShopifyRawCustomer {
  id: number;
  first_name?: string;
  last_name?: string;
  email?: string;
  phone?: string;
  company?: string;
  accepts_marketing?: boolean;
  default_address?: {
    address1?: string;
    address2?: string;
    city?: string;
    province?: string;
    country?: string;
    zip?: string;
    phone?: string;
    company?: string;
  };
  addresses?: Array<{
    address1?: string;
    address2?: string;
    city?: string;
    province?: string;
    country?: string;
    zip?: string;
    phone?: string;
    company?: string;
    default?: boolean;
  }>;
}

interface ShopifyRawProduct {
  id: number;
  title: string;
  body_html?: string;
  vendor?: string;
  product_type?: string;
  handle?: string;
  tags?: string;
  status?: string;
  images?: Array<{ id: number; src: string; alt?: string }>;
  options?: Array<{ name: string; values: string[] }>;
  variants?: Array<{
    id: number;
    title: string;
    price: string;
    compare_at_price?: string;
    sku?: string;
    barcode?: string;
    grams?: number;
    inventory_quantity?: number;
    option1?: string;
    option2?: string;
    option3?: string;
    image_id?: number;
  }>;
}

interface ShopifyRawOrder {
  id: number;
  name: string;
  email?: string;
  phone?: string;
  financial_status?: string;
  fulfillment_status?: string;
  currency?: string;
  subtotal_price?: string;
  total_shipping_price_set?: { shop_money?: { amount?: string } };
  total_tax?: string;
  total_price?: string;
  total_discounts?: string;
  line_items?: Array<{
    id: number;
    title: string;
    quantity: number;
    price: string;
    sku?: string;
    requires_shipping?: boolean;
  }>;
  shipping_address?: {
    name?: string;
    company?: string;
    address1?: string;
    address2?: string;
    city?: string;
    province?: string;
    country?: string;
    zip?: string;
    phone?: string;
  };
  billing_address?: {
    name?: string;
    company?: string;
    address1?: string;
    address2?: string;
    city?: string;
    province?: string;
    country?: string;
    zip?: string;
    phone?: string;
  };
}

export async function importShopifyFromApi(params: {
  storeDomain: string;
  accessToken: string;
  importCustomers?: boolean;
  importProducts?: boolean;
  importOrders?: boolean;
  downloadImages?: boolean;
  createMissing?: boolean;
}): Promise<ShopifyApiImportResult> {
  const test = await testShopifyCredentials(params.storeDomain, params.accessToken);
  if (!test.ok || !test.shop) {
    return {
      ok: false,
      error: test.error || "Connection failed.",
      customers: { created: 0, updated: 0, failed: 0 },
      products: { created: 0, updated: 0, failed: 0 },
      orders: { created: 0, skipped: 0, failed: 0 },
    };
  }

  await connectDb();
  const cleanDomain = normalizeDomain(params.storeDomain);
  const token = params.accessToken.trim();
  const headers = { "X-Shopify-Access-Token": token, "Content-Type": "application/json" };

  const customersResult = { created: 0, updated: 0, failed: 0 };
  const productsResult = { created: 0, updated: 0, failed: 0 };
  const ordersResult = { created: 0, skipped: 0, failed: 0 };

  // 1. Customers Import
  if (params.importCustomers) {
    try {
      const res = await fetch(`https://${cleanDomain}/admin/api/2024-01/customers.json?limit=250`, { headers });
      if (res.ok) {
        const data = await res.json();
        const rawCustomers: ShopifyRawCustomer[] = data.customers || [];
        for (const rc of rawCustomers) {
          try {
            const email = (rc.email || "").toLowerCase().trim();
            const phone = (rc.phone || "").trim();
            const name = [rc.first_name, rc.last_name].filter(Boolean).join(" ").trim() || "Customer";
            const company = rc.company || rc.default_address?.company || "";

            const existing = await Customer.findOne({
              $or: [...(email ? [{ email }] : []), ...(phone ? [{ phone }] : [])],
            });

            const addresses = (rc.addresses || []).map((addr) => ({
              name,
              phone: addr.phone || phone,
              line1: addr.address2 ? `${addr.address1 || ""}, ${addr.address2}` : addr.address1 || "",
              landmark: "",
              city: addr.city || "",
              state: addr.province || "",
              country: addr.country || "",
              pincode: addr.zip || "",
              country_id: "",
              state_id: "",
              type: "both" as const,
              is_default: !!addr.default,
            }));

            if (existing) {
              if (company && !existing.company) existing.company = company;
              if (addresses.length && existing.addresses.length === 0) existing.set("addresses", addresses);
              if (rc.accepts_marketing) existing.marketing_opt_in = true;
              await existing.save();
              customersResult.updated++;
            } else {
              await Customer.create({
                name,
                email: email || null,
                phone,
                company,
                status: "active",
                addresses,
                marketing_opt_in: !!rc.accepts_marketing,
              });
              customersResult.created++;
            }
          } catch {
            customersResult.failed++;
          }
        }
      }
    } catch {
      // customer fetch failure
    }
  }

  // 2. Products Import
  if (params.importProducts) {
    try {
      const res = await fetch(`https://${cleanDomain}/admin/api/2024-01/products.json?limit=250`, { headers });
      if (res.ok) {
        const data = await res.json();
        const rawProducts: ShopifyRawProduct[] = data.products || [];

        for (const rp of rawProducts) {
          try {
            const title = rp.title?.trim();
            if (!title) continue;

            const baseSlug = toSlug(rp.handle || title);
            const slug = await uniqueSlug(Product, baseSlug);
            const vendor = rp.vendor?.trim() || "";
            const categoryName = rp.product_type?.trim() || "";

            // Category & Brand resolution
            let categoryId = "";
            if (categoryName) {
              let cat = await Category.findOne({ name: categoryName, deleted_at: null });
              if (!cat && params.createMissing) {
                cat = await Category.create({ name: categoryName, slug: toSlug(categoryName), type: "product" });
              }
              if (cat) categoryId = String(cat._id);
            }

            let brandId = "";
            if (vendor) {
              let br = await Brand.findOne({ name: vendor, deleted_at: null });
              if (!br && params.createMissing) {
                br = await Brand.create({ name: vendor, slug: toSlug(vendor) });
              }
              if (br) brandId = String(br._id);
            }

            // Image downloading
            let featuredImageId = "";
            const galleryIds: string[] = [];

            if (params.downloadImages && rp.images?.length) {
              for (let i = 0; i < Math.min(rp.images.length, 6); i++) {
                const img = rp.images[i];
                if (!img?.src) continue;
                try {
                  const existingImg = await FileModel.findOne({ source_url: img.src });
                  if (existingImg) {
                    if (i === 0) featuredImageId = String(existingImg._id);
                    else galleryIds.push(String(existingImg._id));
                    continue;
                  }

                  const response = await fetchPublic(img.src, maxFileBytes());
                  const fileName = decodeURIComponent(new URL(img.src).pathname.split("/").pop() || "image").replace(/\?.*$/, "");
                  const fileObj = new File([response.bytes], fileName, { type: response.contentType });
                  const saved = await saveUpload(fileObj, todayFolder(), null);
                  await FileModel.updateOne({ _id: saved.id }, { $set: { source_url: img.src, ...(img.alt ? { alt_text: img.alt } : {}) } });

                  if (i === 0) featuredImageId = saved.id;
                  else galleryIds.push(saved.id);
                } catch {
                  // image download skipped
                }
              }
            }

            const isVariable = (rp.variants?.length ?? 0) > 1 || (rp.options?.length ?? 0) > 1;
            const desc = richText(rp.body_html || "");
            const shortDesc = plainText(desc).slice(0, 250);

            const prodDoc = await Product.create({
              name: title,
              slug,
              type: isVariable ? "variable" : "simple",
              short_description: shortDesc || title,
              description: desc,
              status: rp.status === "active" ? "published" : "draft",
              categories: categoryId ? [categoryId] : [],
              brand: brandId || null,
              featured_image: featuredImageId || null,
              gallery: galleryIds,
              taxable: true,
              requires_shipping: true,
            });

            // Create Variants
            const variants = rp.variants || [];
            if (variants.length > 0) {
              for (const v of variants) {
                const price = parseFloat(v.price) || 0;
                const mrp = parseFloat(v.compare_at_price || "") || price;
                const options: Record<string, string> = {};
                if (v.option1) options.Option1 = v.option1;
                if (v.option2) options.Option2 = v.option2;
                if (v.option3) options.Option3 = v.option3;

                await ProductVariant.create({
                  product: prodDoc._id,
                  name: v.title || "Default",
                  sku: v.sku || `${slug}-${v.id}`,
                  barcode: v.barcode || "",
                  price: mrp,
                  sale_price: price === mrp ? null : price,
                  options,
                  weight: (v.grams || 0) / 1000,
                  track_stock: true,
                  stock: v.inventory_quantity ?? 10,
                });
              }
            }

            productsResult.created++;
          } catch {
            productsResult.failed++;
          }
        }
      }
    } catch {
      // product fetch failed
    }
  }

  // 3. Orders Import
  if (params.importOrders) {
    try {
      const [defCurrency, symbols] = await Promise.all([
        getDefaultCurrency(),
        listCurrencies().then(currencySymbolMap),
      ]);
      const res = await fetch(`https://${cleanDomain}/admin/api/2024-01/orders.json?limit=250&status=any`, { headers });
      if (res.ok) {
        const data = await res.json();
        const rawOrders: ShopifyRawOrder[] = data.orders || [];

        for (const ro of rawOrders) {
          try {
            const cleanNum = (ro.name || String(ro.id)).replace(/^#/, "");
            const existing = await Order.findOne({ number: cleanNum });
            if (existing) {
              ordersResult.skipped++;
              continue;
            }

            const email = (ro.email || "").toLowerCase().trim();
            const customer = email ? await Customer.findOne({ email }).select("_id").lean() : null;

            const finStatus = (ro.financial_status || "").toLowerCase();
            let payment_status: PaymentStatus = "unpaid";
            if (finStatus === "paid") payment_status = "paid";
            else if (finStatus === "pending") payment_status = "pending";
            else if (finStatus === "refunded") payment_status = "refunded";

            const fulStatus = (ro.fulfillment_status || "").toLowerCase();
            let status: OrderStatus = "processing";
            if (fulStatus === "fulfilled") status = "delivered";
            else if (payment_status === "paid") status = "confirmed";

            const subtotal = parseFloat(ro.subtotal_price || "0") || 0;
            const shipping = parseFloat(ro.total_shipping_price_set?.shop_money?.amount || "0") || 0;
            const tax = parseFloat(ro.total_tax || "0") || 0;
            const total = parseFloat(ro.total_price || "0") || subtotal + shipping + tax;
            const discount = parseFloat(ro.total_discounts || "0") || 0;

            const items = (ro.line_items || []).map((li) => {
              const qty = li.quantity || 1;
              const price = parseFloat(li.price) || 0;
              return {
                product: null,
                variant: null,
                name: li.title || "Product",
                variant_name: "",
                sku: li.sku || "",
                image: "",
                quantity: qty,
                mrp: price,
                unit_price: price,
                tax_rate: 0,
                tax: 0,
                total: qty * price,
                digital: false,
                requires_shipping: !!li.requires_shipping,
                allocations: [],
              };
            });

            const shippingAddress = {
              name: ro.shipping_address?.name || ro.billing_address?.name || "Customer",
              company: ro.shipping_address?.company || ro.billing_address?.company || "",
              email,
              phone: ro.shipping_address?.phone || ro.billing_address?.phone || ro.phone || "",
              line1: ro.shipping_address?.address2
                ? `${ro.shipping_address.address1 || ""}, ${ro.shipping_address.address2}`
                : ro.shipping_address?.address1 || "",
              landmark: "",
              city: ro.shipping_address?.city || "",
              state: ro.shipping_address?.province || "",
              country: ro.shipping_address?.country || "",
              pincode: ro.shipping_address?.zip || "",
              country_id: "",
              state_id: "",
            };

            await Order.create({
              number: cleanNum,
              customer: customer?._id ?? null,
              email,
              phone: shippingAddress.phone,
              items,
              subtotal,
              discount,
              shipping,
              tax,
              total,
              due: payment_status === "paid" ? 0 : total,
              currency: {
                code: ro.currency || defCurrency.code,
                symbol: symbols[ro.currency || ""] ?? defCurrency.symbol,
              },
              status,
              payment_status,
              shipping_address: shippingAddress,
              billing: shippingAddress,
              source: "api",
            });

            ordersResult.created++;
          } catch {
            ordersResult.failed++;
          }
        }
      }
    } catch {
      // order fetch failed
    }
  }

  return {
    ok: true,
    shop: test.shop,
    customers: customersResult,
    products: productsResult,
    orders: ordersResult,
  };
}
