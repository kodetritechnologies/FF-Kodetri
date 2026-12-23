"use server";

import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { safeImage, safeLink } from "@/lib/builder/render-utils";
import { slugify } from "@/lib/format";
import { encryptSecret } from "@/lib/security/crypto";
import { plainText, richText } from "@/lib/security/sanitize";
import { getSeoSettings, saveSetting } from "@/lib/settings";
import { activeCredential, credentialKey, getStoredCredential } from "@/lib/credentials";
import { sendWhatsapp, whatsappNumber } from "@/lib/notifications/channels";
import { credentialDef } from "@/lib/credentials-def";
import { paymentGatewayDef } from "@/lib/payment-gateways";
import { getStoredGateways, saveGateway } from "@/lib/payments";
import { clearSiteCache, getSite } from "@/lib/site";
import { clearWebsiteCache } from "@/lib/site/site-cache";
import { connectDb } from "@/lib/db";
import {
  AUTH_PROVIDERS,
  LOGO_FIELDS,
  ORDER_NO_FORMATS,
  type TaxRule,
  type WebsiteSettings,
} from "@/lib/website-settings-def";
import { saveWebsiteCard } from "@/lib/website-settings";
import { Region } from "@/models/Region";
import {
  connectTelegramToken,
  detectTelegramChat,
  disconnectTelegram,
  isTelegramChatId,
  isTelegramToken,
  saveTelegramChat,
  sendTelegram,
} from "@/lib/telegram";
import { isProtectedPath, normalRedirectPath, type RedirectRule } from "@/lib/redirect-rules";
import { saveRedirectRules } from "@/lib/redirects";
import { MAX_FOOTER_SECTIONS, MAX_SOCIAL_LINKS, SITE_SETTING_KEYS } from "@/lib/site-settings";

type Result = { ok: boolean; message: string };

const MAX_REDIRECTS = 500;

const isRow = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

async function done(actor: { id: string; name: string }, summary: string): Promise<Result> {
  await logActivity({
    module: "Setting",
    action: "updated",
    actorId: actor.id,
    actorName: actor.name,
    summary,
  });
  // Footer, social links and custom CSS appear on every page of the website.
  revalidatePath("/", "layout");
  return { ok: true, message: "Saved successfully!" };
}

/** Footer Setting: up to five sections, each a title and rich text, in the order given. */
export async function saveFooterSectionsAction(input: unknown): Promise<Result> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { ok: false, message: "You do not have permission to change settings." };
  if (!Array.isArray(input)) return { ok: false, message: "Nothing to save." };
  if (input.length > MAX_FOOTER_SECTIONS)
    return { ok: false, message: `You can add up to ${MAX_FOOTER_SECTIONS} sections.` };

  const sections = [];
  for (const row of input) {
    if (!isRow(row)) return { ok: false, message: "Nothing to save." };
    const title = plainText(String(row.title ?? "")).slice(0, 100);
    const content = richText(String(row.content ?? "").slice(0, 20000));
    if (!title || !content.replace(/<[^>]*>/g, "").trim())
      return { ok: false, message: "Please fill all titles and content." };
    sections.push({ title, slug: slugify(title), content });
  }
  await saveSetting(SITE_SETTING_KEYS.footer, sections);
  return done(actor, `Footer sections updated (${sections.length})`);
}

/** Social Links: name, address and icon of each profile, in the order given. */
export async function saveSocialLinksAction(input: unknown): Promise<Result> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { ok: false, message: "You do not have permission to change settings." };
  if (!Array.isArray(input)) return { ok: false, message: "Nothing to save." };
  if (input.length > MAX_SOCIAL_LINKS)
    return { ok: false, message: `You can add up to ${MAX_SOCIAL_LINKS} links.` };

  const links = [];
  for (const row of input) {
    if (!isRow(row)) return { ok: false, message: "Nothing to save." };
    const name = plainText(String(row.name ?? "")).slice(0, 60);
    const link = safeLink(String(row.link ?? "").slice(0, 500));
    const icon = safeImage(row.icon);
    if (!name || !link || link === "#" || !icon)
      return { ok: false, message: "Please provide an icon, a link, and a name." };
    links.push({ name, link, icon });
  }
  await saveSetting(SITE_SETTING_KEYS.social, links);
  return done(actor, `Social links updated (${links.length})`);
}

