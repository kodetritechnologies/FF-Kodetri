// `as const` matters: with plain strings TypeScript cannot tell the field names, and every
// model type degrades to "any string key is a Date", which breaks query typing.
export const timestamps = { createdAt: "created_at", updatedAt: "updated_at" } as const;
export const createdOnly = { createdAt: "created_at", updatedAt: false } as const;
