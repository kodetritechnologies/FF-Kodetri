import type { Metadata } from "next";
import { API_ENDPOINTS } from "@/lib/api-v1/endpoints";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { can } from "@/lib/permissions";
import { getSite, getSiteUrl } from "@/lib/site";
import { requestNow } from "@/lib/site/now";
import { ApiKey } from "@/models/ApiKey";
import { ApiKeysManager } from "./api-keys-manager";

export const metadata: Metadata = { title: "API Keys" };
export const dynamic = "force-dynamic";

export default async function ApiKeysPage() {
  const admin = await requirePermission("ApiKey", "view");
  await connectDb();
  const [rows, site, baseUrl] = await Promise.all([ApiKey.find().sort({ created_at: -1 }).lean(), getSite(), getSiteUrl()]);
  const timezone = site?.timezone;
  const now = requestNow().getTime();
  return (
    <ApiKeysManager
      canCreate={can(admin.access, "ApiKey", "create")}
      canDelete={can(admin.access, "ApiKey", "delete")}
      baseUrl={baseUrl}
      endpoints={API_ENDPOINTS}
      keys={rows.map((row) => ({
        id: String(row._id),
        name: row.name,
        visible: row.visible_key,
        created: formatDateTime(row.created_at, timezone),
        createdBy: row.created_by_name,
        expires: row.expires_at ? formatDateTime(row.expires_at, timezone) : "",
        expired: row.expires_at ? row.expires_at.getTime() <= now : false,
        lastUsed: row.last_used_at ? formatDateTime(row.last_used_at, timezone) : "",
        uses: row.uses ?? 0,
      }))}
    />
  );
}
