import type { PermissionKey } from "@/lib/permissions";

export interface NavLink {
  href: string;
  label: string;
  /** Module whose "view" permission shows this link. No module means everyone sees it. */
  module?: PermissionKey;
  /** Only shown when the website is an online store. */
  storeOnly?: boolean;
  /** Shows a blinking "live" dot. */
  live?: boolean;
}

export interface NavItem extends Partial<NavLink> {
  label: string;
  /** CoreUI icon name, e.g. "cil-speedometer". */
  icon: string;
  /** A group that opens to show these links. A group has no href of its own. */
  children?: NavLink[];
}

/** A sidebar entry of a Module Builder module, placed in the section named by its category. */
export interface ModuleNavItem {
  section: string;
  item: NavItem & { bootstrapIcon?: string };
}

export interface NavSection {
  /** Section heading. Empty for the first, untitled section. */
  title: string;
  items: NavItem[];
}

/** The whole admin menu. Later phases add their links here. */
export const NAV: NavSection[] = [
  {
    title: "",
    items: [
      {
        label: "Dashboards",
        icon: "cil-speedometer",
        children: [
          { href: "/admin", label: "Dashboard", module: "Dashboard" },
          { href: "/admin/live-traffic", label: "Live Traffic", module: "Analytics", live: true },
          { href: "/admin/traffic-analytics", label: "Traffic Analytics", module: "Analytics" },
          { href: "/admin/ai-dashboard", label: "AI Dashboard", module: "Dashboard" },
        ],
      },
    ],
  },
  {
    title: "Store",
    items: [
      {
        label: "Product",
        icon: "cil-basket",
        children: [
          { href: "/admin/products", label: "All Products", module: "Product", storeOnly: true },
          { href: "/admin/products/create", label: "Add Product", module: "Product", storeOnly: true },
          { href: "/admin/products/trash", label: "Trash Products", module: "Product", storeOnly: true },
        ],
      },
      {
        label: "Order",
        icon: "cil-cart",
        children: [
          { href: "/admin/orders", label: "All Orders", module: "Order", storeOnly: true },
          { href: "/admin/orders/create", label: "Create Order", module: "Order", storeOnly: true },
          { href: "/admin/orders/trash", label: "Trash Orders", module: "Order", storeOnly: true },
        ],
      },
      { href: "/admin/customers", label: "Customers", icon: "cil-people", module: "Customer", storeOnly: true },
      { href: "/admin/coupons", label: "Coupons", icon: "cil-tags", module: "Coupon", storeOnly: true },
      { href: "/admin/wallet", label: "Customer Wallets", icon: "cil-wallet", module: "Wallet", storeOnly: true },
      { href: "/admin/reports", label: "Reports", icon: "cil-chart-line", module: "Report", storeOnly: true },
      {
        label: "Warehouse",
        icon: "cil-building",
        children: [
          { href: "/admin/warehouses", label: "All Warehouses", module: "Warehouse", storeOnly: true },
          { href: "/admin/inventory", label: "Inventory Overview", module: "Warehouse", storeOnly: true },
          { href: "/admin/transfers", label: "Stock Transfers", module: "Warehouse", storeOnly: true },
          { href: "/admin/warehouses/create", label: "Add Warehouse", module: "Warehouse", storeOnly: true },
        ],
      },
    ],
  },
  {
    title: "CMS",
    items: [
      { href: "/admin/pages", label: "Pages", icon: "cil-description", module: "Page" },
      { href: "/admin/shared-sections", label: "Shared Sections", icon: "cil-link", module: "Page" },
      { href: "/admin/blogs", label: "Blogs", icon: "cil-notes", module: "Blog" },
      { href: "/admin/navigation", label: "Navigation", icon: "cil-list", module: "Navigation" },
      { href: "/admin/faq", label: "FAQ", icon: "cil-chat-bubble", module: "Faq" },
      { href: "/admin/sliders", label: "Slider", icon: "cil-image", module: "Slider" },
      { href: "/admin/inquiry", label: "Inquiry", icon: "cil-envelope-open", module: "Inquiry" },
      {
        href: "/admin/support-tickets",
        label: "Support Ticket",
        icon: "cil-life-ring",
        module: "SupportTicket",
      },
    ],
  },
  {
    title: "Mobile App",
    items: [
      {
        label: "Mobile App",
        icon: "cil-mobile",
        children: [
          { href: "/admin/mobile-app", label: "All Screens", module: "MobileApp" },
          { href: "/admin/mobile-app/create", label: "Create Screen", module: "MobileApp" },
          { href: "/admin/mobile-app/trash", label: "Trash Screens", module: "MobileApp" },
          { href: "/admin/mobile-app/themes", label: "App Themes", module: "MobileApp" },
          { href: "/admin/mobile-app/settings", label: "App Settings", module: "MobileApp" },
          { href: "/admin/mobile-app/builds", label: "Release Builds", module: "MobileApp" },
        ],
      },
    ],
  },
  {
    title: "Users",
    items: [
      { href: "/admin/team", label: "Team", icon: "cil-people", module: "Team" },
      { href: "/admin/roles", label: "Roles", icon: "cil-shield-alt", module: "Role" },
    ],
  },
  {
    title: "Builders",
    items: [
      {
        label: "Form Builder",
        icon: "cil-layers",
        children: [
          { href: "/admin/forms", label: "All Forms", module: "Form" },
          { href: "/admin/forms/create", label: "Add Form", module: "Form" },
          { href: "/admin/forms/trash", label: "Trash Forms", module: "Form" },
        ],
      },
      {
        label: "Module Builder",
        icon: "cil-paper-plane",
        children: [
          { href: "/admin/modules", label: "All Modules", module: "ModuleBuilder" },
          { href: "/admin/modules/create", label: "Add Modules", module: "ModuleBuilder" },
          { href: "/admin/modules/trash", label: "Trash Modules", module: "ModuleBuilder" },
        ],
      },
      {
        label: "Custom Field",
        icon: "cil-layers",
        children: [
          { href: "/admin/custom-fields", label: "All Custom Fields", module: "CustomField" },
          { href: "/admin/custom-fields/create", label: "Add Custom Field", module: "CustomField" },
          { href: "/admin/custom-fields/trash", label: "Trash Custom Fields", module: "CustomField" },
        ],
      },
    ],
  },
  {
    title: "Configuration",
    items: [
      {
        label: "Master",
        icon: "cil-library",
        children: [
          { href: "/admin/master/category", label: "Category", module: "Category" },
          { href: "/admin/master/tags", label: "Tags", module: "Tag" },
          { href: "/admin/master/status", label: "Status", module: "Status" },
          { href: "/admin/master/currency", label: "Currency", module: "Currency" },
          { href: "/admin/master/region", label: "Region", module: "Region" },
          { href: "/admin/master/language", label: "Language", module: "Language" },
          { href: "/admin/master/unit", label: "Unit", module: "Unit", storeOnly: true },
          { href: "/admin/master/brands", label: "Brands", module: "Brand" },
        ],
      },
      {
        label: "Marketing",
        icon: "cil-user-follow",
        children: [
          { href: "/admin/marketing", label: "All Marketing", module: "Marketing" },
          { href: "/admin/marketing/create", label: "Add Marketing", module: "Marketing" },
          { href: "/admin/marketing/trash", label: "Trash Marketing", module: "Marketing" },
        ],
      },
      {
        href: "/admin/file-manager",
        label: "File Manager",
        icon: "cil-folder-open",
        module: "File",
      },
      { href: "/admin/settings", label: "Settings", icon: "cil-settings", module: "Setting" },
      { href: "/admin/domains", label: "Custom Domains", icon: "cil-globe-alt", module: "Setting" },
      { href: "/admin/plans", label: "Plans & Billing", icon: "cil-star", module: "Setting" },
      {
        href: "/admin/activity",
        label: "Activity Log",
        icon: "cil-history",
        module: "ActivityLog",
      },
      { href: "/admin/jobs", label: "Background Jobs", icon: "cil-loop-circular", module: "Setting" },
    ],
  },
  {
    title: "System",
    items: [
      { href: "/admin/system/status", label: "System Status", icon: "cil-speedometer", module: "System" },
      { href: "/admin/system/logs", label: "System Logs", icon: "cil-description", module: "System" },
      { href: "/admin/system/blocked-ips", label: "Blocked IPs", icon: "cil-shield-alt", module: "System" },
      { href: "/admin/system/cache", label: "Cache & Redis", icon: "cil-storage", module: "System" },
      { href: "/admin/code-editor", label: "Theme Code Editor", icon: "cil-code", module: "ThemeEditor" },
    ],
  },
];

