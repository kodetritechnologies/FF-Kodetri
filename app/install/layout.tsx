import "../admin-styles";
import { AdminThemeRoot } from "@/components/admin/theme-root";

export default function InstallLayout({ children }: { children: React.ReactNode }) {
  return <AdminThemeRoot>{children}</AdminThemeRoot>;
}
