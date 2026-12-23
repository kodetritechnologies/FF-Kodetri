import { Schema as MongooseSchema, Types, type Schema } from "mongoose";

function loadTenantContext() {
  return import("@/lib/tenant/context");
}

export interface WebsiteScopeOptions {
  /** Optional website_id (e.g. `Job` can be website-scoped or platform-global). */
  optional?: boolean;
}

const QUERY_METHODS = [
  "find",
  "findOne",
  "countDocuments",
  "distinct",
  "findOneAndUpdate",
  "findOneAndDelete",
  "findOneAndReplace",
  "updateMany",
  "deleteMany",
  "replaceOne",
] as const;

const DOC_OR_QUERY_METHODS = ["updateOne", "deleteOne"] as const;

function toObjectId(id: string): Types.ObjectId {
  return new Types.ObjectId(id);
}

/**
 * Isolates a Mongoose collection by `website_id`.
 * Automatically scopes reads, writes, upserts, aggregations, and bulk ops using the
 * active Website context (from AsyncLocalStorage or request Host header), and fails
 * closed if queried without a Website context unless `skipWebsiteScope: true` or
 * `runWithoutWebsiteScope()` is explicitly used.
 */
export function websiteScopePlugin(schema: Schema, options: WebsiteScopeOptions = {}): void {
  schema.add({
    website_id: {
      type: MongooseSchema.Types.ObjectId,
      ref: "Website",
      required: !options.optional,
      default: options.optional ? null : undefined,
      index: true,
    },
  });

  schema.pre("validate", async function () {
    const doc = this as unknown as {
      website_id?: Types.ObjectId | string | null;
    };
    if (doc.website_id) return;
    const { isWebsiteScopeBypassed, resolveWebsiteContext } = await loadTenantContext();
    if (isWebsiteScopeBypassed()) return;

    const ctx = await resolveWebsiteContext();
    if (!ctx) {
      if (options.optional) return;
      throw new Error("Website scope is required before saving this record.");
    }
    if (!doc.website_id) doc.website_id = toObjectId(ctx.websiteId);
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Mongoose query/doc hooks share filter inspection
  const scopeQuery = async function (this: any) {
    const opts = (this.getOptions?.() ?? {}) as Record<string, unknown>;
    if (opts.skipWebsiteScope) return;
    const { isWebsiteScopeBypassed, resolveWebsiteContext } = await loadTenantContext();
    if (isWebsiteScopeBypassed()) return;

    const filter = (this.getFilter?.() ?? {}) as Record<string, unknown>;
    const ctx = await resolveWebsiteContext();

    if (ctx) {
      const wanted = toObjectId(ctx.websiteId);
      if (filter.website_id !== undefined) {
        if (String(filter.website_id) !== ctx.websiteId) {
          throw new Error("Cross-website query filter mismatch.");
        }
        return;
      }
      this.where({ website_id: wanted });
      return;
    }

    if (filter.website_id !== undefined) return;
    if (options.optional) return;
    const modelName = this.model?.modelName ?? "Model";
    throw new Error(`Website scope is required for query on ${modelName}.`);
  };

  for (const method of QUERY_METHODS) {
    schema.pre(method, scopeQuery);
  }
  for (const method of DOC_OR_QUERY_METHODS) {
    schema.pre(method, { document: false, query: true }, scopeQuery);
  }

  schema.pre("insertMany", async function (docs) {
    const { isWebsiteScopeBypassed, resolveWebsiteContext } = await loadTenantContext();
    if (isWebsiteScopeBypassed()) return;
    const list = Array.isArray(docs) ? docs : [docs];
    const ctx = await resolveWebsiteContext();
    for (const item of list) {
      if (!item || typeof item !== "object") continue;
      if (!item.website_id) {
        if (!ctx) {
          if (options.optional) continue;
          throw new Error("Website scope is required for insertMany.");
        }
        item.website_id = toObjectId(ctx.websiteId);
      }
    }
  });

  schema.pre("aggregate", async function () {
    const opts = (this.options ?? {}) as Record<string, unknown>;
    if (opts.skipWebsiteScope) return;
    const { isWebsiteScopeBypassed, resolveWebsiteContext } = await loadTenantContext();
    if (isWebsiteScopeBypassed()) return;
    const pipeline = this.pipeline();
    const first = pipeline[0] as { $match?: Record<string, unknown> } | undefined;
    const ctx = await resolveWebsiteContext();
    if (ctx) {
      const wanted = toObjectId(ctx.websiteId);
      if (first?.$match && first.$match.website_id !== undefined) {
        if (String(first.$match.website_id) !== ctx.websiteId) {
          throw new Error("Cross-website aggregate filter mismatch.");
        }
        return;
      }
      pipeline.unshift({ $match: { website_id: wanted } });
      return;
    }
    if (first?.$match && first.$match.website_id !== undefined) return;
    if (options.optional) return;
    throw new Error("Website scope is required for aggregate.");
  });

  schema.pre("bulkWrite", async function (ops) {
    const { isWebsiteScopeBypassed, resolveWebsiteContext } = await loadTenantContext();
    if (isWebsiteScopeBypassed()) return;
    const ctx = await resolveWebsiteContext();
    if (!ctx) {
      if (options.optional) return;
      throw new Error("Website scope is required for bulkWrite.");
    }
    const wanted = toObjectId(ctx.websiteId);
    for (const op of ops) {
      if ("insertOne" in op && op.insertOne?.document) {
        if (!op.insertOne.document.website_id) op.insertOne.document.website_id = wanted;
      } else if ("updateOne" in op && op.updateOne) {
        op.updateOne.filter = { ...op.updateOne.filter, website_id: wanted };
      } else if ("updateMany" in op && op.updateMany) {
        op.updateMany.filter = { ...op.updateMany.filter, website_id: wanted };
      } else if ("deleteOne" in op && op.deleteOne) {
        op.deleteOne.filter = { ...op.deleteOne.filter, website_id: wanted };
      } else if ("deleteMany" in op && op.deleteMany) {
        op.deleteMany.filter = { ...op.deleteMany.filter, website_id: wanted };
      } else if ("replaceOne" in op && op.replaceOne) {
        op.replaceOne.filter = { ...op.replaceOne.filter, website_id: wanted };
        if (op.replaceOne.replacement && !op.replaceOne.replacement.website_id) {
          op.replaceOne.replacement.website_id = wanted;
        }
      }
    }
  });
}
