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
- **Database.** Every query is parameterized, and the browser never receives a database id.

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
```

## Environment

See `.env.example`. `AUTH_SECRET` replaces the old `JWT_SECRET`; the old name is still accepted. `AUTH_SECRET` must be at least 32 characters long.

## Backoffice

`/admin` (old `/backoffice` links redirect here):

- **Overview**: conversations, languages, popular cards and topics, unanswered questions, sponsorship revenue and upcoming expirations.
- **Activities**: search and filters, flags for missing photos, map positions or translations, an editor with image ordering and per-language translations, and sponsorship payment history.
- **Categories and keywords**: teach the assistant which words mean which topic, with AI translation of the missing ones.
- **Itineraries**: day-by-day editor with timed stops.
- **Conversations**: searchable log, with the cards each one opened.
- **Newsletter**: subscribers, CSV export of confirmed ones (safe against spreadsheet formula injection), removal on request.
- **Administrators**: add, revoke (takes effect immediately), change your password.

The assistant caches search results for five minutes, so edits to an activity reach the chat within five minutes.

## Testing

`npm test` starts an in-memory Postgres (PGlite) shaped like production. It loads the legacy fixture, applies each migration **twice**, then loads the sponsorship fixture. The tests cover search, admin data, analytics SQL, the newsletter and chat turns against a fake OpenAI server.

To run them against another database instead, set `TEST_DATABASE_URL`. **Never point it at production**: the tests write data.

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

Possible next steps: image upload to object storage instead of pasting URLs; a global rate limit in Redis; showing itineraries to visitors in the chat; browser end-to-end tests (Playwright).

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
