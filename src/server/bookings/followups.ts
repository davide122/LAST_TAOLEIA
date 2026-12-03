import "server-only";
import { query, queryOne } from "../db";
import { appointment, emailColumns, venueRecipient, type BookingForEmail } from "./repository";
import { emailVenue, emailVisitor } from "./email";

const BATCH_SIZE = 10;
const START_BATCH_BEFORE_MS = 35_000;

type Followup = "venue" | "visitor";

function claimFollowups(kind: Followup, now: Date) {
  const marker = kind === "venue" ? "venue_reminded_at" : "visitor_warned_at";
  const due = kind === "venue" ? "b.created_at + interval '3 hours'"
    : `LEAST(b.created_at + interval '12 hours', (${appointment}) - interval '24 hours')`;
  return query<BookingForEmail>(
    `WITH due AS (
       SELECT b.id FROM bookings b
        WHERE b.status = 'pending' AND b.${marker} IS NULL
          AND (${appointment}) > $1::timestamptz AND ${due} <= $1::timestamptz
        ORDER BY ${due}, b.id LIMIT $2 FOR UPDATE SKIP LOCKED
     )
     UPDATE bookings b SET ${marker} = $1::timestamptz
       FROM due, activities a WHERE b.id = due.id AND a.id = b.activity_id
       RETURNING ${emailColumns}`,
    [now, BATCH_SIZE],
  );
}

export async function runBookingFollowups(now = new Date()) {
  const started = Date.now();
  const expired = await queryOne<{ total: number }>(
    `WITH expired AS (
       UPDATE bookings SET status = 'expired'
        WHERE status = 'pending' AND booking_date < ($1::timestamptz AT TIME ZONE 'Europe/Rome')::date
        RETURNING id
     ) SELECT count(*)::int AS total FROM expired`,
    [now],
  );
  const results = { expired: expired?.total ?? 0, venueReminded: 0, visitorWarned: 0, failed: 0 };
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) return { ...results, mailConfigured: false };

  let moreVenue = true;
  let moreVisitor = true;
  while ((moreVenue || moreVisitor) && Date.now() - started < START_BATCH_BEFORE_MS) {
    // Commit the claims before contacting SMTP. A timeout may happen after a provider accepted a message.
    const venues: BookingForEmail[] = moreVenue ? await claimFollowups("venue", now) : [];
    const visitors: BookingForEmail[] = moreVisitor ? await claimFollowups("visitor", now) : [];
    moreVenue = venues.length === BATCH_SIZE;
    moreVisitor = visitors.length === BATCH_SIZE;
    const [reminders, warnings] = await Promise.all([
      Promise.all(venues.map((booking) => {
        const recipient = venueRecipient(booking);
        return recipient ? emailVenue(booking, recipient, true) : false;
      })),
      Promise.all(visitors.map((booking) => emailVisitor(booking, "waiting"))),
    ]);
    results.venueReminded += reminders.filter(Boolean).length;
    results.visitorWarned += warnings.filter(Boolean).length;
    results.failed += reminders.filter((sent) => !sent).length + warnings.filter((sent) => !sent).length;
  }
  return { ...results, mailConfigured: true };
}
