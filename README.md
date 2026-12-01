# Taoleia

Taoleia is the virtual concierge of That's Taormina. Visitors ask by voice or text about places, food, beaches, history and events. She answers out loud with a lip-synced avatar and opens cards for partner venues, with photos, an audio guide and directions.

## Stack

- Next.js 16 (App Router), React 19, TypeScript in strict mode
- Tailwind CSS 4
- Postgres on Neon, accessed through a single `pg` pool
- OpenAI Responses API for the assistant, ElevenLabs for the voice
- Leaflet with OpenStreetMap for the map

## Getting started

```bash
cp .env.example .env.local   # fill in the values
npm install
npm run dev                  # http://localhost:3000
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm test` | Unit and integration tests (Vitest, in-memory Postgres; no setup needed) |
| `npm run typecheck` / `npm run lint` | Static checks |

## Project layout

```
src/
  app/                    routes only: pages, server actions, thin API handlers
    page.tsx              the visitor app (chat, voice, cards, map)
    newsletter/           double opt-in sign-up and confirmation
    offline/              shown by the service worker without connection
    admin/login           admin sign-in
    admin/(panel)/        backoffice: overview, activities, keywords, itineraries,
                          conversations, newsletter, administrators
    api/chat              streaming chat (SSE)
    api/tts               text to speech
    api/newsletter        newsletter sign-up
    api/activities/map    map points
    api/admin/*           admin API (always authenticated)
  features/chat           visitor chat: avatar, messages, cards, voice in and out
  features/map            map
  features/admin          backoffice UI kit and navigation
  features/pwa            service worker registration, online status
  server/                 server-only code
    agent/                prompt, tool loop over the OpenAI Responses API
    activities/           search (pure, tested scoring) and repository
    admin/                backoffice data: activities, keywords, itineraries, people, insights
    ai/translate.ts       structured machine translation
    auth/                 sessions and guards
    db.ts env.ts rate-limit.ts conversations.ts newsletter.ts
  lib/                    shared by browser and server: i18n, types, site URL
  proxy.ts                blocks /admin and /api/admin without a session
db/migrations             SQL migrations, safe to run on production
test/                     test database setup and legacy-schema fixture
public/sw.js              service worker
```

## Security model

- **Admin.** Every `/admin` page and `/api/admin` route needs a signed session cookie (HS256, 8 hours, httpOnly). `proxy.ts` checks it first, and every page and handler checks it again on its own. There is no public registration: admins are created directly in the database.
- **Paid endpoints.** `/api/chat` and `/api/tts` accept only same-origin requests and are rate limited per IP. The limiter keeps its counts in memory, per server instance; for a global limit, move it to Redis.
- **Database.** Queries are parameterized. The database connection stays on the server.

### Creating an admin

```bash
node -e "console.log(require('bcryptjs').hashSync(process.argv[1], 12))" 'the-password'
```

```sql
INSERT INTO users (name, email, password) VALUES ('Name', 'admin@example.com', '<hash>');
```

## Database

Run the migrations in order. They only add what is missing (`IF NOT EXISTS`) and preserve existing data. Back up the database before applying them.

```bash
psql "$DATABASE_URL" -f db/migrations/001_baseline.sql
psql "$DATABASE_URL" -f db/migrations/002_sponsorship.sql
psql "$DATABASE_URL" -f db/migrations/003_backoffice.sql
psql "$DATABASE_URL" -f db/migrations/004_activity_images.sql
psql "$DATABASE_URL" -f db/migrations/004_partner_bookings.sql
psql "$DATABASE_URL" -f db/migrations/004_place_kinds.sql
psql "$DATABASE_URL" -f db/migrations/004_visitor_itineraries.sql
psql "$DATABASE_URL" -f db/migrations/005_staff_review.sql
```

## Environment

See `.env.example`. `AUTH_SECRET` replaces the old `JWT_SECRET`; the old name is still accepted. `AUTH_SECRET` must be at least 32 characters long.

