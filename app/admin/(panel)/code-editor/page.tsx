import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/current";
import { can } from "@/lib/permissions";
import { installedThemes, resolveActiveThemeId } from "@/lib/theme/loader";
import { fileTree } from "@/lib/theme-editor/files";
import { CodeEditor } from "./code-editor";

export const metadata: Metadata = { title: "Theme Code Editor" };
export const dynamic = "force-dynamic";

export default async function CodeEditorPage({ searchParams }: { searchParams: Promise<{ theme?: string }> }) {
  const admin = await requirePermission("ThemeEditor", "view");
  const themes = installedThemes(admin.websiteId, admin.adminDirId);
  const active = await resolveActiveThemeId();
  const wanted = (await searchParams).theme;
  const theme = wanted && themes.includes(wanted) ? wanted : (active ?? themes[0] ?? null);
  if (!theme)
    return (
      <div className="card">
        <div className="card-body text-center py-5">
          <h1 className="h5">Theme Code Editor</h1>
          <p className="text-body-secondary mb-0">No theme is installed yet. Upload one under Theme Setting first.</p>
        </div>
      </div>
    );
  return (
    <CodeEditor
      key={theme}
      theme={theme}
      themes={themes.map((id) => ({ id, active: id === active }))}
      initialTree={fileTree(theme, admin.websiteId)}
      canUpdate={can(admin.access, "ThemeEditor", "update")}
      canDelete={can(admin.access, "ThemeEditor", "delete")}
    />
  );
}
