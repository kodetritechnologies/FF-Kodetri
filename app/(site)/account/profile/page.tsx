import type { Metadata } from "next";
import { connectDb } from "@/lib/db";
import { getRegisterFields } from "@/lib/store/register-form";
import { Customer } from "@/models/Customer";
import { AccountShell, requireCustomer } from "../shell";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "Profile", robots: { index: false, follow: false } };

export default async function ProfilePage() {
  const customer = await requireCustomer("/account/profile");
  await connectDb();
  const doc = await Customer.findById(customer.id).select("name email phone gender date_of_birth marketing_opt_in password_hash extra").lean();
  return (
    <AccountShell title="Profile" active="/account/profile" customer={customer}>
      <ProfileForm values={{ name: doc?.name ?? "", email: doc?.email ?? "", phone: doc?.phone ?? "", gender: doc?.gender ?? "", dob: doc?.date_of_birth ?? "", marketing: doc?.marketing_opt_in ?? false, hasPassword: !!doc?.password_hash }} fields={(await getRegisterFields()).filter((field) => field.show_on_profile)} extra={(doc?.extra ?? {}) as Record<string, unknown>} />
    </AccountShell>
  );
}
