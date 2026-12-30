"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CartView } from "@/lib/store/cart";
import type { RegisterField } from "@/lib/store/register-form-def";

export type CustomerAuthMethod = "email_password" | "email_otp" | "mobile_otp";

export interface SiteCustomerSummary {
  name: string;
  email: string;
  phone: string;
}

export interface SitePaymentSummary {
  cod: boolean;
  online: string[];
  codPrepay?: number;
}

export interface OpenSiteAuthOptions {
  tab?: "login" | "register";
  next?: string;
  banner?: string;
  onSuccess?: (data: { signedIn: boolean; customer: SiteCustomerSummary | null; cart?: CartView | null }) => void;
}

export interface SiteAuthStateSnapshot {
  signedIn: boolean;
  customer: SiteCustomerSummary | null;
  method: CustomerAuthMethod;
  isLocalOtp: boolean;
}

declare global {
  interface Window {
    __SITE_AUTH__?: SiteAuthStateSnapshot;
    __SITE_CART__?: CartView | null;
    __THEME_DATA__?: {
      themeId?: string;
      preview?: boolean;
      products?: Array<{
        id: string;
        slug: string;
        name: string;
        variants?: Array<{ id: string }>;
      }>;
    };
    openSiteAuthModal?: (options?: OpenSiteAuthOptions) => void;
    closeSiteAuthModal?: () => void;
    openSiteCartDrawer?: () => void;
    closeSiteCartDrawer?: () => void;
    storeAddToCart?: (variantOrSlug?: string, qty?: number, opts?: { openDrawer?: boolean }) => Promise<CartView | null>;
    storeBuyNow?: (variantOrSlug?: string, qty?: number) => Promise<void>;
  }
}

function safeNextPath(raw: unknown): string {
  const val = typeof raw === "string" ? raw.trim() : "";
  if (!val) return "";
  return /^\/(?!\/)[\w\-./?=&%]*$/.test(val) && !val.startsWith("/admin") ? val : "";
}

function inputTypeForExtra(type: RegisterField["type"]): string {
  if (type === "phone") return "tel";
  if (type === "number" || type === "email" || type === "date") return type;
  return "text";
}

