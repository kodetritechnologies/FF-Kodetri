import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { connectDb } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/platform/auth";
import { Website } from "@/models/Website";
import { createAdminAction } from "../../actions";
import { CreateAdminForm } from "../../forms";

export const metadata: Metadata = { title: "Create Admin" };
export const dynamic = "force-dynamic";

export default async function CreateAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ website?: string }>;
}) {
  await requireSuperAdmin();
  const defaultWebsiteId = (await searchParams).website;
  await connectDb();
  const websites = await Website.find({}).sort({ name: 1 }).select("_id name primary_domain").lean();

  return (
    <>
      <PageHeader
        title="Create Admin"
        description="Add a Website Admin account on an existing website."
        action={
          <Link href="/super-admin/admins" className="btn btn-outline-secondary btn-sm">
            ← Back to Admins
          </Link>
        }
      />
      {websites.length === 0 ? (
        <div className="alert alert-warning">
          Create a Website first before adding an Admin.{" "}
          <Link href="/super-admin/websites/new">Create Website</Link>
        </div>
      ) : (
        <div className="card u-narrow">
          <div className="card-body">
            <CreateAdminForm
              websites={websites.map((w) => ({
                id: String(w._id),
                name: w.name,
                domain: w.primary_domain,
              }))}
              defaultWebsiteId={defaultWebsiteId}
              action={createAdminAction}
            />
          </div>
        </div>
      )}
    </>
  );
}