/** Custom Css: extra CSS added to every page of the website. */
export async function saveCustomCssAction(css: unknown): Promise<Result> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { ok: false, message: "You do not have permission to change settings." };
  const text = String(css ?? "");
  if (text.length > 200_000)
    return { ok: false, message: "The CSS is too long (200,000 characters at most)." };
  await saveSetting(SITE_SETTING_KEYS.customCss, { css: text });
  return done(actor, "Custom CSS updated");
}

/** URL Redirects: old address → new address, permanent (301) or temporary (302). */
export async function saveRedirectsAction(
  input: unknown,
): Promise<Result & { errors?: Record<number, string> }> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { ok: false, message: "You do not have permission to change settings." };
  if (!Array.isArray(input)) return { ok: false, message: "Nothing to save." };
  if (input.length > MAX_REDIRECTS)
    return { ok: false, message: `You can add up to ${MAX_REDIRECTS} redirects.` };

  const rules: RedirectRule[] = [];
  const errors: Record<number, string> = {};
  const seen = new Map<string, number>();
  input.forEach((row, index) => {
    if (!isRow(row)) return;
    const current = String(row.current_url ?? "").trim();
    const target = String(row.redirect_url ?? "").trim();
    // A row left completely empty is simply skipped, like on the reference screen.
    if (!current && !target) return;
    const key = normalRedirectPath(current);
    if (!current || !target) errors[index] = "Fill in both addresses.";
    else if (!/^\/[^\s<>"]*$/.test(current))
      errors[index] = 'The current URL must be a path on this site, starting with "/".';
    else if (isProtectedPath(key))
      errors[index] = "Addresses of the admin panel and system files cannot be redirected.";
    else if (!/^(\/[^\s<>"]*|https?:\/\/[^\s<>"]+)$/i.test(target))
      errors[index] = 'The redirect URL must start with "/" or http(s)://.';
    else if (target.startsWith("/") && normalRedirectPath(target) === key)
      errors[index] = "A page cannot redirect to itself.";
    else if (seen.has(key))
      errors[index] = `This address already has a redirect (row ${seen.get(key)! + 1}).`;
    if (errors[index]) return;
    seen.set(key, index);
    rules.push({
      current_url: current.split(/[?#]/)[0],
      redirect_url: target,
      redirect_type: row.redirect_type === "302" ? "302" : "301",
    });
  });
  if (Object.keys(errors).length > 0)
    return { ok: false, message: "Please correct the highlighted rows.", errors };

  // A → B and B → A would send visitors round in circles.
  const byPath = new Map(rules.map((rule) => [normalRedirectPath(rule.current_url), rule]));
  for (const rule of rules) {
    let step = rule.redirect_url.startsWith("/")
      ? byPath.get(normalRedirectPath(rule.redirect_url))
      : undefined;
    for (let hops = 0; step && hops < 20; hops++) {
      if (step === rule)
        return {
          ok: false,
          message: `Redirects starting at ${rule.current_url} end up back where they started.`,
        };
      step = step.redirect_url.startsWith("/")
        ? byPath.get(normalRedirectPath(step.redirect_url))
        : undefined;
    }
  }

  await saveRedirectRules(rules);
  await logActivity({
    module: "Setting",
    action: "updated",
    actorId: actor.id,
    actorName: actor.name,
    summary: `URL redirects updated (${rules.length})`,
  });
  return { ok: true, message: "Redirect URLs saved!" };
}

/** Popup: a message shown on one page (or every page) a few seconds after it opens. */
export async function savePopupAction(input: unknown): Promise<Result> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { ok: false, message: "You do not have permission to change settings." };
  if (!isRow(input)) return { ok: false, message: "Nothing to save." };

  const page = String(input.page ?? "").trim();
  if (!page) return { ok: false, message: "Please select a page." };
  if (page !== "*" && !/^[a-z0-9][a-z0-9/-]*$/.test(page))
    return { ok: false, message: "Please select a page." };
  const content = richText(String(input.content ?? "").slice(0, 50000));
  const isActive = input.isActive === true;
  if (isActive && !content.replace(/<[^>]*>/g, "").trim() && !content.includes("<img"))
    return { ok: false, message: "Write the popup content before turning it on." };
  const whole = (value: unknown, fallback: number, min: number, max: number) => {
    const number = Number(value);
    return value === "" || value === null || value === undefined || !Number.isFinite(number)
      ? fallback
      : Math.min(max, Math.max(min, Math.round(number)));
  };

  await saveSetting(SITE_SETTING_KEYS.popup, {
    isActive,
    content,
    duration: whole(input.duration, 0, 0, 600),
    showEveryTime: input.showEveryTime === true,
    page,
    height: whole(input.height, 400, 100, 2000),
    width: whole(input.width, 600, 200, 2000),
    version: Date.now().toString(36),
  });
  return done(actor, `Popup ${isActive ? "turned on" : "saved (off)"}`).then(() => ({
    ok: true,
    message: "Popup settings saved successfully!",
  }));
}

/** Credentials Setting: one service's switch and values. An empty secret keeps the saved one. */
export async function saveCredentialAction(
  kind: string,
  input: unknown,
): Promise<Result & { errors?: Record<string, string> }> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { ok: false, message: "You do not have permission to change settings." };
  const def = credentialDef(kind);
  if (!def || !isRow(input)) return { ok: false, message: "Nothing to save." };
  const enabled = input.enable === true;
  const typed = isRow(input.values) ? input.values : {};
  const current = await getStoredCredential(def.kind);

  // A saved secret is only kept while the server it is sent to stays the same. Otherwise an
  // admin who never sees the secret could point the host at their own server and catch it.
  const endpointChanged = def.fields.some(
    (field) =>
      (field.type === "url" || field.name === "host" || field.name === "base_url") &&
      String(typed[field.name] ?? "").trim() !== String(current.values[field.name] ?? "").trim(),
  );

  const values: Record<string, string | boolean> = {};
  const errors: Record<string, string> = {};
  for (const field of def.fields) {
    if (field.type === "switch") {
      values[field.name] = typed[field.name] === true;
      continue;
    }
    const text = String(typed[field.name] ?? "")
      .trim()
      .slice(0, 2000);
    if (field.secret) {
      const saved =
        typeof current.values[field.name] === "string"
          ? (current.values[field.name] as string)
          : "";
      values[field.name] = text ? encryptSecret(text) : endpointChanged ? "" : saved;
      if (enabled && field.required && !values[field.name])
        errors[field.name] =
          saved && endpointChanged
            ? `The address changed, so enter the ${field.label.toLowerCase()} again.`
            : `Enter the ${field.label.toLowerCase()}.`;
      continue;
    }
    const items = text.split(/[\s,;]+/).filter(Boolean);
    if (field.type === "select" && text && !(field.options ?? []).some((option) => option.value === text))
      errors[field.name] = "Choose from the list.";
    else if (field.check === "emails" && items.some((item) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(item)))
      errors[field.name] = "Enter email addresses separated by commas.";
    else if (field.check === "phones" && items.some((item) => !/^\+\d{7,15}$/.test(item)))
      errors[field.name] = "Write numbers with the country code, like +919876543210.";
    else if (text && field.type === "number" && !/^\d{1,5}$/.test(text))
      errors[field.name] = "Enter a number.";
    else if (text && field.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text))
      errors[field.name] = "Enter a valid email address.";
    else if (text && field.type === "url" && !/^https?:\/\/[^\s]+$/i.test(text))
      errors[field.name] = "Enter a full address starting with https://";
    else if (enabled && field.required && !text)
      errors[field.name] = `Enter the ${field.label.toLowerCase()}.`;
    values[field.name] = plainText(text);
  }
  if (Object.keys(errors).length > 0)
    return { ok: false, message: "Please correct the highlighted fields.", errors };

  await saveSetting(credentialKey(def.kind), { enabled, values });
  await logActivity({
    module: "Setting",
    action: "updated",
    actorId: actor.id,
    actorName: actor.name,
    summary: `${def.title} ${enabled ? "switched on" : "saved (off)"}`,
  });
  // reCAPTCHA changes what the website's forms load.
  if (def.kind === "recaptcha") revalidatePath("/", "layout");
  return { ok: true, message: def.savedMessage };
}

