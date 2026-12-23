import { redirect } from "next/navigation";

export default function LegacyOwnersRedirectPage() {
  redirect("/super-admin/admins");
}
