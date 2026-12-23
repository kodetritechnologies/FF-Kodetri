import { triggerCampaigns } from "@/lib/marketing/send";
import { after } from "next/server";
import { z } from "zod";
import { getSiteUrl } from "@/lib/site";
import { resolveWebsiteContext, runWithWebsite } from "@/lib/tenant/context";
import { notify } from "@/lib/notifications";
import { connectDb } from "@/lib/db";
import { assertSameOrigin, getClientIp } from "@/lib/http/request";
import { fail, ok, route } from "@/lib/http/response";
import { verifyRecaptcha } from "@/lib/recaptcha";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { plainText } from "@/lib/security/sanitize";
import { Inquiry } from "@/models/Inquiry";

const schema = z.object({
  name: z.string().trim().min(1, "Please enter your name").max(200),
  email: z.union([z.literal(""), z.email("Enter a valid email address")]).default(""),
  phone: z
    .string()
    .trim()
    .max(30)
    .regex(/^[0-9+\-\s()]*$/, "Enter a valid phone number")
    .default(""),
  inquiry_type: z.string().trim().max(100).default(""),
  inquiry: z.string().trim().min(1, "Please write a message").max(5000),
});

/**
 * Receives the website's contact form. Open to visitors, so it is limited per IP and only
 * accepts requests sent from this site's own pages.
 */
export const POST = route(async (request: Request) => {
  assertSameOrigin(request);
  await enforceRateLimit({
    scope: "inquiry",
    identifier: getClientIp(request.headers),
    max: 5,
    windowMs: 10 * 60 * 1000,
  });

  const body = await request.json().catch(() => ({}));
  const data = schema.parse(body);
  if (
    !(await verifyRecaptcha(
      (body as { recaptcha_token?: unknown })?.recaptcha_token,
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
  const inquiry = await new Inquiry({
    name: plainText(data.name),
    email: data.email.toLowerCase(),
    phone: data.phone,
    inquiry_type: plainText(data.inquiry_type) || "General",
    inquiry: plainText(data.inquiry),
  }).save();

  const siteCtx = await resolveWebsiteContext();
  // Notifications go to every channel set up under Credentials Setting, after the visitor already has the answer.
  after(async () => {
    const work = async () => {
      // Campaign Marketing: campaigns triggered by the contact form go to the visitor.
      await triggerCampaigns(
        { kind: "inquiry" },
        { email: data.email, phone: data.phone ?? "", name: plainText(data.name), vars: { name: plainText(data.name), inquiry_type: plainText(data.inquiry_type) || "General", message: plainText(data.inquiry) } },
      );
      const base = await getSiteUrl();
      await notify("form_submission", {
        subject: `New message from ${plainText(data.name)}`,
        text: [
          `Type: ${plainText(data.inquiry_type) || "General"}`,
          data.email ? `Email: ${data.email}` : "",
          data.phone ? `Phone: ${data.phone}` : "",
          "",
          plainText(data.inquiry),
        ]
          .filter((line, index) => line || index === 3)
          .join("\n"),
        link: `${base}/admin/inquiry/${inquiry._id}/edit`,
      }, { inbox: { module: "Inquiry", icon: "envelope-open" } });
    };
    if (siteCtx) await runWithWebsite(siteCtx, work);
    else await work();
  });

  return ok({ message: "Thank you. Your message has been sent." }, { status: 201 });
});
