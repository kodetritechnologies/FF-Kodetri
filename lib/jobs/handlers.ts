import "server-only";
import { sendMail } from "@/lib/mail";
import { runCampaign } from "@/lib/marketing/send";
import { sendSms, sendWhatsapp } from "@/lib/notifications/channels";
import { sendTelegram } from "@/lib/telegram";
import { defineJob, enqueue } from "./queue";

// What each job name does. A handler throws when the work failed, so it is tried again.

defineJob("notify.email", async (data) => {
  const ok = await sendMail({
    source: String(data.source ?? "Notification"),
    to: String(data.to),
    subject: String(data.subject ?? ""),
    text: String(data.text ?? ""),
    action: data.link ? { label: "Open in admin panel", url: String(data.link) } : undefined,
  });
  if (!ok) throw new Error("The email could not be sent (see Mail Logs).");
  return `Sent to ${data.to}`;
});

defineJob("notify.sms", async (data) => {
  await sendSms(String(data.to), String(data.body ?? ""));
  return `Sent to ${data.to}`;
});

defineJob("notify.whatsapp", async (data) => {
  await sendWhatsapp(String(data.to), String(data.body ?? ""), data.audience === "customer" ? "customer" : "admin");
  return `Sent to ${data.to}`;
});

defineJob("notify.telegram", async (data) => {
  await sendTelegram(String(data.text ?? ""));
  return "Sent";
});

defineJob("campaign.run", async (data) => {
  const result = await runCampaign(String(data.id), "manual", String(data.actor ?? "Admin"));
  if (!result) throw new Error("The campaign was already being sent; trying again later.");
  return `${result.recipients} recipient(s): ${result.totals.email.sent} email, ${result.totals.sms.sent} SMS, ${result.totals.whatsapp.sent} WhatsApp sent`;
});

defineJob("mobile.build", async () => {
  const { runNextBuild } = await import("@/lib/mobile-app/builder");
  const started = await runNextBuild();
  return started ? `Build ${started} started` : "Waiting for the build that is running";
});

defineJob("mobile.preview", async () => {
  const { startPreviewBuild } = await import("@/lib/mobile-app/preview");
  return (await startPreviewBuild()) ? "Preview build started" : "A preview build is already running";
});

defineJob("products.import", async (data) => {
  const { finishImport, processImportChunk } = await import("@/lib/store/product-import");
  const { ProductImport } = await import("@/models/ProductImport");
  const id = String(data.id);
  try {
    const result = await processImportChunk(id);
    if (result.more) await enqueue("products.import", { id }, { label: String(data.label ?? "Product import") });
    return result.message;
  } catch (error) {
    // Tried again by the queue; after three failures the import is marked failed.
    const job = await ProductImport.findByIdAndUpdate(id, { $inc: { retries: 1 } }, { returnDocument: "after" }).select("retries").lean();
    if ((job?.retries ?? 0) >= 3) {
      await finishImport(id, `The import stopped: ${(error as Error).message}`);
      return "Import stopped after repeated errors";
    }
    throw error;
  }
});
