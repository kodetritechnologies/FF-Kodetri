import "server-only";
import type { Model } from "mongoose";
import { toSlug, uniqueSlug } from "@/lib/cms/slug";
import { getSite } from "@/lib/site";
import { defaultWarehouse, syncProduct, syncVariant } from "@/lib/store/stock";
import { getWebsiteSettings } from "@/lib/website-settings";
import { Brand } from "@/models/Brand";
import { Category } from "@/models/Category";
import { Counter } from "@/models/Counter";
import { Coupon } from "@/models/Coupon";
import { Customer } from "@/models/Customer";
import { File as FileModel } from "@/models/File";
import { Inventory } from "@/models/Inventory";
import { Order } from "@/models/Order";
import { Product } from "@/models/Product";
import { ProductVariant } from "@/models/ProductVariant";
import { Region } from "@/models/Region";
import { Tag } from "@/models/Tag";
import { WalletEntry } from "@/models/WalletEntry";
import { Warehouse } from "@/models/Warehouse";
import { Wishlist } from "@/models/Wishlist";

/** Store sections of the backup; shown and used only when the website is a store. */
export const STORE_SECTIONS = [
  { key: "products", label: "Products", icon: "box-seam", store: true, unit: "variants" },
  { key: "orders", label: "Orders", icon: "receipt", store: true, unit: "" },
  { key: "customers", label: "Customers", icon: "people", store: true, unit: "" },
  { key: "coupons", label: "Coupons", icon: "ticket-perforated", store: true, unit: "" },
  { key: "wallet", label: "Customer Wallets", icon: "wallet2", store: true, unit: "entries" },
  { key: "wishlists", label: "Wishlists", icon: "heart", store: true, unit: "items" },
] as const;

export type StoreSection = (typeof STORE_SECTIONS)[number]["key"];

/** Keys in data.json that hold store data. */
export const STORE_DATA_KEYS = [
  "products",
  "product_variants",
  "inventory",
  "warehouses",
  "brands",
  "product_categories",
  "orders",
  "customers",
  "coupons",
  "wallet",
  "wishlists",
];

/** Customer fields that never leave the site: passwords, sign-in codes, reset tokens, lockouts. */
const SECRET_FIELDS = [
  "password_hash",
  "login_code_hash",
  "login_code_expires",
  "login_code_attempts",
  "reset_token_hash",
  "reset_expires",
  "failed_logins",
  "locked_until",
];

type Row = Record<string, unknown>;
type Item = { id: string; name: string; records?: number };
type Pick = "all" | string[] | undefined;

const LIMIT = 2000;
const OID = /^[0-9a-f]{24}$/;
const plain = (value: unknown) => JSON.parse(JSON.stringify(value));
const str = (value: unknown) => (value == null ? "" : String(value));
const idList = (value: unknown) =>
  Array.isArray(value) ? value.map(str).filter((id) => OID.test(id)) : [];
const rowList = (value: unknown) => (Array.isArray(value) ? (value as Row[]) : []);
const unique = (values: string[]) => [...new Set(values.filter((id) => OID.test(id)))];
const round = (value: number) => Math.round(value * 100) / 100;
const when = (value: unknown) => (value ? new Date(str(value)) : undefined);
/** The trash date of a backed-up item (null when it was not in the trash, or the date is unreadable). */
export function trashedAt(value: unknown): Date | null {
  if (!value) return null;
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date;
}
const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** A Mongo filter for the chosen items, or null when the section is left out. */
const chosen = (pick: Pick): Row | null =>
  pick === "all"
    ? {}
    : Array.isArray(pick) && pick.length
      ? { _id: { $in: pick.filter((id) => OID.test(id)) } }
      : null;