/** Payment: one gateway's switch and keys. An empty secret box keeps the saved secret. */
export async function savePaymentGatewayAction(
  id: string,
  input: unknown,
): Promise<Result & { errors?: Record<string, string> }> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { ok: false, message: "You do not have permission to change settings." };
  const def = paymentGatewayDef(id);
  if (!def || !isRow(input)) return { ok: false, message: "Nothing to save." };
  const enabled = input.enable === true;
  const typed = isRow(input.values) ? input.values : {};
  const current = (await getStoredGateways())[def.id];

  const values: Record<string, string> = {};
  const secrets: Record<string, string> = {};
  const errors: Record<string, string> = {};
  for (const field of def.fields) {
    const text = String(typed[field.key] ?? "").trim();
    if (text.length > 500 || /[\r\n]/.test(text)) {
      errors[field.key] = "This does not look right.";
      continue;
    }
    if (field.secret) {
      secrets[field.key] = text ? encryptSecret(text) : (current.secrets[field.key] ?? "");
      if (enabled && !field.optional && !secrets[field.key])
        errors[field.key] = `Enter the ${field.label.toLowerCase()} to switch ${def.name} on.`;
    } else if (field.options) {
      values[field.key] = field.options.some((option) => option.value === text)
        ? text
        : field.options[0].value;
    } else {
      values[field.key] = plainText(text);
      if (enabled && def.id !== "cod" && !field.optional && !text)
        errors[field.key] = `Enter the ${field.label.toLowerCase()} to switch ${def.name} on.`;
    }
  }
  if (def.id === "cod") {
    const amount = values.cod_prepayment_amount;
    if (amount && !/^\d+(\.\d{1,2})?$/.test(amount))
      errors.cod_prepayment_amount = "Enter an amount, like 100 or 99.50.";
    else if (amount && values.cod_prepayment_type === "percentage" && Number(amount) > 100)
      errors.cod_prepayment_amount = "A percentage cannot be more than 100.";
  }
  if (Object.keys(errors).length > 0)
    return { ok: false, message: "Please correct the highlighted fields.", errors };

  const isNew =
    !current.enabled &&
    Object.keys(current.values).length === 0 &&
    Object.keys(current.secrets).length === 0;
  await saveGateway(def.id, { enabled, values, secrets });
  await logActivity({
    module: "Setting",
    action: "updated",
    actorId: actor.id,
    actorName: actor.name,
    summary: `Payment gateway ${def.name} ${enabled ? "switched on" : "saved (off)"}`,
  });
  return {
    ok: true,
    message: `Payment "${def.id}" ${isNew ? "created" : "updated"} successfully!`,
  };
}

