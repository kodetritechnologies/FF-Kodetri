import type { ButtonHTMLAttributes } from "react";

type Variant = "default" | "outline" | "secondary" | "ghost" | "destructive" | "light" | "success";
type Size = "default" | "sm" | "lg";

const VARIANT: Record<Variant, string> = {
  default: "btn-primary",
  outline: "btn-outline-primary",
  secondary: "btn-secondary text-white",
  ghost: "btn-ghost-secondary",
  destructive: "btn-danger text-white",
  light: "btn-light border",
  success: "btn-success text-white",
};

const SIZE: Record<Size, string> = { default: "", sm: "btn-sm", lg: "btn-lg" };

/** Class names for something that should look like a button (links, for example). */
export function buttonClass(variant: Variant = "default", size: Size = "default", extra = ""): string {
  return `btn ${VARIANT[variant]} ${SIZE[size]} ${extra}`.replace(/\s+/g, " ").trim();
}

export function Button({
  variant = "default",
  size = "default",
  className = "",
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return <button type={type} className={buttonClass(variant, size, className)} {...props} />;
}
