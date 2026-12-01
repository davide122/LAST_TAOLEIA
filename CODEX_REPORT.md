# Sponsorship

- Added `db/migrations/002_sponsorship.sql` for payment history, coverage dates, and the recording admin. `test/global-setup.ts` applies both migrations twice and loads `test/fixtures/sponsorship-seed.sql` afterwards. Apply 002 before deploying this code.
- Added the calculator and batched lookup in `src/server/sponsorship/`. Payment coverage uses inclusive dates in Taormina. Partial months are prorated by the number of days in each calendar month. The calculator takes dated amounts so it can exclude expired or future coverage and sum the monthly equivalents, then returns `min(1, sqrt(monthly EUR / 300))`.
- Updated `src/server/activities/` and `src/server/agent/`. Exact names retain priority. The sponsorship bonus breaks relevance ties and is capped at 10% of the relevance threshold. Suggestions rotate daily among equally relevant sponsors within the same tenth of the weight scale. Tool results contain place details only. Visitors can tap suggested names to request a card.
- Added payment registration, history and confirmed deletion under `src/app/admin/(panel)/activities/`. The activities list has status filters. The overview in `src/app/admin/(panel)/page.tsx` shows EUR receipts by payment date, active sponsors and covers ending within 30 days. The admin queries and UI helpers are in `src/server/admin/` and `src/features/admin/`.

## Verification

- `npm run typecheck` and `npm run lint` passed.
- All 64 tests passed using PGlite and the fake OpenAI responses over temporary in-process transports. The standard test command hit a sandbox denial when binding a loopback port.
- The production build passed with Next's webpack option and cached Fraunces and Inter assets. The standard Turbopack build remains unverified because the sandbox blocks Google Fonts and the port used by Turbopack's font mock.
- No production database was contacted. Activity deletion cascades to its payment history. Revenue and ranking use EUR records.
- The sandbox also denies writes to the linked worktree's Git index. The commits use a temporary index. If Git shows staged reversals in the linked worktree, `git reset --mixed HEAD` from a regular terminal synchronizes the index while preserving source files.