// ── Telegram Notification Setting ──────────────────────────────────────────

export async function saveTelegramTokenAction(
  input: unknown,
): Promise<Result & { botUsername?: string }> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { ok: false, message: "You do not have permission to change settings." };
  const botToken = String(input ?? "").trim();
  if (!botToken) return { ok: false, message: "Please enter your Bot Token to proceed." };
  if (!isTelegramToken(botToken))
    return {
      ok: false,
      message: "This does not look like a bot token. It should look like 1234567890:AAH...",
    };
  try {
    const result = await connectTelegramToken(botToken);
    if (!result.ok) return { ok: false, message: result.message };
    await logActivity({
      module: "Setting",
      action: "updated",
      actorId: actor.id,
      actorName: actor.name,
      summary: `Telegram bot @${result.botUsername} connected`,
    });
    return { ok: true, message: "Bot token verified.", botUsername: result.botUsername };
  } catch {
    return { ok: false, message: "Network error. Could not connect to Telegram." };
  }
}

export async function checkTelegramChatAction(): Promise<{
  ok: boolean;
  chatId?: string;
  name?: string;
  message?: string;
}> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { ok: false, message: "You do not have permission to change settings." };
  try {
    const found = await detectTelegramChat();
    if (!found) return { ok: true };
    if ("error" in found) return { ok: false, message: found.error };
    return { ok: true, chatId: found.chatId, name: found.name };
  } catch {
    return { ok: false, message: "Network error. Could not connect to Telegram." };
  }
}

