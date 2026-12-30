import type { Metadata } from "next";
import { regionChildren } from "@/lib/api-v1/regions";
import { connectDb } from "@/lib/db";
import { Customer } from "@/models/Customer";
import { AccountShell, requireCustomer } from "../shell";
import { AddressBook } from "./address-book";

export const metadata: Metadata = { title: "Addresses", robots: { index: false, follow: false } };

export default async function AddressesPage() {
  const customer = await requireCustomer("/account/addresses");
  await connectDb();
  const [doc, countries] = await Promise.all([
    Customer.findById(customer.id).select("addresses").lean(),
    regionChildren(null),
  ]);
  return (
    <AccountShell title="Addresses" active="/account/addresses" customer={customer}>
      <AddressBook
        initialCountries={countries.map((c) => ({ id: c.id, name: c.name }))}
        addresses={(doc?.addresses ?? []).map((row) => ({ id: String(row._id), name: row.name, phone: row.phone ?? "", line1: row.line1, landmark: row.landmark ?? "", city: row.city, pincode: row.pincode, state: row.state ?? "", country: row.country, country_id: row.country_id ?? "", state_id: row.state_id ?? "", type: row.type ?? "both", is_default: row.is_default ?? false }))}
      />
    </AccountShell>
  );
}
