import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/current";
import { backupInventory, backupSections } from "@/lib/data-sync/backup";
import { formatDateTime } from "@/lib/format";
import { can } from "@/lib/permissions";
import { getSite } from "@/lib/site";
import { listDeletedBackups } from "@/lib/data-sync/wipe";
import { DataManager } from "./data-manager";
import { DeleteData } from "./delete-data";

export const metadata: Metadata = { title: "Data Management" };
export const dynamic = "force-dynamic";

export default async function DataManagementPage() {
  const admin = await requirePermission("DataTools", "view");
  const timeZone = (await getSite())?.timezone ?? "UTC";
  const sections = (await backupSections()).map((section) => ({
    key: section.key,
    label: section.label,
  }));
  return (
    <>
      <DataManager
        sections={(await backupSections()).map((section) => ({
          key: section.key,
          label: section.label,
          icon: section.icon,
          store: "store" in section,
          unit: "unit" in section ? section.unit : "",
        }))}
        inventory={await backupInventory()}
        canImport={can(admin.access, "DataTools", "create")}
      />
      <DeleteData
        sections={sections}
        backups={(await listDeletedBackups()).map((row) => ({ ...row, when: formatDateTime(row.at, timeZone) }))}
        canDelete={can(admin.access, "DataTools", "delete")}
        canRestore={can(admin.access, "DataTools", "create")}
      />
    </>
  );
}
