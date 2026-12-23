import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "Super Admin Sign in", template: "%s · Super Admin" },
  robots: { index: false, follow: false },
};

export default function SuperAdminAuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth-screen">
      <div className="auth-brand">Platform Super Admin</div>
      <div className="auth-card">{children}</div>
    </div>
  );
}
