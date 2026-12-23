import Link from "next/link";
import { redirect } from "next/navigation";
import { BuiltinScope } from "@/components/site/builtin-scope";
import { PageTitle } from "@/components/site/page-title";
import { currentCustomer, type CurrentCustomer } from "@/lib/store/customer-auth";
import { requireStore } from "@/lib/store/site";
import { logoutAction } from "./actions";

const LINKS = [
  { href: "/account", label: "Dashboard", icon: "speedometer2" },
  { href: "/account/orders", label: "My Orders", icon: "bag-check" },
  { href: "/account/downloads", label: "Downloads", icon: "download" },
  { href: "/account/wishlist", label: "Wishlist", icon: "heart" },
  { href: "/account/wallet", label: "Wallet", icon: "wallet2" },
  { href: "/account/coupons", label: "Coupons", icon: "ticket-perforated" },
  { href: "/account/reviews", label: "Reviews", icon: "star" },
  { href: "/account/support-tickets", label: "Support Tickets", icon: "headset" },
  { href: "/account/addresses", label: "Addresses", icon: "geo-alt" },
  { href: "/account/profile", label: "Profile", icon: "person" },
];

/** The signed-in customer, or a trip to the sign-in page (coming back here afterwards). */
export async function requireCustomer(back: string): Promise<CurrentCustomer> {
  await requireStore();
  const customer = await currentCustomer();
  if (!customer) redirect(`/account/login?next=${encodeURIComponent(back)}`);
  return customer;
}

export function AccountShell({ title, active, customer, children }: { title: string; active: string; customer: CurrentCustomer; children: React.ReactNode }) {
  return (
    <BuiltinScope>
      <PageTitle title={title} trail={active === "/account" ? [] : [{ href: "/account", label: "My Account" }]} />
      <div className="container py-4">
        <div className="row g-4">
          <aside className="col-lg-3">
            <div className="card">
              <div className="card-body">
                <div className="fw-semibold">{customer.name}</div>
                <div className="small text-body-secondary text-break">{customer.email || customer.phone}</div>
              </div>
              <div className="list-group list-group-flush">
                {LINKS.map((link) => (
                  <Link key={link.href} href={link.href} className={`list-group-item list-group-item-action ${active === link.href ? "active" : ""}`} aria-current={active === link.href ? "page" : undefined}>
                    <i className={`bi bi-${link.icon} me-2`} aria-hidden="true" />
                    {link.label}
                  </Link>
                ))}
                <form action={logoutAction}>
                  <button type="submit" className="list-group-item list-group-item-action text-danger">
                    <i className="bi bi-box-arrow-right me-2" aria-hidden="true" />
                    Sign out
                  </button>
                </form>
              </div>
            </div>
          </aside>
          <div className="col-lg-9">{children}</div>
        </div>
      </div>
    </BuiltinScope>
  );
}

/** Sign-in, register and password pages: a centred card. */
export function AuthCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <BuiltinScope>
      <PageTitle title={title} />
      <div className="container py-5">
        <div className="row justify-content-center">
          <div className="col-md-7 col-lg-5">
            <div className="card shadow-sm">
              <div className="card-body p-4">{children}</div>
            </div>
          </div>
        </div>
      </div>
    </BuiltinScope>
  );
}
