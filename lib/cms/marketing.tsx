import "server-only";
import Link from "next/link";
import type { ListDef } from "@/components/admin/record-list-page";
import { formatDateTime, timeAgo } from "@/lib/format";
import { CAMPAIGN_TYPES, CHANNELS } from "@/lib/marketing/types";
import { Campaign } from "@/models/Campaign";

export const marketingList: ListDef = {
  moduleKey: "marketing",
  module: "Marketing",
  model: Campaign,
  basePath: "/admin/marketing",
  plural: "Marketing",
  singular: "Marketing",
  searchFields: ["name", "slug", "email.subject"],
  createLabel: "Create Marketing",
  editTitle: "Edit Marketing",
  columns: ({ now, trash, basePath, timezone }) => [
    {
      key: "name",
      label: "Name",
      render: (row) => (
        <>
          <span className="fw-semibold d-block">
            {row.name}
            {row.paused ? <span className="badge bg-secondary ms-2">Paused</span> : null}
          </span>
          {trash ? (
            <span className="small text-body-secondary">/{row.slug}</span>
          ) : (
            <Link href={`${basePath}/${row._id}/edit`} className="small" target="_blank">
              /{row.slug}
            </Link>
          )}
        </>
      ),
    },
    {
      key: "channels",
      label: "Channels",
      width: "11%",
      render: (row) => (
        <span className="badge bg-info text-dark" title={(row.channels ?? []).map((value: string) => CHANNELS.find((item) => item.value === value)?.label ?? value).join(", ")}>
          {(row.channels ?? []).length} Channels
        </span>
      ),
    },
    {
      key: "events",
      label: "Events",
      width: "10%",
      render: (row) => {
        const count = (row.trigger_forms ?? []).length + (row.trigger_inquiry ? 1 : 0);
        return <span className={`badge ${count ? "bg-warning text-dark" : "bg-light text-dark border"}`}>{count} Events</span>;
      },
    },
    {
      key: "delivery",
      label: "Delivery",
      width: "16%",
      render: (row) => (
        <>
          <span className="small fw-semibold">{CAMPAIGN_TYPES.find((type) => type.value === row.campaign_type)?.label ?? row.campaign_type}</span>
          <div className="small text-body-secondary">
            {row.next_run_at && !row.paused ? `Next: ${formatDateTime(row.next_run_at, timezone)}` : row.last_run_at ? `Last sent ${timeAgo(row.last_run_at, now)}` : "Not sent yet"}
          </div>
        </>
      ),
    },
    { key: "created", label: "Created", width: "10%", render: (row) => <span title={formatDateTime(row.created_at, timezone)}>{timeAgo(row.created_at, now)}</span> },
    trash
      ? { key: "deleted", label: "Deleted", width: "10%", render: (row) => timeAgo(row.deleted_at, now) }
      : { key: "updated", label: "Updated", width: "10%", render: (row) => <span title={formatDateTime(row.updated_at, timezone)}>{timeAgo(row.updated_at, now)}</span> },
  ],
  messages: { created: "Marketing created successfully!", updated: "Campaign updated successfully!" },
};