function formatMoney(symbol: string, amount: number): string {
  const rounded = Math.round((Number(amount) || 0) * 100) / 100;
  return `${symbol}${rounded.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function gatewayLabel(id: string): string {
  const map: Record<string, string> = {
    razorpay: "Razorpay",
    phonepe: "PhonePe",
    stripe: "Stripe",
    paypal: "PayPal",
  };
  return map[id] ?? id;
}

/** Parses rgb(...) / #hex into luminance so contrasting ink (#fff vs #0f172a) stays readable. */
function contrastInkForCssColor(color: string): string {
  const match = color.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (match) {
    const [r, g, b] = [Number(match[1]), Number(match[2]), Number(match[3])];
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.68 ? "#0f172a" : "#ffffff";
  }
  const hex = color.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    let raw = hex[1];
    if (raw.length === 3) raw = raw.split("").map((c) => c + c).join("");
    const r = Number.parseInt(raw.slice(0, 2), 16);
    const g = Number.parseInt(raw.slice(2, 4), 16);
    const b = Number.parseInt(raw.slice(4, 6), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.68 ? "#0f172a" : "#ffffff";
  }
  return "#ffffff";
}

function isUsableAccent(color: string): boolean {
  const c = color.trim().toLowerCase();
  if (!c || c === "transparent" || c === "rgba(0, 0, 0, 0)" || c === "inherit") return false;
  if (c === "rgb(255, 255, 255)" || c === "#fff" || c === "#ffffff") return false;
  if (c === "rgb(248, 250, 252)" || c === "rgb(241, 245, 249)") return false;
  return true;
}

/**
 * Automatically inherits the active theme's primary color, contrast ink, font family,
 * and button corner radius so Auth Modal, Cart Drawer, and Checkout blend seamlessly
 * into ANY uploaded or bundled theme with zero backend changes.
 */
function syncActiveThemeTokens() {
  if (typeof window === "undefined") return;
  const root = document.documentElement;
  const rootStyles = window.getComputedStyle(root);
  const bodyStyles = window.getComputedStyle(document.body);

  const varCandidates = [
    "--site-primary",
    "--color-primary",
    "--color-royal",
    "--kumkum",
    "--accent",
    "--flavor-color",
    "--primary",
    "--brand-primary",
    "--theme-color",
    "--main-color",
  ];

  let accent = "";
  for (const name of varCandidates) {
    const val = rootStyles.getPropertyValue(name).trim();
    if (isUsableAccent(val)) {
      accent = val;
      break;
    }
  }

  let radius = "";
  const ctaSelectors = [
    "header .btn--primary",
    "header .btn-primary",
    "header .nav-visit-btn",
    "header .cta-pill",
    ".btn--primary",
    ".btn-kumkum",
    ".th-btn.style3",
    "main .btn-primary",
    "header button:not(.nav-icon-btn):not(.menu-toggle):not(.mobile-menu-btn)",
  ];
  for (const sel of ctaSelectors) {
    const el = document.querySelector<HTMLElement>(sel);
    if (!el || el.closest(".sa-blocks")) continue;
    const cs = window.getComputedStyle(el);
    if (!accent && isUsableAccent(cs.backgroundColor)) accent = cs.backgroundColor;
    if (!radius && cs.borderRadius && cs.borderRadius !== "0px") radius = cs.borderRadius;
    if (accent && radius) break;
  }

  if (accent) {
    root.style.setProperty("--site-accent", accent);
    root.style.setProperty("--site-accent-ink", contrastInkForCssColor(accent));
    root.style.setProperty("--brand-600", accent);
  }
  if (radius) {
    root.style.setProperty("--site-radius", radius);
  }
  const font = bodyStyles.fontFamily;
  if (font) {
    root.style.setProperty("--site-font", font);
  }
}

function resolveVariantFromDomOrData(variantOrSlug?: string): string {
  const input = String(variantOrSlug ?? "").trim();
  const products = window.__THEME_DATA__?.products ?? [];
  if (/^[0-9a-f]{24}$/i.test(input)) return input;
  if (input) {
    const matched = products.find((p) => p.slug === input || p.id === input);
    const matchedVar = matched?.variants?.[0]?.id;
    if (matchedVar) return matchedVar;
  }
  const firstWithVar = products.find((p) => p.variants && p.variants.length > 0);
  return firstWithVar?.variants?.[0]?.id ?? "";
}

/** Six individual OTP digit boxes with arrow navigation, backspace support, and paste-to-submit. */
function SiteOtpBoxes({
  value,
  onChange,
  onComplete,
  disabled,
  autoFocus = true,
}: {
  value: string;
  onChange: (next: string) => void;
  onComplete?: (code: string) => void;
  disabled: boolean;
  autoFocus?: boolean;
}) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const completedRef = useRef(false);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? "");

  useEffect(() => {
    if (value.length < 6) {
      completedRef.current = false;
    } else if (value.length === 6 && !completedRef.current && !disabled && onComplete) {
      completedRef.current = true;
      onComplete(value);
    }
  }, [value, disabled, onComplete]);

  useEffect(() => {
    if (!autoFocus || disabled) return;
    const t = window.setTimeout(() => refs.current[0]?.focus(), 30);
    return () => window.clearTimeout(t);
  }, [autoFocus, disabled]);

  const setDigitAt = (index: number, raw: string) => {
    const clean = raw.replace(/\D/g, "");
    if (!clean && raw !== "") return;
    const nextArr = [...digits];
    if (clean.length > 1) {
      for (let i = 0; i < clean.length && index + i < 6; i++) {
        nextArr[index + i] = clean[i];
      }
      const nextVal = nextArr.join("").slice(0, 6);
      onChange(nextVal);
      refs.current[Math.min(5, index + clean.length)]?.focus();
      return;
    }
    nextArr[index] = clean;
    onChange(nextArr.join(""));
    if (clean && index < 5) {
      refs.current[index + 1]?.focus();
    }
  };

  return (
    <div className="site-otp-boxes" role="group" aria-label="Enter 6-digit OTP">
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(el) => {
            refs.current[index] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={index === 0 ? "one-time-code" : "off"}
          maxLength={6}
          aria-label={`OTP digit ${index + 1}`}
          className="site-otp-box"
          value={digit}
          disabled={disabled}
          onChange={(e) => setDigitAt(index, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Backspace") {
              if (digits[index]) {
                e.preventDefault();
                setDigitAt(index, "");
              } else if (index > 0) {
                e.preventDefault();
                refs.current[index - 1]?.focus();
                setDigitAt(index - 1, "");
              }
            } else if (e.key === "ArrowLeft" && index > 0) {
              e.preventDefault();
              refs.current[index - 1]?.focus();
            } else if (e.key === "ArrowRight" && index < 5) {
              e.preventDefault();
              refs.current[index + 1]?.focus();
            }
          }}
          onPaste={(e) => {
            e.preventDefault();
            setDigitAt(index, e.clipboardData.getData("text"));
          }}
        />
      ))}
    </div>
  );
}

/**
 * Universal Storefront Experience Engine mounted on EVERY e-commerce website:
 * 1) Unified Auth Modal (auto-registers first-time OTP users; 6 separate OTP boxes; local 123456 hint)
 * 2) Drop-in Header/Section Component Hydration ([data-store-account], [data-store-cart-count], [data-store-add], [data-store-buy], [data-store-checkout])
 * 3) Slide-Over Cart Drawer powered by /api/site/cart + Admin COD/Payment Gateways
 * 4) Automatic active-theme CSS/color/radius adaptation with zero backend edits needed per theme.
 */
export function SiteAuthModal({
  siteName,
  initialMethod,
  initialIsLocalOtp,
  initialCustomer,
  initialRegisterFields,
  initialCart,
  initialPayments,
}: {
  siteName: string;
  initialMethod: CustomerAuthMethod;
  initialIsLocalOtp: boolean;
  initialCustomer: SiteCustomerSummary | null;
  initialRegisterFields: RegisterField[];
  initialCart: CartView | null;
  initialPayments: SitePaymentSummary | null;
}) {
  const router = useRouter();

  const [authOpen, setAuthOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [tab, setTab] = useState<"login" | "register">("login");
  const [step, setStep] = useState<"form" | "code">("form");
  const [liveAuth, setLiveAuth] = useState<{
    method?: CustomerAuthMethod;
    isLocalOtp?: boolean;
    signedIn?: boolean;
    customer?: SiteCustomerSummary | null;
    registerFields?: RegisterField[];
  } | null>(null);
  const [cart, setCart] = useState<CartView | null>(initialCart);
  const [payments, setPayments] = useState<SitePaymentSummary | null>(initialPayments);
  const [toastMsg, setToastMsg] = useState("");

  const method = liveAuth?.method ?? initialMethod;
  const isLocalOtp = liveAuth?.isLocalOtp ?? initialIsLocalOtp;
  const signedIn = liveAuth?.signedIn ?? Boolean(initialCustomer);
  const customer = liveAuth && "customer" in liveAuth ? (liveAuth.customer ?? null) : initialCustomer;
  const registerFields = liveAuth?.registerFields ?? initialRegisterFields;
  const isOtpMode = method !== "email_password";

  const [who, setWho] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [pendingWho, setPendingWho] = useState("");
  const [redirectTo, setRedirectTo] = useState("");
  const [bannerMsg, setBannerMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [infoMsg, setInfoMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [cartBusy, setCartBusy] = useState(false);
  const [profileMenuPos, setProfileMenuPos] = useState<{ top: number; right: number } | null>(null);

  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regConfirm, setRegConfirm] = useState("");
  const [regMarketing, setRegMarketing] = useState(false);
  const [extraValues, setExtraValues] = useState<Record<string, unknown>>({});

  const signedInRef = useRef(signedIn);
  const onSuccessRef = useRef<OpenSiteAuthOptions["onSuccess"] | undefined>(undefined);
  const whoInputRef = useRef<HTMLInputElement | null>(null);
  const regNameInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(""), 2600);
  }, []);

  /** Syncs declarative drop-in elements (`[data-store-account]`, `[data-store-cart-count]`, etc.) in ANY theme. */
  const syncDeclarativeDom = useCallback(
    (isAuthed: boolean, cust: SiteCustomerSummary | null, currentCart: CartView | null) => {
      const count = currentCart?.count ?? 0;
      const sym = currentCart?.currency?.symbol ?? "";
      const subtotalText = currentCart ? formatMoney(sym, currentCart.subtotal) : "";
      const cleanName = cust?.name ? cust.name.trim() : "";
      const firstName = cleanName ? cleanName.split(/\s+/)[0] : "";
      const initial = cleanName ? cleanName.charAt(0).toUpperCase() : "A";

      document.querySelectorAll<HTMLElement>("[data-store-cart-count]").forEach((el) => {
        el.textContent = String(count);
        el.dataset.count = String(count);
      });
      document.querySelectorAll<HTMLElement>("[data-store-cart-total]").forEach((el) => {
        if (subtotalText) el.textContent = subtotalText;
      });
      document.querySelectorAll<HTMLElement>("[data-store-account]").forEach((el) => {
        el.hidden = false;
        el.classList.toggle("is-avatar", isAuthed);
        el.title = isAuthed && cleanName ? `My Account (${cleanName})` : "Sign in";
        if (el.tagName === "A") {
          (el as HTMLAnchorElement).href = isAuthed ? "/account" : "/account/login";
        }
        const lbl = el.querySelector<HTMLElement>("[data-store-account-label]");
        if (lbl) {
          lbl.textContent = isAuthed
            ? el.hasAttribute("data-store-account-full")
              ? firstName || "Account"
              : initial
            : "Sign in";
        }
      });
      document.querySelectorAll<HTMLElement>("[data-store-account-initial]").forEach((el) => {
        el.textContent = isAuthed ? initial : "";
      });
      document.querySelectorAll<HTMLElement>("[data-store-account-label]").forEach((el) => {
        if (!el.closest("[data-store-account]")) {
          el.textContent = isAuthed ? initial : "Sign in";
        }
      });
      document.querySelectorAll<HTMLElement>("[data-store-guest-only]").forEach((el) => {
        el.hidden = isAuthed;
      });
      document.querySelectorAll<HTMLElement>("[data-store-user-only]").forEach((el) => {
        el.hidden = !isAuthed;
      });
    },
    [],
  );

  useEffect(() => {
    signedInRef.current = signedIn;
    window.__SITE_AUTH__ = { signedIn, customer, method, isLocalOtp };
    window.__SITE_CART__ = cart;
    syncDeclarativeDom(signedIn, customer, cart);
  }, [signedIn, customer, method, isLocalOtp, cart, syncDeclarativeDom]);

  useEffect(() => {
    syncActiveThemeTokens();
    const timer = window.setTimeout(syncActiveThemeTokens, 120);
    return () => window.clearTimeout(timer);
  }, []);

  const syncFromServer = useCallback(async () => {
    try {
      const [authRes, cartRes] = await Promise.all([
        fetch("/api/site/auth", { method: "GET", credentials: "same-origin", cache: "no-store" }),
        fetch("/api/site/cart", { method: "GET", credentials: "same-origin", cache: "no-store" }),
      ]);
      const authBody = await authRes.json().catch(() => null);
      if (authRes.ok && authBody?.ok && authBody.data) {
        const d = authBody.data;
        setLiveAuth({
          method: d.method ?? initialMethod,
          isLocalOtp: typeof d.isLocalOtp === "boolean" ? d.isLocalOtp : initialIsLocalOtp,
          signedIn: Boolean(d.signedIn),
          customer: d.customer ?? null,
          registerFields: Array.isArray(d.registerFields) ? d.registerFields : initialRegisterFields,
        });
      }
      const cartBody = await cartRes.json().catch(() => null);
      if (cartRes.ok && cartBody?.ok && cartBody.data) {
        if (cartBody.data.cart) setCart(cartBody.data.cart);
        if (cartBody.data.paymentMethods) setPayments(cartBody.data.paymentMethods);
      }
    } catch {
      // Ignore transient errors
    }
  }, [initialMethod, initialIsLocalOtp, initialRegisterFields]);

  const closeModal = useCallback(() => {
    setAuthOpen(false);
    setBusy(false);
    onSuccessRef.current = undefined;
  }, []);

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
  }, []);

  const performLogout = useCallback(async () => {
    setProfileMenuPos(null);
    const body = await fetch("/api/site/auth", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    })
      .then((r) => r.json().catch(() => null))
      .catch(() => null);

    setLiveAuth((prev) => ({ ...(prev ?? {}), signedIn: false, customer: null }));
    if (body?.data?.cart) setCart(body.data.cart);
    window.__SITE_AUTH__ = { signedIn: false, customer: null, method, isLocalOtp };
    window.dispatchEvent(
      new CustomEvent("site-auth:changed", { detail: { signedIn: false, customer: null } }),
    );
    showToast("Signed out.");
    const curPath = window.location.pathname;
    if (curPath.startsWith("/account") || curPath.startsWith("/checkout")) {
      window.location.assign("/");
    } else {
      router.refresh();
    }
  }, [isLocalOtp, method, router, showToast]);

  const openModal = useCallback(
    (options?: OpenSiteAuthOptions) => {
      syncActiveThemeTokens();
      const opts = options ?? {};
      setDrawerOpen(false);
      setTab(opts.tab === "register" ? "register" : "login");
      setStep("form");
      setErrorMsg("");
      setInfoMsg("");
      setCode("");
      setPassword("");
      setPendingWho("");
      setRedirectTo(safeNextPath(opts.next));
      setBannerMsg(opts.banner ?? "");
      onSuccessRef.current = opts.onSuccess;
      setBusy(false);
      setAuthOpen(true);
      void syncFromServer();
    },
    [syncFromServer],
  );

  const openCartDrawer = useCallback(() => {
    syncActiveThemeTokens();
    setAuthOpen(false);
    setDrawerOpen(true);
    void syncFromServer();
  }, [syncFromServer]);

  const mutateServerCart = useCallback(
    async (action: "add" | "set" | "replace", variantId: string, quantity: number): Promise<CartView | null> => {
      if (!variantId) {
        showToast("No purchasable product variant found.");
        return null;
      }
      setCartBusy(true);
      try {
        const res = await fetch("/api/site/cart", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, variantId, quantity }),
        });
        const body = await res.json().catch(() => null);
        if (!res.ok || !body?.ok) {
          showToast(body?.error?.message || "Could not update cart.");
          return null;
        }
        const nextCart = (body.data?.cart ?? null) as CartView | null;
        if (nextCart) setCart(nextCart);
        if (body.data?.paymentMethods) setPayments(body.data.paymentMethods);
        return nextCart;
      } catch {
        showToast("Connection error. Please try again.");
        return null;
      } finally {
        setCartBusy(false);
      }
    },
    [showToast],
  );

  const storeAddToCart = useCallback(
    async (variantOrSlug?: string, qty = 1, opts?: { openDrawer?: boolean }): Promise<CartView | null> => {
      const vid = resolveVariantFromDomOrData(variantOrSlug);
      const nextCart = await mutateServerCart("add", vid, Math.max(1, qty));
      if (nextCart) {
        if (opts?.openDrawer !== false) {
          openCartDrawer();
        }
        showToast("Added to your cart.");
      }
      return nextCart;
    },
    [mutateServerCart, openCartDrawer, showToast],
  );

  const storeBuyNow = useCallback(
    async (variantOrSlug?: string, qty = 1): Promise<void> => {
      const vid = resolveVariantFromDomOrData(variantOrSlug);
      const nextCart = await mutateServerCart("replace", vid, Math.max(1, qty));
      if (!nextCart) return;
      if (signedInRef.current) {
        window.location.assign("/checkout");
      } else {
        openModal({
          tab: "login",
          next: "/checkout",
          banner: "Sign in or register in one step to continue to Checkout — your item stays in your cart.",
        });
      }
    },
    [mutateServerCart, openModal],
  );

  useEffect(() => {
    window.openSiteAuthModal = openModal;
    window.closeSiteAuthModal = closeModal;
    window.openSiteCartDrawer = openCartDrawer;
    window.closeSiteCartDrawer = closeDrawer;
    window.storeAddToCart = storeAddToCart;
    window.storeBuyNow = storeBuyNow;
    return () => {
      if (window.openSiteAuthModal === openModal) delete window.openSiteAuthModal;
      if (window.closeSiteAuthModal === closeModal) delete window.closeSiteAuthModal;
      if (window.openSiteCartDrawer === openCartDrawer) delete window.openSiteCartDrawer;
      if (window.closeSiteCartDrawer === closeDrawer) delete window.closeSiteCartDrawer;
      if (window.storeAddToCart === storeAddToCart) delete window.storeAddToCart;
      if (window.storeBuyNow === storeBuyNow) delete window.storeBuyNow;
    };
  }, [openModal, closeModal, openCartDrawer, closeDrawer, storeAddToCart, storeBuyNow]);

  // Escape closes modals / drawers / profile menu, lock scroll for overlays.
  useEffect(() => {
    if (!authOpen && !drawerOpen && !profileMenuPos) return;
    const prevOverflow = authOpen || drawerOpen ? document.body.style.overflow : "";
    if (authOpen || drawerOpen) document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (profileMenuPos) setProfileMenuPos(null);
        if (authOpen) closeModal();
        if (drawerOpen) closeDrawer();
      }
    };
    const onResize = () => {
      if (profileMenuPos) setProfileMenuPos(null);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onResize);
    const focusTimer = window.setTimeout(() => {
      if (authOpen && step === "form") {
        if (tab === "register" && !isOtpMode) regNameInputRef.current?.focus();
        else whoInputRef.current?.focus();
      }
    }, 30);
    return () => {
      if (authOpen || drawerOpen) document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResize);
      window.clearTimeout(focusTimer);
    };
  }, [authOpen, drawerOpen, profileMenuPos, step, tab, isOtpMode, closeModal, closeDrawer]);

  // Universal capture-phase delegation across ANY website or theme template.
  useEffect(() => {
    const onCustomOpen = (event: Event) => {
      openModal((event as CustomEvent<OpenSiteAuthOptions>).detail);
    };
    const onAuthChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ signedIn?: boolean; customer?: SiteCustomerSummary | null; cart?: CartView | null }>).detail;
      if (!detail || typeof detail !== "object") return;
      setLiveAuth((prev) => ({
        ...(prev ?? {}),
        ...(typeof detail.signedIn === "boolean" ? { signedIn: detail.signedIn } : {}),
        ...("customer" in detail ? { customer: detail.customer ?? null } : {}),
      }));
      if (detail.cart) setCart(detail.cart);
    };

    const readQtyForTrigger = (trigger: HTMLElement): number => {
      const srcSel = trigger.dataset.qtySource;
      if (srcSel) {
        const srcEl = document.querySelector<HTMLElement>(srcSel);
        if (srcEl) {
          const val = "value" in srcEl ? (srcEl as HTMLInputElement).value : srcEl.textContent;
          const parsed = Number.parseInt(String(val ?? "1"), 10);
          if (Number.isFinite(parsed) && parsed > 0) return parsed;
        }
      }
      const attrQty = Number.parseInt(trigger.dataset.qty ?? "1", 10);
      return Number.isFinite(attrQty) && attrQty > 0 ? attrQty : 1;
    };

    const resolveTargetForTrigger = (trigger: HTMLElement): string => {
      if (trigger.dataset.variantId) return trigger.dataset.variantId;
      if (trigger.dataset.productSlug) return trigger.dataset.productSlug;
      if (trigger.dataset.productId) return trigger.dataset.productId;
      const ancestor = trigger.closest<HTMLElement>("[data-variant-id], [data-product-slug], [data-product-id]");
      return ancestor?.dataset.variantId || ancestor?.dataset.productSlug || ancestor?.dataset.productId || "";
    };

    const onDocumentClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (target.closest("#site-profile-menu")) return;

      const profileTrigger = target.closest<HTMLElement>(
        "[data-store-account], #header-account-link, #aruvi-account-link, #lays-account-pill",
      );
      if (profileTrigger && signedInRef.current && !profileTrigger.hasAttribute("data-no-profile-menu")) {
        event.preventDefault();
        event.stopPropagation();
        const rect = profileTrigger.getBoundingClientRect();
        setProfileMenuPos((prev) =>
          prev
            ? null
            : {
                top: Math.round(rect.bottom + 8),
                right: Math.max(12, Math.round(window.innerWidth - rect.right)),
              },
        );
        return;
      }

      setProfileMenuPos(null);
      if (target.closest("[data-no-modal]") || target.closest("#site-auth-modal") || target.closest("#site-cart-drawer")) {
        return;
      }

      // Drop-in Logout
      const logoutEl = target.closest<HTMLElement>("[data-store-logout]");
      if (logoutEl) {
        event.preventDefault();
        void performLogout();
        return;
      }

      // Drop-in Add to Cart / Buy Now
      const addEl = target.closest<HTMLElement>("[data-store-add]");
      if (addEl) {
        event.preventDefault();
        void storeAddToCart(resolveTargetForTrigger(addEl), readQtyForTrigger(addEl), {
          openDrawer: addEl.dataset.noDrawer !== "1",
        });
        return;
      }

      const buyEl = target.closest<HTMLElement>("[data-store-buy]");
      if (buyEl) {
        event.preventDefault();
        void storeBuyNow(resolveTargetForTrigger(buyEl), readQtyForTrigger(buyEl));
        return;
      }

      // Drop-in Open Cart Drawer
      const cartOpenEl = target.closest<HTMLElement>("[data-store-cart-open]");
      if (cartOpenEl) {
        event.preventDefault();
        openCartDrawer();
        return;
      }

      // Drop-in Explicit Auth Trigger or Account Link (when guest)
      const acctEl = target.closest<HTMLElement>("[data-store-account]");
      if (acctEl && !signedInRef.current) {
        event.preventDefault();
        openModal({ tab: "login", next: acctEl.dataset.authNext ?? "" });
        return;
      }

      const authTrigger = target.closest<HTMLElement>("[data-open-auth], [data-site-auth]");
      if (authTrigger) {
        if (signedInRef.current && authTrigger.dataset.authIfGuest === "1") return;
        event.preventDefault();
        openModal({
          tab: authTrigger.dataset.authTab === "register" ? "register" : "login",
          next: authTrigger.dataset.authNext ?? "",
          banner: authTrigger.dataset.authBanner ?? "",
        });
        return;
      }

      const checkoutAttr = target.closest<HTMLElement>("[data-store-checkout], [data-checkout-trigger]");
      if (checkoutAttr && !signedInRef.current) {
        event.preventDefault();
        event.stopPropagation();
        openModal({
          tab: "login",
          next: "/checkout",
          banner: "Sign in or verify your email/mobile via OTP to continue to Checkout.",
        });
        return;
      }

      const anchor = target.closest<HTMLAnchorElement>("a[href]");
      if (!anchor) return;
      if (anchor.target === "_blank" || anchor.hasAttribute("download")) return;

      let parsed: URL;
      try {
        parsed = new URL(anchor.getAttribute("href") ?? "", window.location.origin);
      } catch {
        return;
      }
      if (parsed.origin !== window.location.origin) return;

      const currentPath = window.location.pathname.replace(/\/+$/, "") || "/";
      const targetPath = parsed.pathname.replace(/\/+$/, "") || "/";
      const onStandaloneAuthPage =
        currentPath === "/account/login" ||
        currentPath === "/account/register" ||
        currentPath === "/account/forgot-password" ||
        currentPath === "/account/reset-password";

      if (!onStandaloneAuthPage && (targetPath === "/account/login" || targetPath === "/account/register")) {
        if (signedInRef.current) return;
        event.preventDefault();
        event.stopPropagation();
        const nextParam = safeNextPath(parsed.searchParams.get("next"));
        openModal({
          tab: targetPath === "/account/register" && !isOtpMode ? "register" : "login",
          next: nextParam,
          banner:
            nextParam === "/checkout"
              ? "Sign in or verify OTP in one step to continue to Checkout."
              : "",
        });
        return;
      }

      if (targetPath === "/checkout" && !signedInRef.current && !onStandaloneAuthPage) {
        event.preventDefault();
        event.stopPropagation();
        openModal({
          tab: "login",
          next: "/checkout",
          banner: "Sign in or verify OTP in one step to continue to Checkout.",
        });
      }
    };

    window.addEventListener("site-auth:open", onCustomOpen);
    window.addEventListener("site-auth:changed", onAuthChanged);
    document.addEventListener("click", onDocumentClick, true);
    return () => {
      window.removeEventListener("site-auth:open", onCustomOpen);
      window.removeEventListener("site-auth:changed", onAuthChanged);
      document.removeEventListener("click", onDocumentClick, true);
    };
  }, [isOtpMode, openCartDrawer, openModal, performLogout, storeAddToCart, storeBuyNow]);

  const submitPayload = useCallback(
    async (payload: Record<string, unknown>, nextWhoForOtp?: string) => {
      setBusy(true);
      setErrorMsg("");
      setInfoMsg("");
      try {
        const res = await fetch("/api/site/auth", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const body = await res.json().catch(() => null);
        setBusy(false);

        if (!res.ok || !body?.ok) {
          let msg = body?.error?.message || "Verification failed. Please check your details.";
          const details = body?.error?.details;
          if (details && typeof details === "object") {
            const first = Object.values(details)[0];
            if (typeof first === "string" && first.trim()) msg = first;
          }
          setErrorMsg(String(msg));
          return;
        }

        const data = body.data ?? {};
        const nextMethod = data.method ?? method;
        const nextLocalOtp = typeof data.isLocalOtp === "boolean" ? data.isLocalOtp : isLocalOtp;

        if (data.signedIn) {
          const nextCustomer: SiteCustomerSummary | null = data.customer ?? null;
          setLiveAuth((prev) => ({
            ...(prev ?? {}),
            method: nextMethod,
            isLocalOtp: nextLocalOtp,
            signedIn: true,
            customer: nextCustomer,
          }));
          if (data.cart) setCart(data.cart);
          window.__SITE_AUTH__ = {
            signedIn: true,
            customer: nextCustomer,
            method: nextMethod,
            isLocalOtp: nextLocalOtp,
          };
          window.dispatchEvent(
            new CustomEvent("site-auth:changed", {
              detail: { signedIn: true, customer: nextCustomer, cart: data.cart ?? null },
            }),
          );

          const callback = onSuccessRef.current;
          const nextUrl = redirectTo;
          closeModal();
          if (callback) {
            callback({ signedIn: true, customer: nextCustomer, cart: data.cart ?? null });
          } else if (nextUrl) {
            window.location.assign(nextUrl);
          } else {
            showToast(`Signed in${nextCustomer?.name ? ` as ${nextCustomer.name.split(/\s+/)[0]}` : ""}!`);
            router.refresh();
          }
          return;
        }

        if (data.step === "code") {
          setLiveAuth((prev) => ({
            ...(prev ?? {}),
            method: nextMethod,
            isLocalOtp: nextLocalOtp,
          }));
          setStep("code");
          setPendingWho(String(data.who || nextWhoForOtp || pendingWho || who));
          setCode("");
          setInfoMsg(String(data.message || "Enter the 6-digit OTP to continue."));
        }
      } catch {
        setBusy(false);
        setErrorMsg("Network error. Please check your connection and try again.");
      }
    },
    [closeModal, isLocalOtp, method, pendingWho, redirectTo, router, showToast, who],
  );

  const handleLoginSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanWho = who.trim();
    if (!cleanWho) {
      setErrorMsg(method === "mobile_otp" ? "Please enter your mobile number." : "Please enter your email address.");
      return;
    }
    setPendingWho(cleanWho);
    void submitPayload({ action: "login", who: cleanWho, password }, cleanWho);
  };

  const submitOtpCode = useCallback(
    (candidate: string) => {
      const cleanCode = candidate.replace(/\D/g, "").trim();
      if (!/^\d{6}$/.test(cleanCode)) {
        setErrorMsg("Please enter all 6 digits of your OTP.");
        return;
      }
      void submitPayload({ action: "login", who: pendingWho, code: cleanCode });
    },
    [pendingWho, submitPayload],
  );

  const handleOtpSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    submitOtpCode(code);
  };

  const handleRegisterSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanName = regName.trim();
    const cleanEmail = regEmail.trim();
    const cleanPhone = regPhone.trim();
    if (!cleanName) {
      setErrorMsg("Please enter your full name.");
      return;
    }
    const targetWho = method === "mobile_otp" ? cleanPhone : cleanEmail;
    setPendingWho(targetWho);
    void submitPayload(
      {
        action: "register",
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        password: regPassword,
        confirm: regConfirm,
        marketing: regMarketing,
        extra: extraValues,
      },
      targetWho,
    );
  };

  const renderExtraField = (field: RegisterField) => {
    const id = `site-reg-extra-${field.key}`;
    const value = extraValues[field.key];
    if (field.type === "textarea") {
      return (
        <div key={field.key}>
          <label className="form-label" htmlFor={id}>
            {field.label} {field.required ? "*" : ""}
          </label>
          <textarea
            id={id}
            className="form-control"
            rows={2}
            placeholder={field.placeholder}
            value={typeof value === "string" ? value : ""}
            onChange={(e) => setExtraValues((prev) => ({ ...prev, [field.key]: e.target.value }))}
          />
        </div>
      );
    }
    if (field.type === "select") {
      return (
        <div key={field.key}>
          <label className="form-label" htmlFor={id}>
            {field.label} {field.required ? "*" : ""}
          </label>
          <select
            id={id}
            className="form-select"
            value={typeof value === "string" ? value : ""}
            onChange={(e) => setExtraValues((prev) => ({ ...prev, [field.key]: e.target.value }))}
          >
            <option value="">Choose an option</option>
            {field.options.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>
      );
    }
    if (field.type === "agree") {
      return (
        <label key={field.key} className="form-check small">
          <input
            type="checkbox"
            id={id}
            className="form-check-input"
            checked={Boolean(value)}
            onChange={(e) => setExtraValues((prev) => ({ ...prev, [field.key]: e.target.checked }))}
          />
          <span className="form-check-label">
            {field.label} {field.required ? "*" : ""}
          </span>
        </label>
      );
    }
    if (field.type === "radio" || field.type === "checkbox") {
      const multi = field.type === "checkbox";
      const pickedList = Array.isArray(value) ? (value as string[]) : [];
      return (
        <div key={field.key}>
          <div className="form-label">
            {field.label} {field.required ? "*" : ""}
          </div>
          <div className="d-grid gap-1">
            {field.options.map((opt) => {
              const checked = multi ? pickedList.includes(opt) : value === opt;
              return (
                <label key={opt} className="form-check small mb-0">
                  <input
                    type={multi ? "checkbox" : "radio"}
                    name={`site-extra-${field.key}`}
                    className="form-check-input"
                    checked={checked}
                    onChange={(e) => {
                      if (!multi) {
                        setExtraValues((prev) => ({ ...prev, [field.key]: opt }));
                      } else {
                        setExtraValues((prev) => {
                          const cur = Array.isArray(prev[field.key]) ? (prev[field.key] as string[]) : [];
                          return {
                            ...prev,
                            [field.key]: e.target.checked ? [...cur, opt] : cur.filter((v) => v !== opt),
                          };
                        });
                      }
                    }}
                  />
                  <span className="form-check-label">{opt}</span>
                </label>
              );
            })}
          </div>
        </div>
      );
    }
    return (
      <div key={field.key}>
        <label className="form-label" htmlFor={id}>
          {field.label} {field.required ? "*" : ""}
        </label>
        <input
          id={id}
          type={inputTypeForExtra(field.type)}
          className="form-control"
          placeholder={field.placeholder}
          value={typeof value === "string" || typeof value === "number" ? String(value) : ""}
          onChange={(e) => setExtraValues((prev) => ({ ...prev, [field.key]: e.target.value }))}
        />
      </div>
    );
  };

  const currencySymbol = cart?.currency?.symbol ?? "";
  const paymentBadges: string[] = [];
  if (payments?.cod) paymentBadges.push("Cash on Delivery");
  if (Array.isArray(payments?.online)) {
    payments.online.forEach((id) => paymentBadges.push(gatewayLabel(id)));
  }

  return (
    <>
      {authOpen ? (
        <div
          className="site-auth-backdrop"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeModal();
          }}
        >
          <div
            id="site-auth-modal"
            className="site-auth-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="site-auth-title"
          >
            <div className="site-auth-header">
              <div>
                <span className="site-auth-eyebrow">{siteName}</span>
                <h2 id="site-auth-title" className="site-auth-title">
                  {step === "code"
                    ? "Verify 6-Digit OTP"
                    : isOtpMode
                      ? redirectTo === "/checkout"
                        ? "Continue to Checkout"
                        : "Sign In / Register"
                      : tab === "login"
                        ? "Sign In to Your Account"
                        : "Create Account"}
                </h2>
              </div>
              <button type="button" className="site-auth-close" aria-label="Close window" onClick={closeModal}>
                ×
              </button>
            </div>

            {step !== "code" && !isOtpMode ? (
              <div className="site-auth-tabs" role="tablist" aria-label="Account mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === "login"}
                  className={`site-auth-tab ${tab === "login" ? "is-active" : ""}`}
                  onClick={() => {
                    setTab("login");
                    setStep("form");
                    setErrorMsg("");
                    setInfoMsg("");
                  }}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === "register"}
                  className={`site-auth-tab ${tab === "register" ? "is-active" : ""}`}
                  onClick={() => {
                    setTab("register");
                    setStep("form");
                    setErrorMsg("");
                    setInfoMsg("");
                  }}
                >
                  Create Account
                </button>
              </div>
            ) : null}

            <div className="site-auth-body">
              {bannerMsg ? <div className="site-auth-alert is-info">{bannerMsg}</div> : null}
              {infoMsg ? <div className="site-auth-alert is-success">{infoMsg}</div> : null}
              {errorMsg ? (
                <div className="site-auth-alert is-error" role="alert">
                  {errorMsg}
                </div>
              ) : null}

              {step === "code" ? (
                <form onSubmit={handleOtpSubmit} noValidate className="u-stack">
                  <p className="small text-body-secondary mb-0">
                    Enter the 6-digit verification code sent to <strong>{pendingWho}</strong>.
                  </p>
                  {isLocalOtp ? (
                    <div className="site-auth-otp-hint">
                      Local Environment OTP: <strong>123456</strong>
                    </div>
                  ) : null}
                  <div>
                    <label className="form-label d-block">6-Digit OTP *</label>
                    <SiteOtpBoxes
                      value={code}
                      onChange={setCode}
                      onComplete={submitOtpCode}
                      disabled={busy}
                    />
                  </div>
                  <button type="submit" className="btn btn-primary btn-lg w-100" disabled={busy || code.length < 6}>
                    {busy
                      ? "Verifying..."
                      : redirectTo === "/checkout"
                        ? "Verify & Continue to Checkout"
                        : "Verify & Continue"}
                  </button>
                  <div className="d-flex justify-content-between align-items-center small pt-1">
                    <button
                      type="button"
                      className="btn btn-link p-0 small"
                      disabled={busy}
                      onClick={() => void submitPayload({ action: "login", who: pendingWho })}
                    >
                      Resend OTP
                    </button>
                    <button
                      type="button"
                      className="btn btn-link p-0 small"
                      disabled={busy}
                      onClick={() => {
                        setStep("form");
                        setCode("");
                        setErrorMsg("");
                        setInfoMsg("");
                      }}
                    >
                      Use a different {method === "mobile_otp" ? "number" : "email"}
                    </button>
                  </div>
                </form>
              ) : isOtpMode || tab === "login" ? (
                <form onSubmit={handleLoginSubmit} noValidate className="u-stack">
                  <div>
                    <label className="form-label" htmlFor="site-auth-who">
                      {method === "mobile_otp" ? "Mobile Number *" : "Email Address *"}
                    </label>
                    <input
                      ref={whoInputRef}
                      id="site-auth-who"
                      type={method === "mobile_otp" ? "tel" : "email"}
                      autoComplete={method === "mobile_otp" ? "tel" : "email"}
                      className="form-control"
                      placeholder={method === "mobile_otp" ? "+91 98765 43210" : "you@example.com"}
                      value={who}
                      onChange={(e) => setWho(e.target.value)}
                      required
                    />
                  </div>
                  {method === "email_password" ? (
                    <div>
                      <div className="d-flex justify-content-between align-items-center mb-1">
                        <label className="form-label mb-0" htmlFor="site-auth-pass">
                          Password *
                        </label>
                        <Link href="/account/forgot-password" className="small" onClick={closeModal}>
                          Forgot password?
                        </Link>
                      </div>
                      <input
                        id="site-auth-pass"
                        type="password"
                        autoComplete="current-password"
                        className="form-control"
                        placeholder="Enter your password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                      />
                    </div>
                  ) : (
                    <p className="small text-body-secondary mb-0">
                      First time here? Entering your {method === "mobile_otp" ? "mobile number" : "email"} automatically creates your account once you verify OTP
                      {isLocalOtp ? (
                        <>
                          {" "}
                          (Local OTP: <strong>123456</strong>).
                        </>
                      ) : (
                        "."
                      )}
                    </p>
                  )}
                  <button type="submit" className="btn btn-primary btn-lg w-100" disabled={busy}>
                    {busy
                      ? "Please wait..."
                      : method === "email_password"
                        ? redirectTo === "/checkout"
                          ? "Sign In & Continue to Checkout"
                          : "Sign In"
                        : "Send 6-Digit OTP"}
                  </button>
                  {!isOtpMode ? (
                    <div className="text-center small text-body-secondary">
                      New customer?{" "}
                      <button
                        type="button"
                        className="btn btn-link p-0 small align-baseline"
                        onClick={() => {
                          setTab("register");
                          setErrorMsg("");
                          setInfoMsg("");
                        }}
                      >
                        Create an account
                      </button>
                    </div>
                  ) : null}
                </form>
              ) : (
                <form onSubmit={handleRegisterSubmit} noValidate className="u-stack">
                  <div>
                    <label className="form-label" htmlFor="site-reg-name">
                      Full Name *
                    </label>
                    <input
                      ref={regNameInputRef}
                      id="site-reg-name"
                      type="text"
                      autoComplete="name"
                      className="form-control"
                      placeholder="Enter your full name"
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label className="form-label" htmlFor="site-reg-email">
                      Email Address *
                    </label>
                    <input
                      id="site-reg-email"
                      type="email"
                      autoComplete="email"
                      className="form-control"
                      placeholder="you@example.com"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label className="form-label" htmlFor="site-reg-phone">
                      Mobile Number <span className="text-body-secondary fw-normal">(optional)</span>
                    </label>
                    <input
                      id="site-reg-phone"
                      type="tel"
                      autoComplete="tel"
                      className="form-control"
                      placeholder="+91 98765 43210"
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                    />
                  </div>
                  <div className="row g-2">
                    <div className="col-sm-6">
                      <label className="form-label" htmlFor="site-reg-pass">
                        Password *
                      </label>
                      <input
                        id="site-reg-pass"
                        type="password"
                        autoComplete="new-password"
                        className="form-control"
                        placeholder="Min 8 chars"
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        required
                      />
                    </div>
                    <div className="col-sm-6">
                      <label className="form-label" htmlFor="site-reg-confirm">
                        Confirm *
                      </label>
                      <input
                        id="site-reg-confirm"
                        type="password"
                        autoComplete="new-password"
                        className="form-control"
                        placeholder="Confirm password"
                        value={regConfirm}
                        onChange={(e) => setRegConfirm(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                  {registerFields.map(renderExtraField)}
                  <label className="form-check small">
                    <input
                      type="checkbox"
                      className="form-check-input"
                      checked={regMarketing}
                      onChange={(e) => setRegMarketing(e.target.checked)}
                    />
                    <span className="form-check-label">Send me offers and order updates</span>
                  </label>
                  <button type="submit" className="btn btn-primary btn-lg w-100" disabled={busy}>
                    {busy
                      ? "Creating Account..."
                      : redirectTo === "/checkout"
                        ? "Create Account & Continue to Checkout"
                        : "Create Account"}
                  </button>
                  <div className="text-center small text-body-secondary">
                    Already have an account?{" "}
                    <button
                      type="button"
                      className="btn btn-link p-0 small align-baseline"
                      onClick={() => {
                        setTab("login");
                        setErrorMsg("");
                        setInfoMsg("");
                      }}
                    >
                      Sign in instead
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {drawerOpen ? (
        <div
          className="site-cart-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeDrawer();
          }}
        >
          <aside id="site-cart-drawer" className="site-cart-drawer" aria-label="Shopping Cart">
            <div className="site-cart-drawer-head">
              <div>
                <h2 className="h5 mb-0">Your Cart ({cart?.count ?? 0})</h2>
                {signedIn && customer ? (
                  <div className="small text-body-secondary">Signed in as {customer.name}</div>
                ) : null}
              </div>
              <button type="button" className="site-auth-close" aria-label="Close cart" onClick={closeDrawer}>
                ×
              </button>
            </div>

            <div className="site-cart-drawer-body">
              {!cart || cart.lines.length === 0 ? (
                <div className="text-center py-5">
                  <i className="bi bi-bag fs-1 text-body-secondary" aria-hidden="true" />
                  <p className="mt-2 mb-3 text-body-secondary">Your cart is empty.</p>
                  <Link href="/shop" className="btn btn-primary" onClick={closeDrawer}>
                    Browse Shop
                  </Link>
                </div>
              ) : (
                <div className="d-grid gap-3">
                  {cart.lines.map((line) => (
                    <div key={line.variant} className="site-cart-item">
                      {line.image ? (
                        // eslint-disable-next-line @next/next/no-img-element -- media library image
                        <img src={line.image} alt={line.name} className="site-cart-thumb" />
                      ) : (
                        <div className="site-cart-thumb d-flex align-items-center justify-content-center bg-light">
                          <i className="bi bi-bag text-body-secondary" />
                        </div>
                      )}
                      <div className="flex-grow-1 min-w-0">
                        <Link
                          href={`/product/${line.slug}`}
                          className="fw-semibold text-decoration-none d-block text-truncate"
                          onClick={closeDrawer}
                        >
                          {line.name}
                        </Link>
                        {line.variantName ? <div className="small text-body-secondary">{line.variantName}</div> : null}
                        <div className="small mt-1">
                          {formatMoney(currencySymbol, line.unitPrice)}
                        </div>
                        <div className="d-flex align-items-center justify-content-between gap-2 mt-2">
                          <div className="input-group input-group-sm" style={{ width: 106 }}>
                            <button
                              type="button"
                              className="btn btn-outline-secondary"
                              disabled={cartBusy}
                              aria-label="Decrease quantity"
                              onClick={() => void mutateServerCart("set", line.variant, line.quantity - 1)}
                            >
                              −
                            </button>
                            <span className="form-control text-center">{line.quantity}</span>
                            <button
                              type="button"
                              className="btn btn-outline-secondary"
                              disabled={cartBusy || (line.stock !== null && line.quantity >= line.stock)}
                              aria-label="Increase quantity"
                              onClick={() => void mutateServerCart("set", line.variant, line.quantity + 1)}
                            >
                              +
                            </button>
                          </div>
                          <strong>{formatMoney(currencySymbol, line.total)}</strong>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {cart && cart.lines.length > 0 ? (
              <div className="site-cart-drawer-foot">
                <div className="d-flex justify-content-between align-items-center mb-2">
                  <span className="text-body-secondary">Subtotal</span>
                  <strong className="fs-5">{formatMoney(currencySymbol, cart.subtotal)}</strong>
                </div>
                {paymentBadges.length > 0 ? (
                  <div className="small text-success fw-semibold mb-2">
                    Available: {paymentBadges.join(" • ")}
                  </div>
                ) : null}
                <div className="d-grid gap-2">
                  <button
                    type="button"
                    className="btn btn-primary btn-lg"
                    onClick={() => {
                      closeDrawer();
                      if (signedIn) {
                        window.location.assign("/checkout");
                      } else {
                        openModal({
                          tab: "login",
                          next: "/checkout",
                          banner: "Sign in or verify OTP in one step to continue to Checkout.",
                        });
                      }
                    }}
                  >
                    {signedIn ? "Proceed to Checkout" : "Verify & Proceed to Checkout"}
                  </button>
                  <Link href="/cart" className="btn btn-outline-secondary" onClick={closeDrawer}>
                    View Cart &amp; Coupons
                  </Link>
                </div>
              </div>
            ) : null}
          </aside>
        </div>
      ) : null}

      {profileMenuPos && signedIn ? (
        <div
          id="site-profile-menu"
          className="site-profile-menu"
          style={{ top: profileMenuPos.top, right: profileMenuPos.right }}
          role="menu"
          aria-label="Customer profile menu"
        >
          <div className="site-profile-head">
            <div className="fw-bold text-truncate">{customer?.name || "Customer"}</div>
            {customer?.email || customer?.phone ? (
              <div className="small text-body-secondary text-truncate">
                {customer.email || customer.phone}
              </div>
            ) : null}
          </div>
          <div className="site-profile-list">
            <Link
              href="/account/profile"
              className="site-profile-item"
              role="menuitem"
              onClick={() => setProfileMenuPos(null)}
            >
              <i className="bi bi-person" aria-hidden="true" />
              <span>Profile</span>
            </Link>
            <Link
              href="/account"
              className="site-profile-item"
              role="menuitem"
              onClick={() => setProfileMenuPos(null)}
            >
              <i className="bi bi-speedometer2" aria-hidden="true" />
              <span>Dashboard</span>
            </Link>
            <Link
              href="/account/orders"
              className="site-profile-item"
              role="menuitem"
              onClick={() => setProfileMenuPos(null)}
            >
              <i className="bi bi-bag-check" aria-hidden="true" />
              <span>My Orders</span>
            </Link>
            <div className="site-profile-divider" role="separator" />
            <button
              type="button"
              className="site-profile-item is-danger"
              role="menuitem"
              onClick={() => void performLogout()}
            >
              <i className="bi bi-box-arrow-right" aria-hidden="true" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      ) : null}

      {toastMsg ? (
        <div className="site-live-toast" role="status" aria-live="polite">
          {toastMsg}
        </div>
      ) : null}
    </>
  );
}
