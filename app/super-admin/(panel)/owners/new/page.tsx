import { redirect } from "next/navigation";

export default function LegacyOwnersNewRedirectPage() {
  redirect("/super-admin/admins/new");
}
