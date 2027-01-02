import type { Metadata } from "next";
import { getSite } from "@/lib/site";

export const metadata: Metadata = { robots: { index: false, follow: false } };

// The site name comes from the database, so these pages must not be built ahead of time.
export const dynamic = "force-dynamic";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const site = await getSite();
  return (
    <main className="auth-screen">
      <div className="auth-brand">{site?.name ?? "Kodetri Technologies"}</div>
      <div className="auth-card">{children}</div>
    </main>
  );
}
