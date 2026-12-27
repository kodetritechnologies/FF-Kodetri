import { NextResponse } from "next/server";
import { requestNow } from "@/lib/site/now";
import { resolveActiveTheme } from "@/lib/theme/loader";
import { loadThemeDataPayload } from "@/lib/theme/theme-data";
import { ensureThemeSeeded } from "@/lib/theme/theme-seeds";

export async function GET() {
  const theme = await resolveActiveTheme();
  if (!theme) return NextResponse.json({ ok: false, error: "No active theme" }, { status: 404 });
  await ensureThemeSeeded(theme.info.id);
  const data = await loadThemeDataPayload(theme.info.id, theme.info.data, requestNow());
  return NextResponse.json({ ok: true, data: data ?? { themeId: theme.info.id } });
}
