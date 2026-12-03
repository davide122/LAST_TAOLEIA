export const OUTREACH_BATCH_CAP = 15;

export type OutreachSelection = { ids: number[] } | { next: number };

export type OutreachRecipient = { id: number; business_name: string; updated_at: string };

export type OutreachOutcome = {
  id: number;
  business_name: string;
  status: "sent" | "skipped" | "failed";
  reason?: string;
};

export type OutreachPlan = { recipients: OutreachRecipient[]; outcomes: OutreachOutcome[]; message?: string };
export type OutreachBatch = { outcomes: OutreachOutcome[]; message?: string };
