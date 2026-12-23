import type { Metadata } from "next";
import { ModuleBar } from "@/components/admin/module-bar";
import { requirePermission } from "@/lib/auth/current";
import { CreatePageForm } from "./create-form";

export const metadata: Metadata = { title: "Create Page" };

export default async function CreatePagePage() {
  await requirePermission("Page", "create");
  return (
    <>
      <ModuleBar
        label="Create Page"
        items={[
          { href: "/admin/pages/create", label: "Create New Page", icon: "pencil" },
          { href: "/admin/pages", label: "All Pages", icon: "list" },
          { href: "/admin/pages/trash", label: "Trash Pages", icon: "trash" },
        ]}
      />
      <div className="row justify-content-center">
        <div className="col-md-10 col-lg-8">
          <div className="card">
            <div className="card-body text-center p-4 p-md-5">
              <h1 className="h3 mb-2">Create a New Page</h1>
              <p className="text-body-secondary mb-4">
                Give your page a title to get started. You can add the content and SEO details next.
              </p>
              <CreatePageForm />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
