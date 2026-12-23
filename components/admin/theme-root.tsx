import { Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";

const adminJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-flyroots-admin",
});

/** Applies Flyroots admin typography and CSS theme variables without altering layout flow. */
export function AdminThemeRoot({
  children,
  themeCss,
}: {
  children: ReactNode;
  themeCss?: string;
}) {
  return (
    <div className={`${adminJakarta.className} ${adminJakarta.variable} admin-theme-root`}>
      {themeCss ? <style id="admin-palette-vars">{themeCss}</style> : null}
      {children}
    </div>
  );
}
