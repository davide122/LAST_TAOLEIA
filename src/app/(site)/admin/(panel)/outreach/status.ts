import type { OutreachStatus } from "@/server/outreach/contacts";

export const statusLabel: Record<OutreachStatus, string> = {
  new: "Da contattare",
  ready: "In coda",
  sent: "Inviata",
  replied: "Ha risposto",
  interested: "Interessata",
  declined: "Ha declinato",
  unsubscribed: "Da non contattare",
  bounced: "Email rifiutata",
};
