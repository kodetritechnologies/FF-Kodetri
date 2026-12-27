import { redirect } from "next/navigation";

export default async function LoginCodePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const next = typeof params.next === "string" && params.next ? params.next : "";
  redirect(next && next !== "/admin" ? `/admin/login?next=${encodeURIComponent(next)}` : "/admin/login");
}
