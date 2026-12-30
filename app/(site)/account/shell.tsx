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
  const initial = (customer.name || customer.email || "A").trim().charAt(0).toUpperCase();
  return (
    <BuiltinScope>
      <PageTitle title={title} trail={active === "/account" ? [] : [{ href: "/account", label: "My Account" }]} />
      <div className="container py-4 py-lg-5">
        <div className="row g-4 align-items-start">
          <aside className="col-lg-3">
            <div className="card site-acct-sidebar">
              <div className="site-acct-user">
                <div className="site-acct-avatar" aria-hidden="true">
                  {initial}
                </div>
                <div className="min-w-0">
                  <div className="fw-bold text-truncate">{customer.name}</div>
                  <div className="small text-body-secondary text-truncate">{customer.email || customer.phone}</div>
                </div>
              </div>
              <nav className="site-acct-nav" aria-label="Account navigation">
                {LINKS.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`site-acct-link ${active === link.href ? "is-active" : ""}`}
                    aria-current={active === link.href ? "page" : undefined}
                  >
                    <i className={`bi bi-${link.icon}`} aria-hidden="true" />
                    <span>{link.label}</span>
                  </Link>
                ))}
                <form action={logoutAction} className="mt-2 pt-2 border-top">
                  <button type="submit" className="site-acct-link site-acct-signout w-100 text-start">
                    <i className="bi bi-box-arrow-right" aria-hidden="true" />
                    <span>Sign out</span>
                  </button>
                </form>
              </nav>
            </div>
          </aside>
          <div className="col-lg-9 u-stack">{children}</div>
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
