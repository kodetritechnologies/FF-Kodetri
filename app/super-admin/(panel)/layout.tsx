import type { Metadata } from "next";
import { PlatformShell, type PlatformNavLink } from "@/components/platform/shell";
import { requireSuperAdmin } from "@/lib/platform/auth";
import { superAdminLogoutAction } from "../(auth)/login/actions";

export const metadata: Metadata = {
  title: { default: "Super Admin", template: "%s · Super Admin" },
  robots: { index: false, follow: false },
};

const NAV: PlatformNavLink[] = [
  { href: "/super-admin", label: "Dashboard", icon: "speedometer2", exact: true },
  { href: "/super-admin/admins", label: "Admins", icon: "people" },
  { href: "/super-admin/websites", label: "Websites", icon: "globe2" },
  { href: "/super-admin/domains", label: "Domains", icon: "hdd-network" },
  { href: "/super-admin/themes", label: "Themes", icon: "palette2" },
  { href: "/super-admin/categories", label: "Categories", icon: "tags" },
  { href: "/super-admin/regions", label: "Regions", icon: "geo-alt" },
  { href: "/super-admin/timezones", label: "Timezones", icon: "clock" },
  { href: "/super-admin/currencies", label: "Currencies", icon: "currency-exchange" },
  { href: "/super-admin/languages", label: "Languages", icon: "translate" },
  { href: "/super-admin/email", label: "Email & SMTP", icon: "envelope-at" },
  { href: "/super-admin/payments", label: "Payment Gateways", icon: "credit-card" },
  { href: "/super-admin/plans", label: "Website Plans", icon: "card-checklist" },
  { href: "/super-admin/account", label: "Account", icon: "person-gear" },
];

export default async function SuperAdminPanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSuperAdmin();

  return (
    <PlatformShell
      brand="Platform Control"
      badge="Super Admin"
      userName={user.name}
      userEmail={user.email}
      nav={NAV}
      signOut={
        <form action={superAdminLogoutAction}>
          <button type="submit" className="btn btn-outline-secondary btn-sm text-nowrap">
            <i className="bi bi-box-arrow-right me-1" aria-hidden="true" />
            Sign out
          </button>
        </form>
      }
    >
      {children}
    </PlatformShell>
  );
}
