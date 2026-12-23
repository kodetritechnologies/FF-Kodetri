import type { Metadata } from "next";
import { InstallWizard } from "@/components/install/wizard";
import { isInstalled } from "@/lib/install/state";

export const metadata: Metadata = {
  title: "Setup",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default function InstallPage() {
  // Once installed, the wizard is never rendered again and its server actions refuse to run.
  const installed = isInstalled();

  return (
    <main className="setup-screen">
      <div className="text-center text-white mb-4">
        <div className="fs-4 fw-bold">Standalone</div>
        <div className="opacity-75">First-time setup</div>
      </div>
      {installed ? (
        <div className="card shadow mx-auto text-center" style={{ maxWidth: 560 }}>
          <div className="card-body p-4">
            <i className="bi bi-check-circle-fill text-success" style={{ fontSize: "3rem" }} aria-hidden="true" />
            <h1 className="h4 mt-2">Setup is complete</h1>
            <p className="text-body-secondary">This website is already installed. The setup wizard is switched off.</p>
            {/* A full page load on purpose: the install gate is checked on the server. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/admin/login" className="btn btn-primary">
              Go to admin sign in
            </a>
          </div>
        </div>
      ) : (
        <InstallWizard />
      )}
    </main>
  );
}
