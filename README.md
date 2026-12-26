# Draft XI

**Build your XI. Chase the top rating.**

Draft XI is a strategy game about building a team from IPL history. It is not fantasy cricket. Each ROLL draws a franchise and a season, and you pick one player who played for that team-season into one open position. Positions are never rolled and nothing can be replaced. Once all eleven positions are filled, your XI gets a final team rating out of 99, built from its batting, bowling and balance.

## Quick start

```bash
npm install
npm run dev          # http://localhost:3000
```

No credentials are needed. Without Supabase variables, progress is saved in the browser (localStorage), and the header shows which storage is in use.

| Script | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js 16 (App Router, Turbopack, Cache Components) |
| `npm test` | Vitest: eligibility, draft rules, 1v1 duels, persistence, SQL migrations (PGlite) |
| `npm run lint` / `typecheck` | ESLint / `tsc --noEmit` |
| `npm run data:fetch` | Download Cricsheet IPL + international archives, the people register and Wikidata names/styles into `data/raw/` |
| `npm run data:build` | Rebuild `data/processed/ipl_dataset.json`, `validation_report.md` and Supabase seed CSVs |
| `npm run data:demo` | Rebuild the fictional demo dataset |

The data scripts need Python 3.10+ and only the standard library.

## Rules (configurable in `src/domain/config/game-config.ts`)

- **11 positions:** Opener ×2, Top-order, Middle-order, Finisher, All-rounder, Wicketkeeper, Fast ×2, Spinner, Bowler.
  - Eligibility comes from each player's historical role in the rolled season: batting positions, balls bowled per match, stumpings and bowling type. Small samples fall back to career figures.
- **Team:** exactly 11 players, at most 4 overseas, at least 1 wicketkeeper, at least 5 bowling options. A player can be picked only once, across all seasons.
- **ROLL:**
  - Draws a franchise, then a season, from team-seasons that have data. A new roll is not available until the pending one is resolved.
  - Each team gets 2 rerolls per draft (`maxRerolls`). A reroll swaps the pending franchise and season for a new one. It does not use up a roll, and it never brings back a team-season you rerolled away.
  - If no available player fits an open position, you may skip, and the reason is recorded. Voluntary skips and replacements are off.
  - There are at most 25 rolls. If they run out before the XI is complete, the draft is exhausted.
- **1v1 snake draft (`/duel`):** two players share one device and pick in snake order (A, B, B, A, A, …).
  - Each turn is one ROLL for the player on the clock, who fills one of their own eleven positions under the rules above. Each player has their own 2 rerolls, and a reroll keeps the turn.
  - A player drafted by either side, in any season, is off the board for both.
  - When both XIs are done, the higher team rating wins. Level ratings go to the higher total of player ratings, then a draw. A side that runs out of rolls forfeits.
  - Duels are saved in the browser's localStorage. Logic lives in `src/domain/duel/`.
- **Team rating:** 0.45 × batting (mean of the best seven batting ratings) + 0.45 × bowling (mean of the best five bowling ratings) + 0.10 × balance. It is shown on `/xi` and in the draft room once the XI is complete.

## Architecture

```
src/domain/        pure TypeScript game logic (no React): config, eligibility, draft, team validation,
                   rating model, 1v1 duel
src/data/          dataset indexing (pure)
src/server/        server-only dataset loading
src/persistence/   GameRepository: local (localStorage) and Supabase implementations
src/app/           routes: / (dashboard), /draft, /duel, /xi, /data; API: /api/pool
src/components/    UI (shadcn/ui + Tailwind, Framer Motion for the roll reveal)
scripts/data/      Python import pipeline
supabase/          migrations + reference-data seed
```

**Rating model:** batting and bowling indices are relative to each season's league averages, which keeps eras comparable. Small samples are shrunk toward career figures and then toward a below-average prior. The formulas are on the `/data` page. The model scores a league-average player 50; `src/domain/rating/display.ts` stretches ratings for the screen only (an average side shows about 70, an outstanding draft about 90), and 1v1 results use the underlying scores.

## Supabase (optional)

1. Create a project, then apply the migrations in `supabase/migrations/` (with `supabase db push` or the SQL editor).
2. Run `npm run data:build`, then load the reference data: `psql "$DATABASE_URL" -f supabase/seed_reference_data.sql`. Run psql from the repo root, because it uses `\copy` from `data/processed/seed/`.
3. Enable **Anonymous sign-ins** under Authentication.
4. Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

The database enforces the core rules itself:
- no duplicate player or position in a draft
- a selection's player must have played for the rolled team-season
- at most 4 overseas players
- at most 25 rolls and 2 rerolls per draft
- selections cannot be changed or deleted

Row-level security limits game data to its owner.

## Data, licensing and limitations

See [data/README.md](data/README.md) and `data/processed/validation_report.md`.

- Match data: [Cricsheet](https://cricsheet.org) (ODC-By 1.0). Names and some bowling styles: Wikidata (CC0).
- Gap-filling CSVs in `data/enrichment/` are maintainer-curated and **unverified**: 338 bowling types and 24 overseas overrides.
- 281 players have no international record in Cricsheet and are treated as uncapped, so they don't count toward the overseas limit. 31 regular bowlers still have an unknown bowling type, so they can only fill the generic Bowler slot.
- There are no player photos or team logos. Neutral monograms are used until licensed assets are available.
- The Supabase repository is covered by the migration tests but has not been run against a live project.

Draft XI is not affiliated with the IPL, BCCI or any franchise. Team names are used only to identify historical records.
