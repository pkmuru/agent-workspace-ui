import { z } from "zod";

const Mailbox = z.object({ name: z.string(), email: z.string() });

export const EmailSummarySchema = z.object({
  id: z.string(),
  from: Mailbox,
  to: z.array(Mailbox).default([]),
  subject: z.string(),
  preview: z.string().default(""),
  body: z.string().optional(),
  receivedAt: z.string(),
  isRead: z.boolean().default(true),
  hasAttachments: z.boolean().default(false),
  importance: z.enum(["low", "normal", "high"]).default("normal"),
  categories: z.array(z.string()).default([]),
});
export type EmailSummary = z.infer<typeof EmailSummarySchema>;

/** Result of the get_recent_emails backend tool. */
export const RecentEmailsResultSchema = z.object({
  emails: z.array(EmailSummarySchema),
  total: z.number().optional(),
  unreadCount: z.number().optional(),
});

/** Result of the get_email backend tool. */
export const GetEmailResultSchema = z.object({ email: EmailSummarySchema });

/** Arguments of the send_email backend tool (shown in the approval card). */
export const SendEmailArgsSchema = z.object({
  to: z.array(z.string()),
  cc: z.array(z.string()).nullish(),
  subject: z.string(),
  body: z.string(),
});
export type SendEmailArgs = z.infer<typeof SendEmailArgsSchema>;

export const SendEmailResultSchema = z.object({
  status: z.literal("sent"),
  messageId: z.string(),
  sentAt: z.string(),
  to: z.array(z.string()),
  cc: z.array(z.string()).default([]),
  subject: z.string(),
});