## Backoffice

`/admin` (old `/backoffice` links redirect here):

- **Overview**: conversations, languages, popular cards and topics, unanswered questions, sponsorship revenue and upcoming expirations.
- **Activities**: paginated search, filters and health flags. Select up to 50 rows to recategorise them, generate translations sequentially or resolve missing map positions. The editor has a visitor preview and 12 weeks of card statistics. Administrators can edit payments and print a date-range report for a partner.
- **Categories and keywords**: teach the assistant which words mean which topic, with AI translation of the missing ones.
- **Itineraries**: day-by-day editor with timed stops linked to activities. Review existing drafts and publish each itinerary you want visitors to see.
- **Conversations**: searchable log, with the cards each one opened.
- **Newsletter**: subscribers, CSV export of confirmed ones (safe against spreadsheet formula injection), removal on request.
- **Partners**: receipts, active coverage, 30 days of card opens, cost per open and CSV export.
- **Review**: approve staff changes, publish staff-created drafts and verify staff-recorded payments. Pending payments have no effect on sponsorship or revenue.
- **Audit log**: filter recorded backoffice changes by operator, action or entity. Administrators can open an activity’s history and restore earlier text fields.
- **Administrators**: grant, change or revoke staff roles. Existing accounts keep the administrator role. Editors can manage content. Deletion, payments, partners, audit, user management and settings require the administrator role.
- **Settings**: control the public Partner label. It is enabled by default. The disclosure is described at `/come-funziona`.

Press **⌘K** or **Ctrl+K** from any backoffice page to search for an activity or jump to a section.

