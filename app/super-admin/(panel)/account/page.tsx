import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/page-header";
import { connectDb } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/platform/auth";
import { SuperAdmin } from "@/models/SuperAdmin";
import {
  superChangePasswordAction,
  superCreateOperatorAction,
  superUpdateAccountAction,
} from "../actions";
import { AccountProfileForm, AddSuperAdminForm, ChangePasswordForm } from "../forms";

export const metadata: Metadata = { title: "Account" };
export const dynamic = "force-dynamic";

export default async function SuperAdminAccountPage() {
  const me = await requireSuperAdmin();
  await connectDb();
  const operators = await SuperAdmin.find({}).sort({ created_at: 1 }).select("name email status is_primary").lean();

  return (
    <>
      <PageHeader title="Super Admin Account" />

      <div className="row g-4 mb-4">
        <div className="col-lg-6">
          <div className="card h-100">
            <div className="card-header fw-semibold">Profile</div>
            <div className="card-body">
              <AccountProfileForm name={me.name} email={me.email} action={superUpdateAccountAction} />
            </div>
          </div>
        </div>
        <div className="col-lg-6">
          <div className="card h-100">
            <div className="card-header fw-semibold">Change Password</div>
            <div className="card-body">
              <ChangePasswordForm action={superChangePasswordAction} />
            </div>
          </div>
        </div>
      </div>

      <div className="row g-4">
        <div className="col-lg-6">
          <div className="card">
            <div className="card-header fw-semibold">Add Super Admin Operator</div>
            <div className="card-body">
              <AddSuperAdminForm action={superCreateOperatorAction} />
            </div>
          </div>
        </div>
        <div className="col-lg-6">
          <div className="card">
            <div className="card-header fw-semibold">Super Admins ({operators.length})</div>
            <ul className="list-group list-group-flush">
              {operators.map((op) => (
                <li key={String(op._id)} className="list-group-item d-flex justify-content-between align-items-center">
                  <div>
                    <div className="fw-semibold">{op.name}</div>
                    <div className="small text-body-secondary">{op.email}</div>
                  </div>
                  <span className={`badge bg-${op.is_primary ? "primary" : "secondary"}`}>
                    {op.is_primary ? "Primary" : op.status}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </>
  );
}
