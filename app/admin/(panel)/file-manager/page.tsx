import type { Metadata } from "next";
import { FileManager } from "@/components/admin/file-manager";
import { requirePermission } from "@/lib/auth/current";
import { can } from "@/lib/permissions";
import { getSiteUrl } from "@/lib/site";

export const metadata: Metadata = { title: "File Manager" };

export default async function FileManagerPage() {
  const admin = await requirePermission("File", "view");
  return (
    <div className="mt-3">
      <FileManager
        mode="manage"
        canUpload={can(admin.access, "File", "create")}
        canDelete={can(admin.access, "File", "delete")}
        siteUrl={await getSiteUrl()}
      />
    </div>
  );
}
