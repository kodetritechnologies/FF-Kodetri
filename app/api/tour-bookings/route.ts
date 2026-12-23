import crypto from "crypto";
import { after } from "next/server";
import { z } from "zod";
import { getSiteUrl } from "@/lib/site";
import { resolveWebsiteContext, runWithWebsite } from "@/lib/tenant/context";
import { getDefaultCurrency } from "@/lib/currency";
import { connectDb } from "@/lib/db";
import { assertSameOrigin, getClientIp } from "@/lib/http/request";
import { fail, ok, route } from "@/lib/http/response";
import { getModuleBySlug } from "@/lib/modules/load";
import { freeSlug, refreshModule } from "@/lib/modules/save";
import { notify } from "@/lib/notifications";
import { verifyRecaptcha } from "@/lib/recaptcha";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { plainText } from "@/lib/security/sanitize";
import { ModuleRecord } from "@/models/ModuleRecord";

const schema = z.object({
  tourSlug: z.string().trim().min(1, "Please select a tour package").max(100),
  customerName: z.string().trim().min(1, "Please enter your name").max(200),
  customerEmail: z.email("Enter a valid email address"),
  customerPhone: z
    .string()
    .trim()
    .min(5, "Please enter your phone number")
    .max(30)
    .regex(/^[0-9+\-\s()]{5,30}$/, "Enter a valid phone number"),
  travelDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid travel date"),
  guests: z.coerce.number().int().min(1, "At least 1 traveler is required").max(50, "Maximum 50 travelers per booking"),
  notes: z.string().trim().max(3000).default(""),
});

/**
 * Receives a Tour Package booking from the public site and stores it in the
 * Module Builder "tour-bookings" module (separate from general inquiries).
 */
export const POST = route(async (request: Request) => {
  assertSameOrigin(request);
  await enforceRateLimit({
    scope: "tour-booking",
    identifier: getClientIp(request.headers),
    max: 10,
    windowMs: 10 * 60 * 1000,
  });

  const rawBody = await request.json().catch(() => ({}));
  const data = schema.parse(rawBody);
  const today = new Date().toISOString().slice(0, 10);
  if (data.travelDate < today) {
    return fail("Travel date cannot be in the past.", 400, "validation_error");
  }

  if (
    !(await verifyRecaptcha(
      (rawBody as { recaptcha_token?: unknown })?.recaptcha_token,
      getClientIp(request.headers),
    ))
  ) {
    return fail(
      "We could not confirm that you are not a robot. Please try again.",
      400,
      "recaptcha_failed",
    );
  }

  await connectDb();
  const [toursDef, bookingsDef, currency] = await Promise.all([
    getModuleBySlug("tours"),
    getModuleBySlug("tour-bookings"),
    getDefaultCurrency(),
  ]);
  if (!toursDef || !bookingsDef) {
    return fail("Tour booking is currently unavailable.", 503, "service_unavailable");
  }

  const tourRecord = await ModuleRecord.findOne({
    module: toursDef.id,
    slug: data.tourSlug.toLowerCase(),
    deleted_at: null,
    ...(toursDef.statusColumn ? { status: "active" } : {}),
  }).lean();
  if (!tourRecord) {
    return fail("Selected tour package was not found.", 404, "not_found");
  }

  const tourData = (tourRecord.data ?? {}) as Record<string, unknown>;
  const tourName = String(tourData.name ?? tourRecord.slug ?? "Tour Package");
  const unitPrice = Number(tourData.price) || 0;
  const totalValue = unitPrice * data.guests;
  const totalAmount = `${currency.symbol}${totalValue.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

  const stamp = new Date().toISOString().slice(2, 10).replace(/-/g, "");
  const bookingCode = `TB-${stamp}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  const slug = await freeSlug(bookingsDef, bookingCode.toLowerCase());

  const record = await new ModuleRecord({
    module: bookingsDef.id,
    slug,
    status: "active",
    data: {
      booking_code: bookingCode,
      tour_name: tourName,
      tour: String(tourRecord._id),
      customer_name: plainText(data.customerName),
      customer_email: data.customerEmail.toLowerCase(),
      customer_phone: plainText(data.customerPhone),
      travel_date: data.travelDate,
      guests: data.guests,
      total_amount: totalAmount,
      booking_status: "pending",
      notes: plainText(data.notes),
    },
  }).save();

  refreshModule(bookingsDef);

  const siteCtx = await resolveWebsiteContext();
  after(async () => {
    const work = async () => {
      const base = await getSiteUrl();
      await notify(
        "form_submission",
        {
          subject: `New tour booking ${bookingCode}: ${tourName}`,
          text: [
            `Booking Code: ${bookingCode}`,
            `Tour Package: ${tourName}`,
            `Traveler: ${plainText(data.customerName)}`,
            `Email: ${data.customerEmail.toLowerCase()}`,
            `Phone: ${plainText(data.customerPhone)}`,
            `Travel Date: ${data.travelDate}`,
            `Travelers: ${data.guests}`,
            `Estimated Total: ${totalAmount}`,
            data.notes ? `Notes: ${plainText(data.notes)}` : "",
          ]
            .filter(Boolean)
            .join("\n"),
          link: `${base}/admin/dynamic-module/tour-bookings/${record._id}/edit`,
        },
        { inbox: { module: "Tour Bookings", icon: "calendar-check" } },
      );
    };
    if (siteCtx) await runWithWebsite(siteCtx, work);
    else await work();
  });

  return ok(
    {
      bookingCode,
      tourName,
      travelDate: data.travelDate,
      guests: data.guests,
      totalAmount,
      message: "Your tour booking request has been submitted successfully.",
    },
    { status: 201 },
  );
});