/** What each store section holds, for the Export Data card. */
export async function storeInventory(): Promise<Record<StoreSection, Item[]>> {
  const [products, variantCounts, orders, customers, coupons, walletCounts, wishlists] =
    await Promise.all([
      Product.find({ deleted_at: null })
        .select("name")
        .sort({ created_at: -1 })
        .limit(LIMIT)
        .lean(),
      ProductVariant.aggregate<{ _id: unknown; n: number }>([
        { $group: { _id: "$product", n: { $sum: 1 } } },
      ]),
      Order.find({ deleted_at: null })
        .select("number email billing.name")
        .sort({ created_at: -1 })
        .limit(LIMIT)
        .lean(),
      Customer.find({ deleted_at: null })
        .select("name email phone")
        .sort({ created_at: -1 })
        .limit(LIMIT)
        .lean(),
      Coupon.find({ deleted_at: null }).select("code").sort({ created_at: -1 }).limit(LIMIT).lean(),
      WalletEntry.aggregate<{ _id: unknown; n: number }>([
        { $group: { _id: "$customer", n: { $sum: 1 } } },
        { $sort: { n: -1 } },
        { $limit: LIMIT },
      ]),
      Wishlist.find({ "items.0": { $exists: true } })
        .select("customer items.product")
        .sort({ updated_at: -1 })
        .limit(LIMIT)
        .lean(),
    ]);
  const people = await Customer.find({
    _id: { $in: [...walletCounts.map((row) => row._id), ...wishlists.map((row) => row.customer)] },
  })
    .select("name email")
    .lean();
  const person = (id: unknown) => {
    const found = people.find((row) => String(row._id) === String(id));
    return found ? `${found.name}${found.email ? ` (${found.email})` : ""}` : "Removed customer";
  };
  return {
    products: products.map((row) => ({
      id: String(row._id),
      name: row.name,
      records: variantCounts.find((count) => String(count._id) === String(row._id))?.n ?? 0,
    })),
    orders: orders.map((row) => ({
      id: String(row._id),
      name: `#${row.number}${row.billing?.name || row.email ? ` · ${row.billing?.name || row.email}` : ""}`,
    })),
    customers: customers.map((row) => ({
      id: String(row._id),
      name: `${row.name}${row.email || row.phone ? ` (${row.email || row.phone})` : ""}`,
    })),
    coupons: coupons.map((row) => ({ id: String(row._id), name: row.code })),
    wallet: walletCounts.map((row) => ({
      id: String(row._id),
      name: person(row._id),
      records: row.n,
    })),
    wishlists: wishlists.map((row) => ({
      id: String(row._id),
      name: person(row.customer),
      records: row.items.length,
    })),
  };
}

/**
 * Adds the chosen store data to `data`. Products bring their variants, warehouse stock,
 * warehouses, brands, categories (with their parents) and tags. Customers used by the chosen
 * orders, wallet entries and wishlists go along. Customer secrets are never written.
 */
