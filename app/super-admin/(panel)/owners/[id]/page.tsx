import { redirect } from "next/navigation";

export default function LegacyOwnerDetailRedirectPage() {
  redirect("/super-admin/admins");
}