export async function saveTelegramChatAction(input: unknown): Promise<Result> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { ok: false, message: "You do not have permission to change settings." };
  const chatId = String(input ?? "").trim();
  if (!isTelegramChatId(chatId)) return { ok: false, message: "Please enter your Chat ID." };
  await saveTelegramChat(chatId);
  await logActivity({
    module: "Setting",
    action: "updated",
    actorId: actor.id,
    actorName: actor.name,
    summary: "Telegram notifications connected",
  });
  return { ok: true, message: "Telegram settings saved!" };
}

/** WhatsApp Cloud API → "Send test message": one message to the number typed, sent now (not queued), so the answer shows at once. */
export async function sendWhatsappTestAction(to: string, audience: string): Promise<Result> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { ok: false, message: "You do not have permission to change settings." };
  const config = await activeCredential("whatsapp");
  if (!config) return { ok: false, message: "Switch WhatsApp on and save the settings first." };
  const number = whatsappNumber(String(to ?? ""), String(config.default_country_code ?? ""));
  if (!number) return { ok: false, message: "Write the number with the country code, like +919876543210." };
  const site = await getSite();
  const forCustomer = audience === "customer";
  try {
    await sendWhatsapp(number, forCustomer ? `${site?.name ?? "Your store"}: test order update. Customers will get messages like this one.` : `Test message from ${site?.name ?? "your website"}. WhatsApp notifications are working.`, forCustomer ? "customer" : "admin");
    await logActivity({ module: "Setting", action: "updated", actorId: actor.id, actorName: actor.name, summary: `WhatsApp test message sent to ${number}` });
    return { ok: true, message: `Test message sent to ${number}. Check WhatsApp.` };
  } catch (error) {
    return { ok: false, message: (error as Error).message || "The test message could not be sent." };
  }
}

export async function sendTelegramTestAction(): Promise<Result> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { ok: false, message: "You do not have permission to change settings." };
  try {
    const site = await getSite();
    await sendTelegram(
      `Test message from ${site?.name ?? "your website"}. Telegram notifications are working.`,
    );
    return { ok: true, message: "Test message sent! Check Telegram." };
  } catch (error) {
    return {
      ok: false,
      message: (error as Error).message || "The test message could not be sent.",
    };
  }
}

export async function disconnectTelegramAction(): Promise<Result> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { ok: false, message: "You do not have permission to change settings." };
  await disconnectTelegram();
  await logActivity({
    module: "Setting",
    action: "updated",
    actorId: actor.id,
    actorName: actor.name,
    summary: "Telegram notifications disconnected",
  });
  return { ok: true, message: "Telegram disconnected." };
}

// ── Website Setting ────────────────────────────────────────────────────────

type CardResult = Result & { errors?: Record<string, string> };

const money = (value: unknown) => {
  const text = String(value ?? "").trim();
  return text === "" || /^\d{1,9}(\.\d{1,2})?$/.test(text) ? text : null;
};