export async function exportStore(
  pick: Partial<Record<StoreSection, Pick>>,
  data: Row,
  includeTrash = false,
): Promise<{ count: number; names: string[] }> {
  const live = includeTrash ? {} : { deleted_at: null };
  let count = 0;
  const names: string[] = [];
  const add = (label: string, n: number) => {
    if (!n) return;
    count += n;
    names.push(`${label} (${n})`);
  };
  const customerIds = new Set<string>();
  const regionIds = new Set<string>();

  const productFilter = chosen(pick.products);
  if (productFilter) {
    const products = plain(
      await Product.find({ ...live, ...productFilter }).lean(),
    ) as Row[];
    const productIds = products.map((row) => str(row._id));
    const [variants, inventory] = await Promise.all([
      ProductVariant.find({ product: { $in: productIds } })
        .sort({ position: 1 })
        .lean()
        .then(plain) as Promise<Row[]>,
      Inventory.find({ product: { $in: productIds } })
        .lean()
        .then(plain) as Promise<Row[]>,
    ]);
    const warehouses = plain(
      await Warehouse.find({
        _id: { $in: unique(inventory.map((row) => str(row.warehouse))) },
      }).lean(),
    ) as Row[];
    for (const row of warehouses)
      for (const key of ["country", "state", "city"]) if (row[key]) regionIds.add(str(row[key]));
    const brands = plain(
      await Brand.find({ _id: { $in: unique(products.map((row) => str(row.brand))) } }).lean(),
    ) as Row[];
    // Categories with every parent above them, so the tree comes back whole.
    const categories: Row[] = [];
    let wanted = unique(products.flatMap((row) => idList(row.categories)));
    while (wanted.length) {
      const found = plain(await Category.find({ _id: { $in: wanted } }).lean()) as Row[];
      categories.push(...found);
      wanted = unique(found.map((row) => str(row.parent))).filter(
        (id) => !categories.some((row) => str(row._id) === id),
      );
    }
    const tags = await Tag.find({
      _id: { $in: unique(products.flatMap((row) => idList(row.tags))) },
    })
      .select("name slug")
      .lean();
    for (const row of products)
      row.tag_refs = tags
        .filter((tag) => idList(row.tags).includes(String(tag._id)))
        .map((tag) => ({ name: tag.name, slug: tag.slug }));
    Object.assign(data, {
      products,
      product_variants: variants,
      inventory,
      warehouses,
      brands,
      product_categories: categories,
    });
    add("Products", products.length);
  }

  const orderFilter = chosen(pick.orders);
  if (orderFilter) {
    const orders = plain(await Order.find({ ...live, ...orderFilter }).lean()) as Row[];
    for (const row of orders) if (row.customer) customerIds.add(str(row.customer));
    data.orders = orders;
    add("Orders", orders.length);
  }

  // Wallets are picked by customer: every line of each chosen customer goes along.
  if (pick.wallet === "all" || (Array.isArray(pick.wallet) && pick.wallet.length)) {
    const entries = plain(
      await WalletEntry.find(
        pick.wallet === "all"
          ? {}
          : { customer: { $in: pick.wallet.filter((id) => OID.test(id)) } },
      )
        .sort({ created_at: 1 })
        .lean(),
    ) as Row[];
    for (const row of entries) customerIds.add(str(row.customer));
    data.wallet = entries;
    add("Wallet entries", entries.length);
  }

  const wishlistFilter = chosen(pick.wishlists);
  if (wishlistFilter) {
    const wishlists = plain(await Wishlist.find(wishlistFilter).lean()) as Row[];
    const slugs = await Product.find({
      _id: {
        $in: unique(
          wishlists.flatMap((row) => rowList(row.items).map((item) => str(item.product))),
        ),
      },
    })
      .select("slug")
      .lean();
    for (const row of wishlists) {
      customerIds.add(str(row.customer));
      const mine = rowList(row.items).map((item) => str(item.product));
      row.product_refs = slugs
        .filter((item) => mine.includes(String(item._id)))
        .map((item) => ({ id: String(item._id), slug: item.slug }));
    }
    data.wishlists = wishlists;
    add("Wishlists", wishlists.length);
  }

  const couponFilter = chosen(pick.coupons);
  if (couponFilter) {
    const coupons = plain(await Coupon.find({ ...live, ...couponFilter }).lean()) as Row[];
    const [products, categories, customers] = await Promise.all([
      Product.find({ _id: { $in: unique(coupons.flatMap((row) => idList(row.products))) } })
        .select("slug")
        .lean(),
      Category.find({ _id: { $in: unique(coupons.flatMap((row) => idList(row.categories))) } })
        .select("slug")
        .lean(),
      Customer.find({ _id: { $in: unique(coupons.flatMap((row) => idList(row.customers))) } })
        .select("email")
        .lean(),
    ]);
    for (const row of coupons) {
      row.product_refs = products
        .filter((item) => idList(row.products).includes(String(item._id)))
        .map((item) => ({ id: String(item._id), slug: item.slug }));
      row.category_refs = categories
        .filter((item) => idList(row.categories).includes(String(item._id)))
        .map((item) => ({ id: String(item._id), slug: item.slug }));
      row.customer_refs = customers
        .filter((item) => idList(row.customers).includes(String(item._id)))
        .map((item) => ({ id: String(item._id), email: item.email ?? "" }));
    }
    data.coupons = coupons;
    add("Coupons", coupons.length);
  }

  const customerPick = unique([
    ...(Array.isArray(pick.customers) ? pick.customers : []),
    ...customerIds,
  ]);
  if (pick.customers === "all" || customerPick.length > 0) {
    const customers = plain(
      await Customer.find({
        ...live,
        ...(pick.customers === "all" ? {} : { _id: { $in: customerPick } }),
      })
        .select(SECRET_FIELDS.map((key) => `-${key}`).join(" "))
        .lean(),
    ) as Row[];
    for (const row of customers) {
      for (const key of SECRET_FIELDS) delete row[key];
      for (const address of rowList(row.addresses))
        for (const key of ["country_id", "state_id"])
          if (address[key]) regionIds.add(str(address[key]));
    }
    data.customers = customers;
    add("Customers", customers.length);
  }

  if (regionIds.size)
    data.regions = (
      await Region.find({ _id: { $in: unique([...regionIds]) } })
        .select("name type")
        .lean()
    ).map((row) => ({ id: String(row._id), name: row.name, type: row.type }));
  return { count, names };
}

