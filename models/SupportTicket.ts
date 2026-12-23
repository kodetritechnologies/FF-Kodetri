import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";

export const TICKET_STATUSES = ["new", "viewed", "pending", "resolved", "closed"] as const;
export const TICKET_PRIORITIES = ["low", "medium", "high"] as const;

/** A support request raised by a customer or visitor and handled by the site's admins. */
const supportTicketSchema = new Schema(
  {
    /** Human-friendly number shown as TKT-1001, TKT-1002, ... */
    ticket_number: { type: Number, required: true },
    name: { type: String, required: true, trim: true, maxlength: 200 },
    ticket_type: { type: String, required: true, trim: true, default: "support", maxlength: 60 },
    subject: { type: String, default: "", trim: true, maxlength: 200 },
    message: { type: String, default: "", trim: true },
    email: { type: String, default: "", trim: true, lowercase: true },
    phone: { type: String, default: "", trim: true },
    priority: { type: String, enum: TICKET_PRIORITIES, default: "medium", required: true },
    status: { type: String, enum: TICKET_STATUSES, default: "new", required: true },
    deleted_at: { type: Date, default: null },
  },
  { timestamps },
);

supportTicketSchema.plugin(websiteScopePlugin);
supportTicketSchema.index({ website_id: 1, ticket_number: 1 }, { unique: true });
supportTicketSchema.index({ status: 1, deleted_at: 1 });
supportTicketSchema.index({ created_at: -1 });

export type SupportTicketDoc = InferSchemaType<typeof supportTicketSchema>;

export const SupportTicket: Model<SupportTicketDoc> =
  (models.SupportTicket as Model<SupportTicketDoc>) ||
  model<SupportTicketDoc>("SupportTicket", supportTicketSchema);
