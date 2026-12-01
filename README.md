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
| `npm test` | Unit tests (Vitest) |
| `npm run typecheck` / `npm run lint` | Static checks |

## Project layout

```
src/
  app/                 routes only: pages and thin API handlers
    api/chat           streaming chat (SSE)
    api/tts            text to speech
    api/activities/map map points
    api/admin/*        admin API (always authenticated)
    admin/*            backoffice
  features/chat        chat experience: avatar, messages, cards, voice in and out
  features/map         map
  server/              server-only code: db, env, auth, rate limiting, agent, search
  lib/                 code shared by browser and server: i18n, types
  proxy.ts             blocks /admin and /api/admin without a session
db/migrations          SQL migrations, safe to run on production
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

`db/migrations/001_baseline.sql` describes the schema the app relies on. It only adds what is missing (`IF NOT EXISTS`) and never drops or rewrites anything, so it is safe to run on the production database. Back up first all the same:

```bash
psql "$DATABASE_URL" -f db/migrations/001_baseline.sql
```

## Environment

See `.env.example`. `AUTH_SECRET` replaces the old `JWT_SECRET`; the old name is still accepted. `AUTH_SECRET` must be at least 32 characters long.

## Remaster roadmap

1. ✅ Security and foundations: auth, protected admin, single database client, rate limits, migrations
2. ✅ New chat experience: streaming, voice, cards, map, five languages
3. ⏳ Backoffice: activities, images, itineraries, keywords, translations, newsletter
4. ⏳ Analytics: conversations, most-opened cards, frequent questions
5. ⏳ PWA and offline, newsletter sign-up, end-to-end tests