export interface StoreImportContext {
  data: Row;
  duplicates: "skip" | "copy";
  /** Old id → new id, shared with the rest of the import (files are already in it). */
  idMap: Map<string, string>;
  /** The row with media addresses and mapped ids swapped, without its own id and dates. */
  remap: (row: Row) => Row;
  tally: (section: string, kind: "created" | "skipped" | "failed") => void;
  errors: string[];
}

/**
 * Brings store data back. Records already here (same name, slug, SKU, coupon code, customer
 * email or order number) are matched instead of duplicated; ids between related records are
 * pointed at their new copies, and stock totals are recounted from the warehouse stock.
 */
export async function importStore(ctx: StoreImportContext): Promise<void> {
  const { idMap, tally, errors } = ctx;
  const list = (key: string) => rowList(ctx.data[key]);
  const fail = (section: string, label: string, error: unknown) => {
    tally(section, "failed");
    errors.push(`${section} "${label}": ${(error as Error).message}`);
  };
  /** An id here for an old id: its new copy, or the same record when this site has it. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- any model
  const localRef = async (model: Model<any>, old: unknown): Promise<string | null> => {
    const id = str(old);
    if (!OID.test(id)) return null;
    const mapped = idMap.get(id);
    if (mapped) return mapped;
    return (await model.exists({ _id: id })) ? id : null;
  };
  const regions = rowList(ctx.data.regions);
  const regionRef = async (old: unknown): Promise<string | null> => {
    const id = str(old);
    if (!OID.test(id)) return null;
    if (await Region.exists({ _id: id })) return id;
    const ref = regions.find((row) => row.id === id);
    if (!ref) return null;
    const found = await Region.findOne({ name: str(ref.name), type: str(ref.type) })
      .select("_id")
      .lean();
    return found ? String(found._id) : null;
  };
  const refs = async (values: unknown[], resolve: (value: unknown) => Promise<string | null>) =>
    (await Promise.all(values.map(resolve))).filter((value): value is string => value !== null);

  // ---- warehouses, brands, categories: matched by name / slug, made when missing ----
  for (const row of list("warehouses")) {
    const label = str(row.name) || "warehouse";
    try {
      const found = await Warehouse.findOne({
        deleted_at: null,
        name: new RegExp(`^${escapeRegex(label.trim())}$`, "i"),
      })
        .select("_id")
        .lean();
      if (found) {
        idMap.set(str(row._id), String(found._id));
        tally("warehouses", "skipped");
        continue;
      }
      const saved = await new Warehouse({
        ...ctx.remap(row),
        country: await regionRef(row.country),
        state: await regionRef(row.state),
        city: await regionRef(row.city),
        is_default:
          row.is_default === true &&
          !(await Warehouse.exists({ deleted_at: null, is_default: true })),
        deleted_at: null,
      }).save();
      idMap.set(str(row._id), String(saved._id));
      tally("warehouses", "created");
    } catch (error) {
      fail("warehouses", label, error);
    }
  }

  for (const row of list("brands")) {
    const label = str(row.name) || "brand";
    try {
      const slug = toSlug(str(row.slug)) || toSlug(label) || "brand";
      const found = await Brand.findOne({ slug }).select("_id").lean();
      if (found) {
        idMap.set(str(row._id), String(found._id));
        tally("brands", "skipped");
        continue;
      }
      const saved = await new Brand({
        ...ctx.remap(row),
        slug,
        featured_image: await localRef(FileModel, row.featured_image),
      }).save();
      idMap.set(str(row._id), String(saved._id));
      tally("brands", "created");
    } catch (error) {
      fail("brands", label, error);
    }
  }

  // Parents first, so each child can point at its parent's new id.
  const pending = [...list("product_categories")];
  const categories: Row[] = [];
  while (pending.length) {
    const next = pending.findIndex(
      (row) => !pending.some((other) => str(other._id) === str(row.parent)),
    );
    categories.push(...pending.splice(next === -1 ? 0 : next, 1));
  }
  for (const row of categories) {
    const label = str(row.name) || "category";
    try {
      const slug = toSlug(str(row.slug)) || toSlug(label) || "category";
      const found = await Category.findOne({ slug }).select("_id").lean();
      if (found) {
        idMap.set(str(row._id), String(found._id));
        tally("product categories", "skipped");
        continue;
      }
      const saved = await new Category({
        name: label,
        slug,
        type: str(row.type) || "product",
        parent: await localRef(Category, row.parent),
        featured_image: await localRef(FileModel, row.featured_image),
        is_featured: row.is_featured === true,
      }).save();
      idMap.set(str(row._id), String(saved._id));
      tally("product categories", "created");
    } catch (error) {
      fail("product categories", label, error);
    }
  }

  // ---- products with their variants and warehouse stock ----
  const tagFor = async (ref: unknown) => {
    const { name, slug } = (ref ?? {}) as { name?: string; slug?: string };
    const clean = toSlug(str(slug)) || toSlug(str(name));
    if (!clean) return null;
    const found = await Tag.findOne({ slug: clean }).select("_id").lean();
    return found
      ? String(found._id)
      : String(
          (await new Tag({ name: str(name) || clean, slug: clean, type: "product" }).save())._id,
        );
  };
  const variants = list("product_variants");
  const inventory = list("inventory");
  const createdVariants = new Set<string>();
  const createdProducts: Array<{ id: string; row: Row }> = [];
  for (const row of list("products")) {
    const old = str(row._id);
    const label = str(row.name) || "product";
    const mine = variants.filter((variant) => str(variant.product) === old);
    try {
      const wanted = toSlug(str(row.slug)) || toSlug(label) || "product";
      const taken = await Product.findOne({ slug: wanted }).select("_id").lean();
      if (taken && ctx.duplicates === "skip") {
        // Kept as it is here; its variants are matched so orders and wishlists link to them.
        idMap.set(old, String(taken._id));
        const here = await ProductVariant.find({ product: taken._id })
          .select("sku name is_default")
          .lean();
        for (const variant of mine) {
          const match =
            (str(variant.sku) && here.find((item) => item.sku === variant.sku)) ||
            here.find((item) => item.name === variant.name) ||
            (variant.is_default ? here.find((item) => item.is_default) : undefined);
          if (match) idMap.set(str(variant._id), String(match._id));
        }
        tally("products", "skipped");
        continue;
      }
      const product = await new Product({
        ...ctx.remap(row),
        slug: taken ? await uniqueSlug(Product, wanted) : wanted,
        categories: await refs(idList(row.categories), (id) => localRef(Category, id)),
        tags: await refs(rowList(row.tag_refs), tagFor),
        brand: await localRef(Brand, row.brand),
        featured_image: await localRef(FileModel, row.featured_image),
        gallery: await refs(idList(row.gallery), (id) => localRef(FileModel, id)),
        digital_file: await localRef(FileModel, row.digital_file),
        related_products: [],
        created_at: when(row.created_at),
        deleted_at: trashedAt(row.deleted_at),
      }).save();
      const productId = String(product._id);
      try {
        for (const variant of mine) {
          let sku = str(variant.sku).trim();
          if (sku && (await ProductVariant.exists({ sku }))) {
            errors.push(
              `Product "${label}": SKU "${sku}" is already used here, so this variant was imported without a SKU.`,
            );
            sku = "";
          }
          const saved = await new ProductVariant({
            ...ctx.remap(variant),
            product: productId,
            sku,
            image: await localRef(FileModel, variant.image),
            stock: 0,
          }).save();
          idMap.set(str(variant._id), String(saved._id));
          createdVariants.add(String(saved._id));
          for (const stock of inventory.filter((item) => str(item.variant) === str(variant._id))) {
            const warehouse =
              (await localRef(Warehouse, stock.warehouse)) ??
              String((await defaultWarehouse())._id);
            await Inventory.updateOne(
              { variant: saved._id, warehouse },
              {
                $setOnInsert: { product: productId },
                $inc: { quantity: Math.max(0, Math.floor(Number(stock.quantity) || 0)) },
              },
              { upsert: true },
            );
          }
          // Variant stock = sum of its warehouses, then the product's prices and totals.
          await syncVariant(saved._id);
        }
        await syncProduct(productId);
      } catch (error) {
        // A product never stays half imported.
        await Inventory.deleteMany({ product: productId });
        await ProductVariant.deleteMany({ product: productId });
        await Product.deleteOne({ _id: productId });
        for (const variant of mine) idMap.delete(str(variant._id));
        throw error;
      }
      idMap.set(old, productId);
      createdProducts.push({ id: productId, row });
      tally("products", "created");
    } catch (error) {
      fail("products", label, error);
    }
  }
  for (const { id, row } of createdProducts) {
    const related = await refs(idList(row.related_products), (old) => localRef(Product, old));
    if (related.length)
      await Product.updateOne({ _id: id }, { $set: { related_products: related } });
  }

  // ---- customers: one per email, never duplicated ----
  const newCustomers = new Map<string, number>();
  const customerByEmail = async (email: string) =>
    email
      ? await Customer.findOne({ email: email.trim().toLowerCase() }).select("_id").lean()
      : null;
  for (const row of list("customers")) {
    const label = str(row.name) || str(row.email) || "customer";
    try {
      const email = str(row.email).trim().toLowerCase();
      const phone = str(row.phone).trim();
      const found = email
        ? await customerByEmail(email)
        : phone
          ? await Customer.findOne({ email: null, phone }).select("_id").lean()
          : null;
      if (found) {
        idMap.set(str(row._id), String(found._id));
        tally("customers", "skipped");
        continue;
      }
      const doc = ctx.remap(row);
      for (const key of SECRET_FIELDS) delete doc[key];
      const addresses = [];
      for (const address of rowList(row.addresses)) {
        const copy: Row = { ...address };
        delete copy._id;
        copy.country_id = (await regionRef(address.country_id)) ?? "";
        copy.state_id = (await regionRef(address.state_id)) ?? "";
        addresses.push(copy);
      }
      const saved = await new Customer({
        ...doc,
        email: email || null,
        addresses,
        wallet_balance: 0,
        created_at: when(row.created_at),
        deleted_at: trashedAt(row.deleted_at),
      }).save();
      idMap.set(str(row._id), String(saved._id));
      newCustomers.set(String(saved._id), round(Number(row.wallet_balance) || 0));
      tally("customers", "created");
    } catch (error) {
      fail("customers", label, error);
    }
  }

  // ---- orders: a number already used here is skipped ----
  const numbers: string[] = [];
  for (const row of list("orders")) {
    const number = str(row.number).trim();
    try {
      if (!number) throw new Error("No order number");
      const found = await Order.findOne({ number }).select("email").lean();
      if (found) {
        // The same order (same email) is linked, so wallet lines can point at it.
        if (str(found.email).toLowerCase() === str(row.email).toLowerCase())
          idMap.set(str(row._id), String(found._id));
        tally("orders", "skipped");
        continue;
      }
      let ownStock = true;
      const items = [];
      for (const item of rowList(row.items)) {
        let variant = await localRef(ProductVariant, item.variant);
        let product = await localRef(Product, item.product);
        if (!variant && str(item.sku)) {
          const bySku = await ProductVariant.findOne({ sku: str(item.sku) })
            .select("product")
            .lean();
          if (bySku) {
            variant = String(bySku._id);
            product ??= String(bySku.product);
          }
        }
        if (!variant || !createdVariants.has(variant)) ownStock = false;
        const allocations = [];
        for (const allocation of rowList(item.allocations)) {
          const warehouse = await localRef(Warehouse, allocation.warehouse);
          if (warehouse)
            allocations.push({ warehouse, quantity: Number(allocation.quantity) || 0 });
        }
        items.push({ ...ctx.remap(item), product, variant, allocations });
      }
      // Stock is only given back on cancel when it came from stock imported with this backup.
      const stockTaken = row.stock_taken === true && ownStock;
      if (!stockTaken) for (const item of items) item.allocations = [];
      const downloads = [];
      for (const download of rowList(row.downloads))
        downloads.push({
          ...download,
          product: await localRef(Product, download.product),
          token_hash: "",
        });
      const payments = rowList(row.payments).map((payment) => {
        const copy = { ...payment };
        delete copy._id;
        return copy;
      });
      const customer =
        (await localRef(Customer, row.customer)) ??
        ((await customerByEmail(str(row.email)))?._id?.toString() || null);
      const saved = await new Order({
        ...ctx.remap(row),
        number,
        customer,
        items,
        downloads,
        payments,
        stock_taken: stockTaken,
        created_at: when(row.created_at),
        deleted_at: trashedAt(row.deleted_at),
      }).save();
      idMap.set(str(row._id), String(saved._id));
      numbers.push(number);
      tally("orders", "created");
    } catch (error) {
      fail("orders", number || "order", error);
    }
  }
  if (numbers.length) await raiseOrderCounters(numbers);

  // ---- wallets: only for customers made by this import, so no balance here changes ----
  const byCustomer = new Map<string, Row[]>();
  for (const row of list("wallet"))
    byCustomer.set(str(row.customer), [...(byCustomer.get(str(row.customer)) ?? []), row]);
  let keptWallets = 0;
  for (const [oldCustomer, entries] of byCustomer) {
    const customer = idMap.get(oldCustomer);
    if (!customer || !newCustomers.has(customer)) {
      keptWallets++;
      for (let n = 0; n < entries.length; n++) tally("wallet entries", "skipped");
      continue;
    }
    entries.sort((a, b) => str(a.created_at).localeCompare(str(b.created_at)));
    let balance = 0;
    for (const row of entries) {
      try {
        await new WalletEntry({
          ...ctx.remap(row),
          customer,
          order: await localRef(Order, row.order),
          created_at: when(row.created_at),
        }).save();
        balance = round(Number(row.balance) || 0);
        tally("wallet entries", "created");
      } catch (error) {
        fail("wallet entries", str(row.note) || str(row.order_number) || "entry", error);
      }
    }
    await Customer.updateOne({ _id: customer }, { $set: { wallet_balance: balance } });
    newCustomers.delete(customer);
  }
  if (keptWallets)
    errors.push(
      `Wallet lines of ${keptWallets} customer(s) already on this site were skipped, so their balances stay as they are.`,
    );
  // New customers whose wallet lines were not in the backup start with one opening line.
  const currency = (await getSite())?.currency?.code ?? "";
  for (const [customer, balance] of newCustomers) {
    if (balance <= 0) continue;
    await new WalletEntry({
      customer,
      type: "credit",
      amount: balance,
      balance,
      note: "Opening balance from backup",
      source: "admin",
      currency,
      by: "Backup import",
    }).save();
    await Customer.updateOne({ _id: customer }, { $set: { wallet_balance: balance } });
  }

  // ---- coupons: code is unique ----
  const productBySlug = async (refList: unknown, old: unknown) => {
    const slug = rowList(refList).find((ref) => ref.id === str(old))?.slug;
    return slug
      ? ((
          await Product.findOne({ slug: str(slug) })
            .select("_id")
            .lean()
        )?._id?.toString() ?? null)
      : null;
  };
  for (const row of list("coupons")) {
    const label = str(row.code).trim().toUpperCase();
    try {
      if (!label) throw new Error("No coupon code");
      let code = label;
      if (await Coupon.exists({ code })) {
        if (ctx.duplicates === "skip") {
          tally("coupons", "skipped");
          continue;
        }
        for (let n = 2; await Coupon.exists({ code }); n++) code = `${label.slice(0, 45)}-${n}`;
      }
      const products = await refs(
        idList(row.products),
        async (old) => (await localRef(Product, old)) ?? productBySlug(row.product_refs, old),
      );
      const categories = await refs(idList(row.categories), async (old) => {
        const local = await localRef(Category, old);
        if (local) return local;
        const slug = rowList(row.category_refs).find((ref) => ref.id === str(old))?.slug;
        return slug
          ? ((
              await Category.findOne({ slug: str(slug) })
                .select("_id")
                .lean()
            )?._id?.toString() ?? null)
          : null;
      });
      const customers = await refs(idList(row.customers), async (old) => {
        const local = await localRef(Customer, old);
        if (local) return local;
        const email = rowList(row.customer_refs).find((ref) => ref.id === str(old))?.email;
        return (await customerByEmail(str(email)))?._id?.toString() ?? null;
      });
      // A coupon limited to some products, categories or customers never becomes open to all.
      const lostLimit =
        (idList(row.products).length > 0 && !products.length) ||
        (idList(row.categories).length > 0 && !categories.length) ||
        (idList(row.customers).length > 0 && !customers.length);
      if (lostLimit)
        errors.push(
          `Coupon "${code}": the products, categories or customers it is limited to are not on this site, so it was imported switched off.`,
        );
      await new Coupon({
        ...ctx.remap(row),
        code,
        products,
        categories,
        customers,
        active: row.active !== false && !lostLimit,
        created_at: when(row.created_at),
        deleted_at: trashedAt(row.deleted_at),
      }).save();
      tally("coupons", "created");
    } catch (error) {
      fail("coupons", label || "coupon", error);
    }
  }

  // ---- wishlists: one per customer ----
  for (const row of list("wishlists")) {
    const label = "wishlist";
    try {
      const customer = await localRef(Customer, row.customer);
      if (!customer) throw new Error("Its customer is not on this site");
      const products = await refs(
        rowList(row.items).map((item) => item.product),
        async (old) => (await localRef(Product, old)) ?? productBySlug(row.product_refs, old),
      );
      const addedAt = (product: string) =>
        when(
          rowList(row.items).find(
            (item) => idMap.get(str(item.product)) === product || str(item.product) === product,
          )?.added_at,
        );
      const found = await Wishlist.findOne({ customer }).select("items.product").lean();
      if (found && ctx.duplicates === "skip") {
        tally("wishlists", "skipped");
        continue;
      }
      if (found) {
        const missing = unique(products).filter(
          (product) => !found.items.some((item) => String(item.product) === product),
        );
        await Wishlist.updateOne(
          { _id: found._id },
          {
            $push: {
              items: {
                $each: missing.map((product) => ({
                  product,
                  added_at: addedAt(product) ?? new Date(),
                })),
              },
            },
          },
        );
      } else {
        await new Wishlist({
          customer,
          items: unique(products).map((product) => ({
            product,
            added_at: addedAt(product) ?? new Date(),
          })),
        }).save();
      }
      tally("wishlists", "created");
    } catch (error) {
      fail("wishlists", label, error);
    }
  }
}

/**
 * Raises the order-number counters past the imported numbers, so the next order placed here
 * never gets a number an imported order already has.
 */
async function raiseOrderCounters(numbers: string[]) {
  const settings = await getWebsiteSettings();
  const format = settings.order_format?.order_no_format || "YYMMDD0001";
  const prefix = (settings.order_format?.order_custom_prefix ?? "")
    .replace(/[^\w-]/g, "")
    .slice(0, 10)
    .toUpperCase();
  const periodLength =
    format === "YYMMDD0001" ? 6 : format === "YYMM0001" ? 4 : format === "YY0001" ? 2 : 0;
  const top = new Map<string, number>();
  for (const number of numbers) {
    const digits = prefix
      ? number.startsWith(`${prefix}-`)
        ? number.slice(prefix.length + 1)
        : ""
      : number;
    if (!/^\d+$/.test(digits) || digits.length <= periodLength) continue;
    const key = `order:${prefix}:${digits.slice(0, periodLength)}`;
    top.set(key, Math.max(top.get(key) ?? 0, Number(digits.slice(periodLength))));
  }
  for (const [key, value] of top)
    await Counter.updateOne({ key }, { $max: { value } }, { upsert: true });
}