export interface SettingsLink extends NavLink {
  /** CoreUI icon name. */
  icon: string;
  /** Extra words the panel's search box matches. */
  keywords: string[];
}

/** The "Website Settings" panel opened by the gear icon in the header. Later phases add links here. */
export const SETTINGS_MENU: Array<{ title: string; items: SettingsLink[] }> = [
  {
    title: "Website Settings",
    // Same order as the reference panel; Theme Setting is this project's own addition.
    items: [
      {
        href: "/admin/setting/footer",
        label: "Footer Setting",
        icon: "cil-settings",
        module: "Setting",
        keywords: ["footer", "copyright", "bottom", "widgets"],
      },
      {
        href: "/admin/setting/website",
        label: "Website Setting",
        icon: "cil-cart",
        module: "Setting",
        keywords: [
          "website",
          "store",
          "analytics",
          "google",
          "search console",
          "pixel",
          "facebook",
          "robots",
          "whatsapp",
          "logo",
          "tax",
          "shipping",
        ],
      },
      {
        href: "/admin/theme",
        label: "Theme Setting",
        icon: "cil-window",
        module: "Setting",
        keywords: ["theme", "header", "logo", "phone", "layout"],
      },
      {
        href: "/admin/setting/credentials",
        label: "Credentials Setting",
        icon: "cil-lock-locked",
        module: "Setting",
        keywords: [
          "smtp",
          "email",
          "mail",
          "twilio",
          "sms",
          "msg91",
          "whatsapp",
          "shiprocket",
          "recaptcha",
          "captcha",
          "api key",
          "ai",
          "openai",
          "claude",
          "gemini",
        ],
      },
      {
        href: "/admin/setting/custom-css",
        label: "Custom Css",
        icon: "cil-code",
        module: "Setting",
        keywords: ["css", "style", "code", "design"],
      },
      {
        href: "/admin/setting/notifications",
        label: "Notification Settings",
        icon: "cil-bell",
        module: "Setting",
        keywords: ["notification", "alert", "email", "sms", "whatsapp", "telegram", "channel", "event"],
      },
      {
        href: "/admin/setting/performance",
        label: "Performance",
        icon: "cil-speedometer",
        module: "Setting",
        keywords: ["performance", "speed", "image", "avif", "webp", "srcset", "minify", "css", "js", "cache", "optimise", "optimize"],
      },
      {
        href: "/admin/setting/social-links",
        label: "Social Links",
        icon: "cil-share",
        module: "Setting",
        keywords: ["social", "facebook", "instagram", "twitter", "youtube", "linkedin"],
      },
      {
        href: "/admin/mail-templates",
        label: "Mail Templates",
        icon: "cil-envelope-closed",
        module: "MailTemplate",
        keywords: ["mail", "email", "template", "newsletter", "password reset", "invitation"],
      },
      {
        href: "/admin/setting/popup",
        label: "Popup",
        icon: "cil-window-restore",
        module: "Setting",
        keywords: ["popup", "modal", "offer", "announcement", "banner"],
      },
      {
        href: "/admin/setting/payment",
        label: "Payment",
        icon: "cil-credit-card",
        module: "Setting",
        storeOnly: true,
        keywords: ["payment", "gateway", "stripe", "razorpay", "paypal"],
      },
      {
        href: "/admin/setting/register-form",
        label: "Customer Register Form",
        icon: "cil-user-plus",
        module: "Setting",
        storeOnly: true,
        keywords: ["register", "sign up", "signup", "customer", "form", "fields", "profile"],
      },
      {
        href: "/admin/domains",
        label: "Custom Domains",
        icon: "cil-globe-alt",
        module: "Setting",
        keywords: ["domain", "custom domain", "dns", "godaddy", "hostinger", "ssl", "cname", "vercel"],
      },
      {
        href: "/admin/setting/redirect-urls",
        label: "URL Redirects",
        icon: "cil-loop-circular",
        module: "Setting",
        keywords: ["redirect", "301", "302", "old url", "moved", "seo"],
      },
      {
        href: "/admin/setting/not-found",
        label: "404 Monitor",
        icon: "cil-warning",
        module: "Setting",
        keywords: ["404", "not found", "broken", "missing", "link", "redirect", "seo"],
      },
      {
        href: "/admin/setting/seo-health",
        label: "SEO & Speed Health",
        icon: "cil-speedometer",
        module: "Setting",
        keywords: ["seo", "speed", "health", "score", "cache", "sitemap", "robots", "performance"],
      },
      {
        href: "/admin/setting/telegram",
        label: "Telegram Notification Setting",
        icon: "cil-send",
        module: "Setting",
        keywords: ["telegram", "bot", "notification", "chat"],
      },
      {
        href: "/admin/shortcodes",
        label: "Shortcodes",
        icon: "cil-code",
        module: "Page",
        keywords: ["shortcode", "slider", "faq", "form", "embed", "content", "code"],
      },
      {
        href: "/admin/setting/api-keys",
        label: "API Keys",
        icon: "cil-lock-locked",
        module: "ApiKey",
        keywords: ["api", "key", "token", "access", "app", "mobile", "developer", "rest"],
      },
    ],
  },
  {
    title: "Tools",
    items: [
      {
        href: "/admin/tools/import",
        label: "Import",
        icon: "cil-arrow-thick-to-bottom",
        module: "DataTools",
        keywords: ["import", "wordpress", "shopify", "migrate", "xml", "move"],
      },
      {
        href: "/admin/tools/data",
        label: "Data Management",
        icon: "cil-cloud-download",
        module: "DataTools",
        keywords: ["backup", "export", "import", "zip", "restore", "data"],
      },
    ],
  },
  {
    title: "Logs",
    items: [
      {
        href: "/admin/logs/mail",
        label: "Mail Logs",
        icon: "cil-history",
        module: "MailLog",
        keywords: ["mail", "email", "log", "sent", "failed", "smtp"],
      },
      {
        href: "/admin/logs/login",
        label: "Login Logs",
        icon: "cil-history",
        module: "LoginLog",
        keywords: ["login", "sign in", "signin", "security", "ip", "failed", "2fa", "history", "log"],
      },
      {
        href: "/admin/logs/traffic",
        label: "Traffic Logs",
        icon: "cil-history",
        module: "RequestLog",
        keywords: ["traffic", "request", "ip", "visitor", "bot", "crawler", "access log", "hits", "log"],
      },
      {
        href: "/admin/activity",
        label: "Activity Logs",
        icon: "cil-history",
        module: "ActivityLog",
        keywords: ["activity", "history", "audit", "log"],
      },
      {
        href: "/admin/logs/import-export",
        label: "Import-Export Logs",
        icon: "cil-history",
        module: "DataTools",
        keywords: ["import", "export", "log", "backup", "csv"],
      },
    ],
  },
];

/** Every link in the menu, flattened. */
export function allNavLinks(): NavLink[] {
  return NAV.flatMap((section) =>
    section.items.flatMap((item) =>
      item.children ? item.children : item.href ? [item as NavLink] : [],
    ),
  );
}

/** Every link in the settings panel, flattened. */
export function allSettingsLinks(): SettingsLink[] {
  return SETTINGS_MENU.flatMap((group) => group.items);
}