### Photo uploads

Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` on the host. The uploader uses Cloudinary dynamic folders and stores photos in `taoleia/activities/{id}`. Save a new activity before uploading its photos. Staff can paste URLs when Cloudinary is unconfigured and can remove photos from an activity. Existing URLs keep working. If you also want to remove the original from storage, delete it from the Cloudinary Media Library after checking that no other activity uses it. The editor and server validate the 10 MB limit before attaching images. Set a 10 MB image upload limit on the Cloudinary account if it must reject oversized bytes at ingress. [Cloudinary upload limits](https://cloudinary.com/documentation/upload_widget_reference)

### Partner area and bookings

Create partner accounts from an activity’s editor. Give the partner the temporary password and the `/partner/login` URL. The first sign-in consumes the password and starts a short session to choose a new one. Resetting the password or disabling the account revokes its sessions. Partner pages and CSV responses are private and marked `no-store`.

Set the renewal email and whether to display sponsorship amounts under **Impostazioni**. A place can accept booking requests when staff set **Prenotabile** to **Sì**. New requests are saved as pending. The app uses the newsletter’s SMTP settings and sends the business notification to the booking email, then the first enabled partner account or the activity contact as fallbacks. If email delivery fails, the saved request or decision remains visible in the dashboard.

**Booking data retention.** Schedule a daily job in the hosting or database scheduler to delete bookings 180 days after the booking date, including visitor name, email, phone and notes. For example, schedule this SQL at 03:00 in `Europe/Rome`. Apply the same retention to downloaded CSVs and any copies held by your SMTP provider or business partners.

```sql
DELETE FROM bookings
WHERE booking_date <= (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Rome')::date - 180;
```

The assistant reads the current publication and sponsorship state on each search.

## Map tiles

Set `NEXT_PUBLIC_MAP_TILES_URL` to an HTTPS raster tile URL with `{z}`, `{x}` and `{y}` placeholders. Set `NEXT_PUBLIC_MAP_ATTRIBUTION` to the provider’s required attribution, including OpenStreetMap contributors where applicable. These public values are embedded at build time.

The development default uses public OpenStreetMap tiles. For production, configure an OSM-compatible provider such as MapTiler or Stadia Maps and choose a plan that permits your expected traffic and commercial use. These providers offer free-tier options subject to their terms. [OpenStreetMap Tile Usage Policy](https://operations.osmfoundation.org/policies/tiles/), [MapTiler pricing](https://www.maptiler.com/cloud/pricing/), [Stadia Maps pricing](https://stadiamaps.com/pricing/).

The public map and category endpoints cache their responses at the CDN for five minutes. Activity images can have a separate thumbnail URL for lists and map results. Older images fall back to their main URL.

## Testing

`npm test` runs in-process Postgres (PGlite) with the legacy fixture and applies each migration **twice**. Chat tests consume an in-process OpenAI SSE fixture. Legacy receipts are loaded before migration 005 to check that they remain verified. The suite uses neither database credentials nor listening sockets.

## Deploying

1. Back up the database, then run the migrations in order as shown above.
2. Set the environment variables from `.env.example` on the host. `AUTH_SECRET` is required.
3. Deploy. Visitors' old newsletter confirmation links (`/newsletter?token=…`) keep working.

## Remaster roadmap

1. ✅ Security and foundations: auth, protected admin, single database client, rate limits, migrations
2. ✅ New chat experience: streaming, voice, cards, map, five languages
3. ✅ Backoffice: activities, images, itineraries, keywords, translations, newsletter, administrators
4. ✅ Analytics: conversations, most-opened cards, frequent topics, unanswered questions
5. ✅ PWA and offline, newsletter double opt-in, integration and end-to-end tests

Possible next steps include a shared rate limiter, connecting the booking and itinerary components in the chat, and browser end-to-end tests.

## Taoleia's lip sync

Taoleia speaks with lips that follow the words, with no paid avatar service:

1. `/api/tts` asks ElevenLabs for speech **with timestamps**: the audio plus the time each character is spoken.
2. `src/features/chat/visemes.ts` turns characters into mouth shapes (a, e, i, o, u, m/b/p, consonant, closed). Spaces keep the lips moving and punctuation closes them.
3. `src/features/chat/Avatar.tsx` draws her rest pose on a canvas and, at every frame, lays over it the mouth for the current instant of the audio. The mouths are real crops from her own video, aligned to the rest pose and feathered at the edges. She also blinks every few seconds.

The images are `public/taoleia-rest.webp` and `public/taoleia-visemes.webp` (20 KB). To rebuild them from a new video, run `node scripts/build-avatar.mjs video.mp4`; the script explains how to pick the frames.

## Updating the production database

```bash
npm run db:migrate              # dry run: tries every pending migration, then rolls back; changes nothing
npm run db:migrate -- --apply   # verified backup to ~/LAST_TAOLEIA_backups, then applies for real
```

Migrations run in name order, each in its own transaction, and are recorded in `schema_migrations`, so each one runs only once. A migration that would change the row count of any table is rolled back. `DATABASE_URL` comes from `.env.local`.

## Backoffice accounts

```bash
npm run users:seed               # create or update the admin and staff accounts from .env.local (SEED_*)
npm run users:seed -- --prune    # same, and remove every other backoffice account
```

`admin` sees everything. `editor` (staff) manages content but cannot see payments, partners, bookings, the audit log or other accounts, and cannot delete. Staff can record a pending payment when creating an activity. The review queue records what staff changed and who changed it. New staff activities become public after approval.

## WhatsApp channel

Taoleia answers on WhatsApp with the same assistant, cards (sent as a photo with caption and directions), itineraries and memory as the website. Booking requests get a link that opens the site on that place's booking form.

Setup (Meta Business account required):
1. In Meta for Developers create an app with the WhatsApp product and a phone number.
2. Set `WHATSAPP_ACCESS_TOKEN` (permanent system-user token), `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET` and a random `WHATSAPP_VERIFY_TOKEN` on Vercel.
3. Webhook callback URL `https://<your-site>/api/whatsapp`, verify token as above, subscribe to `messages`.
4. Run migration 009.

Only Meta can call the webhook (signature checked with the app secret). Phone numbers are never stored: conversations are keyed by an HMAC of the number. The language is detected from each message.
