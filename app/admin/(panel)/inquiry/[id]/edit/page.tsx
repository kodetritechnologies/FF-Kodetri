import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ModuleBar } from "@/components/admin/module-bar";
import { Flash } from "@/components/admin/page-header";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { can } from "@/lib/permissions";
import { Inquiry } from "@/models/Inquiry";
import { updateInquiryAction } from "../../actions";

export const metadata: Metadata = { title: "Edit Inquiry" };

const MENU = [
  { href: "/admin/inquiry", label: "All Inquiries", icon: "list" },
  { href: "/admin/inquiry/trash", label: "Trash", icon: "trash" },
];

function ReadOnly({ label, value, rows }: { label: string; value: string; rows?: number }) {
  const id = `inq-${label.toLowerCase().replace(/\s+/g, "-")}`;
  return (
    <div>
      <label htmlFor={id} className="form-label">
        {label}
      </label>
      {rows ? (
        <textarea id={id} className="form-control" rows={rows} value={value} readOnly disabled />
      ) : (
        <input id={id} className="form-control" value={value} readOnly disabled />
      )}
    </div>
  );
}

export default async function EditInquiryPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requirePermission("Inquiry", "view");
  const { id } = await params;
  if (!/^[0-9a-f]{24}$/.test(id)) notFound();

  await connectDb();
  const inquiry = await Inquiry.findOne({ _id: id, deleted_at: null }).lean();
  if (!inquiry) notFound();
  const canUpdate = can(admin.access, "Inquiry", "update");

  return (
    <>
      <ModuleBar label="Edit Inquiry" items={MENU} />
      <Flash
        params={await searchParams}
        messages={{ updated: `Inquiry "${inquiry.name}" updated successfully!`, status: "Pick a valid status." }}
      />
      <form action={updateInquiryAction}>
        <input type="hidden" name="id" value={id} />
        <div className="row g-3">
          <div className="col-lg-8">
            <div className="card">
              <div className="card-header card-header-dark">Inquiry Information</div>
              <div className="card-body u-stack">
                <ReadOnly label="Name" value={inquiry.name} />
                <ReadOnly label="Email" value={inquiry.email} />
                <ReadOnly label="Phone" value={inquiry.phone} />
                <ReadOnly label="Inquiry Type" value={inquiry.inquiry_type} />
                <ReadOnly label="Inquiry" value={inquiry.inquiry} rows={5} />
              </div>
            </div>
          </div>
          <div className="col-lg-4">
            <div className="card">
              <div className="card-header card-header-dark">Manage Inquiry</div>
              <div className="card-body">
                <label htmlFor="status" className="form-label">
                  Status
                </label>
                <select id="status" name="status" className="form-select" defaultValue={inquiry.status} disabled={!canUpdate}>
                  <option value="new">New</option>
                  <option value="viewed">Viewed</option>
                  <option value="resolved">Resolved</option>
                </select>
              </div>
              <div className="card-footer bg-white d-flex gap-2">
                {canUpdate ? (
                  <button type="submit" className="btn btn-primary">
                    Update
                  </button>
                ) : null}
                <Link href="/admin/inquiry" className="btn btn-secondary text-white">
                  Cancel
                </Link>
              </div>
            </div>
          </div>
        </div>
      </form>
    </>
  );
}
