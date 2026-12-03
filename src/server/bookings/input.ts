import { z } from "zod";
import { bookingTime } from "@/lib/place-kinds";
import { LANGUAGES } from "@/lib/i18n";
import { EntityId } from "../admin/validation";
import { dateInRome } from "../sponsorship/dates";

const date = z.iso.date().refine((value) => value > "0000-12-31");
export const BookingDate = date.refine((value) => value >= dateInRome());
export const BookingStatuses = z.enum(["pending", "confirmed", "declined", "cancelled", "expired"]);
export const BookingDecision = z.enum(["confirmed", "declined"]);
export type BookingDecision = z.infer<typeof BookingDecision>;
export const BookingResponse = z.object({
  decision: BookingDecision,
  message: z.string().trim().max(300).optional(),
  alternativeTime: z.union([z.literal(""), bookingTime]).optional(),
});
export type BookingResponse = z.infer<typeof BookingResponse>;
export const BookingInput = z.object({
  requestKey: z.uuid().default(() => crypto.randomUUID()),
  activityId: EntityId,
  visitorName: z.string().trim().min(2).max(120),
  email: z.string().trim().pipe(z.email().max(254)),
  phone: z.union([z.literal(""), z.string().trim().regex(/^\+?[\d ().-]{5,35}$/)]).optional(),
  date: BookingDate,
  time: bookingTime,
  partySize: z.number().int().min(1).max(100),
  notes: z.string().trim().max(1000).optional(),
  language: z.enum(LANGUAGES),
  consent: z.literal(true),
  website: z.string().max(1000).optional(),
});

export const BookingFilters = z.object({
  status: BookingStatuses.optional().catch(undefined),
  from: date.optional().catch(undefined),
  to: date.optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(100_000).catch(1),
});
