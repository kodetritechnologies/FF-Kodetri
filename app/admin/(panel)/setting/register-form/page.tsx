import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/current";
import { can } from "@/lib/permissions";
import { getRegisterFields } from "@/lib/store/register-form";
import { RegisterFormBuilder } from "./register-form-builder";

export const metadata: Metadata = { title: "Customer Register Form" };
export const dynamic = "force-dynamic";

export default async function RegisterFormSettingPage() {
  const admin = await requirePermission("Setting", "view");
  return <RegisterFormBuilder initial={await getRegisterFields()} readOnly={!can(admin.access, "Setting", "update")} />;
}
