import { resolveSiteIconResponse, type IconScope } from "@/lib/site/favicon";

export const dynamic = "force-dynamic";

function parseScope(raw: string | null): IconScope {
  if (raw === "platform" || raw === "admin" || raw === "site") return raw;
  return "site";
}

/** Dynamic per-tenant / platform browser tab icon endpoint. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const scope = parseScope(searchParams.get("scope"));
  const versioned = searchParams.has("v");
  return resolveSiteIconResponse(scope, { versioned });
}