/** Saves one card of Website Setting. Each card has its own button, as on the reference screen. */
export async function saveWebsiteCardAction(card: string, input: unknown): Promise<CardResult> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { ok: false, message: "You do not have permission to change settings." };
  const value = isRow(input) ? input : {};
  const text = (name: string, max = 200) =>
    String(value[name] ?? "")
      .trim()
      .slice(0, max);
  const fail = (errors: Record<string, string>): CardResult => ({
    ok: false,
    message: "Please correct the highlighted fields.",
    errors,
  });
  let message = "Settings saved!";

  switch (card) {
    case "website_type": {
      const site = await getSite();
      if (!site) return { ok: false, message: "Site settings are missing. Run the setup again." };
      const type = value.website_type === "ecommerce" ? "ecommerce" : "informative";
      // As on the reference screen, an online store cannot be turned back into an informative site.
      if (site.type === "ecommerce" && type === "informative")
        return { ok: false, message: "E-commerce websites cannot be changed back to Informative." };
      await saveSetting("site", { ...site, type });
      await clearSiteCache();
      message = "Website settings saved!";
      break;
    }
    case "google_analytics": {
      const id = text("view_id", 40).toUpperCase();
      if (id && !/^(G|UA|GT|AW)-[A-Z0-9-]{4,30}$/.test(id))
        return fail({ view_id: "Enter an ID like G-AB01CD34EF." });
      await saveWebsiteCard("google_analytics", { view_id: id });
      message = "Google Analytics settings saved!";
      break;
    }
    case "search_console": {
      const id = text("webmaster_view_id", 120);
      if (id && !/^[\w-]{4,120}$/.test(id))
        return fail({
          webmaster_view_id:
            "Paste only the code from Google's meta tag (letters, numbers, - and _).",
        });
      const seo = await getSeoSettings();
      await saveSetting("seo", { ...seo, googleVerification: id });
      message = "Google Search Console settings saved!";
      break;
    }
    case "facebook_pixel_id": {
      const id = text("pixel_id", 30);
      if (id && !/^\d{5,20}$/.test(id))
        return fail({ pixel_id: "A Pixel ID has only digits, like 895346756255687." });
      await saveWebsiteCard("facebook_pixel_id", { pixel_id: id });
      message = "Facebook Pixel settings saved!";
      break;
    }
    case "refund_policy": {
      const days = text("allow_days", 6);
      if (days && (!/^\d+$/.test(days) || Number(days) > 3650))
        return fail({ allow_days: "Enter a number of days from 0 to 3650." });
      await saveWebsiteCard("refund_policy", { allow_days: days });
      message = "Refund policy saved!";
      break;
    }
    case "notifications": {
      const emails = [
        ...new Set(
          text("order_emails", 2000)
            .split(/[\s,;]+/)
            .map((item) => item.toLowerCase())
            .filter(Boolean),
        ),
      ];
      const bad = emails.find((email) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));
      if (bad) return fail({ order_emails: `"${bad}" is not a valid email address.` });
      if (emails.length > 10) return fail({ order_emails: "Up to 10 email addresses." });
      await saveWebsiteCard("notifications", { order_emails: emails });
      message = "Order emails saved!";
      break;
    }
    case "robots_data": {
      const robots = String(value.robotsdata ?? "")
        .replace(/\r\n?/g, "\n")
        .slice(0, 10000);
      const bad = robots
        .split("\n")
        .find((line) => line.trim() && !/^\s*(#|[A-Za-z-]+\s*:)/.test(line));
      if (bad)
        return fail({
          robotsdata: `"${bad.slice(0, 60)}" is not a robots.txt line (use "Name: value", or # for a comment).`,
        });
      await saveWebsiteCard("robots_data", { robotsdata: robots.trim() });
      message = "Robots.txt data saved!";
      break;
    }
    case "product_settings":
      await saveWebsiteCard("product_settings", { allow_comments: value.allow_comments === true });
      message = "Product settings saved!";
      break;
    case "donations":
      await saveWebsiteCard("donations", { allow_donation: value.allow_donation === true });
      message = "Donation settings saved!";
      break;
    case "contact": {
      const number = text("whatsapp_number", 20).replace(/[\s()-]/g, "");
      if (number && !/^\+?\d{7,15}$/.test(number))
        return fail({
          whatsapp_number: "Enter the number with its country code, like +919876543210.",
        });
      await saveWebsiteCard("contact", { whatsapp_number: number });
      message = "Contact settings saved!";
      break;
    }
    case "order_format": {
      const prefix = text("order_custom_prefix", 20).toUpperCase();
      if (prefix && !/^[A-Z0-9-]{1,10}$/.test(prefix))
        return fail({ order_custom_prefix: "Up to 10 letters, numbers or -." });
      const format = ORDER_NO_FORMATS.some((item) => item.value === value.order_no_format)
        ? String(value.order_no_format)
        : "YYMMDD0001";
      await saveWebsiteCard("order_format", {
        order_custom_prefix: prefix,
        order_no_format: format,
      });
      message = "Order number format saved!";
      break;
    }
    case "tax_rules": {
      const rows = Array.isArray(value.rules) ? value.rules.filter(isRow).slice(0, 50) : [];
      const errors: Record<string, string> = {};
      const rules: TaxRule[] = [];
      await connectDb();
      for (const [index, row] of rows.entries()) {
        const region = String(row.region ?? "");
        const percent = String(row.percent ?? "").trim();
        const name = plainText(String(row.name ?? "")).slice(0, 40);
        const states = Array.isArray(row.states)
          ? row.states
              .map(String)
              .filter((id) => /^[0-9a-f]{24}$/.test(id))
              .slice(0, 100)
          : [];
        if (!/^[0-9a-f]{24}$/.test(region) || !(await Region.exists({ _id: region })))
          errors[`${index}.region`] = "Select a region.";
        if (!/^\d{1,3}(\.\d{1,2})?$/.test(percent) || Number(percent) > 100)
          errors[`${index}.percent`] = "0 to 100.";
        if (!name) errors[`${index}.name`] = "Name the tax, e.g. GST.";
        rules.push({ region, states, percent, name });
      }
      if (Object.keys(errors).length > 0) return fail(errors);
      await saveWebsiteCard("tax_rules", rules);
      message = "Tax rules saved!";
      break;
    }
    case "auth_preference": {
      const method = String(value.method ?? "");
      const providers = AUTH_PROVIDERS[method];
      if (!providers) return fail({ method: "Choose how customers sign in." });
      const provider = providers.some((item) => item.value === value.provider)
        ? String(value.provider)
        : providers[0].value;
      await saveWebsiteCard("auth_preference", {
        method: method as WebsiteSettings["auth_preference"]["method"],
        provider,
      });
      message = "Authentication method saved!";
      break;
    }
    case "store_logo": {
      const logos: WebsiteSettings["store_logo"] = {};
      for (const field of LOGO_FIELDS) {
        const url = safeImage(value[field.key]);
        if (url) logos[field.key] = url;
      }
      await saveWebsiteCard("store_logo", logos);
      message = "Store logos updated successfully!";
      break;
    }
    case "shipping": {
      const type = value.shipping_type === "range" ? "range" : "fixed";
      const fixed = money(value.shipping_fixed_price);
      const errors: Record<string, string> = {};
      if (fixed === null) errors.shipping_fixed_price = "Enter an amount, like 50 or 49.99.";
      const rows = Array.isArray(value.shipping_ranges)
        ? value.shipping_ranges.filter(isRow).slice(0, 30)
        : [];
      const ranges = rows.map((row, index) => {
        const min = money(row.min_price);
        const max = money(row.max_price);
        const price = money(row.price);
        if (min === null || max === null || price === null || !min || !max || !price)
          errors[`range.${index}`] = "Fill in Min, Max and Price with amounts.";
        else if (Number(min) >= Number(max))
          errors[`range.${index}`] = "Max must be more than Min.";
        return { min_price: min ?? "", max_price: max ?? "", price: price ?? "" };
      });
      if (type === "range" && ranges.length === 0)
        errors.shipping_ranges = "Add at least one range.";
      if (Object.keys(errors).length > 0) return fail(errors);
      await saveWebsiteCard("shipping", {
        shipping_type: type,
        shipping_fixed_price: fixed ?? "",
        shipping_ranges: ranges,
      });
      message = "Shipping settings saved!";
      break;
    }
    default:
      return { ok: false, message: "Nothing to save." };
  }

  await clearWebsiteCache(actor.websiteId);
  await logActivity({
    module: "Setting",
    action: "updated",
    actorId: actor.id,
    actorName: actor.name,
    summary: `Website Setting: ${message.replace(/!$/, "")}`,
  });
  revalidatePath("/", "layout");
  revalidatePath("/admin", "layout");
  return { ok: true, message };
}

/** AI → "Test": one prompt to the saved provider, so the admin sees the model answer (or why not). */
export async function testAiAction(prompt: string): Promise<{ ok: boolean; message: string; answer?: string; ms?: number; model?: string }> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { ok: false, message: "You do not have permission to change settings." };
  const { AiError, aiComplete } = await import("@/lib/ai");
  const config = await activeCredential("ai");
  if (!config) return { ok: false, message: "Switch AI on and save the settings first." };
  const started = Date.now();
  try {
    const answer = await aiComplete({ adminId: actor.id, system: "You are a helpful assistant. Answer briefly.", prompt: String(prompt ?? "").trim().slice(0, 1000) || "Say hello in one short sentence.", maxTokens: 300 });
    return { ok: true, message: "The AI answered.", answer: answer.slice(0, 2000) || "(empty answer)", ms: Date.now() - started, model: String(config.model ?? "") };
  } catch (error) {
    return { ok: false, message: error instanceof AiError ? error.message : "The AI test failed." };
  }
}
