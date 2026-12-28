# Draft XI

**Build your XI. Chase the top rating.**

Draft XI is a strategy game about building a team from cricket history. It is not fantasy cricket. Pick a format (IPL, ODI, Test or T20) and name your team. Each ROLL draws an IPL franchise and season, or a country in the other formats, and you pick one player who played for them into one open position. Positions are never rolled and nothing can be replaced. Once all eleven positions are filled, your XI gets a final team rating out of 99, built from its batting, bowling and balance.

The **Versus** page (`/versus`) has three games for people sharing one device: the snake draft, Trump Cards and Noughts & Crosses.

## Quick start

```bash
npm install
npm run dev          # http://localhost:3000
```

No credentials are needed. Without Supabase variables, progress is saved in the browser (localStorage), and the header shows which storage is in use.

| Script | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js 16 (App Router, Turbopack, Cache Components) |
| `npm test` | Vitest: eligibility, draft rules, ratings, versus drafts, Trump Cards, Noughts & Crosses, persistence, SQL migrations (PGlite) |
| `npm run lint` / `typecheck` | ESLint / `tsc --noEmit` |
| `npm run data:fetch` | Download Cricsheet IPL + international archives, the people register, Wikidata names/styles and Wikipedia career totals into `data/raw/` |
| `npm run data:build` | Rebuild the IPL, ODI, Test and T20 datasets in `data/processed/`, their reports and Supabase seed CSVs |
| `npm run data:demo` | Rebuild the fictional demo dataset |

The data scripts need Python 3.10+ and only the standard library.

## Formats (`src/domain/config/formats.ts`)

| Format | A roll is | Players are rated on | Team limit |
| --- | --- | --- | --- |
| IPL | a franchise and a season | that season | 4 overseas |
| ODI, Test, T20 | a country (no year) | their whole career for that country | 3 from one country |

The eleven positions are the same everywhere. Eligibility thresholds and rating weights change with the format. A country that has given an XI three players is no longer rolled for it. The per-country limit is `maxPerTeam`; set it to `null` to remove it.

## Rules (configurable in `src/domain/config/game-config.ts` and `formats.ts`)

- **11 positions:** Opener ×2, Top-order, Middle-order, Finisher, All-rounder, Wicketkeeper, Fast ×2, Spinner, Bowler.
  - Eligibility comes from each player's historical role in the rolled season: batting positions, balls bowled per match, stumpings and bowling type. Small samples fall back to career figures.
- **Team:** exactly 11 players, at most 4 overseas (IPL) or 3 from one country (other formats), at least 1 wicketkeeper, at least 5 bowling options. A player can be picked only once, across all seasons.
- **ROLL:**
  - Draws a franchise, then a season, from team-seasons that have data. A new roll is not available until the pending one is resolved.
  - Each team gets 2 rerolls per draft (`maxRerolls`). A reroll swaps the pending franchise and season for a new one. It does not use up a roll, and it never brings back a team-season you rerolled away.
  - If no available player fits an open position, you may skip, and the reason is recorded. Voluntary skips and replacements are off.
  - There are at most 25 rolls. If they run out before the XI is complete, the draft is exhausted.
- **Versus snake draft (`/duel`):** 2 to 6 teams share one device and pick in snake order (for three teams: A, B, C, C, B, A, A, …).
  - Each turn is one ROLL for the team on the clock, which fills one of its own eleven positions under the rules above. Each team has its own 2 rerolls, and a reroll keeps the turn.
  - A player drafted by any team, in any season, is off the board for everyone.
  - Ratings can be hidden for the whole draft. They are revealed with the final standings.
  - When every XI is done, the highest team rating wins. Level ratings go to the higher total of player ratings, then a draw. A team that runs out of rolls forfeits and ranks below every complete XI.
  - Duels are saved in the browser's localStorage. Logic lives in `src/domain/duel/`.
- **Trump Cards (`/versus/trumps`):** 2 to 4 players. Each round deals everyone one career card, from the 200 most experienced players in the format.
  - The player on the call sees only their own card and names a stat. The best number wins a point: the highest, or the lowest for bowling average and economy. A shared best number scores nothing.
  - Players call in turn, 3 or 5 times each, and may call each stat once. The match ends early when a lead cannot be caught.
  - Level leaders play a Super Over of one more call each, up to 3 times, then it is a draw.
- **Noughts & Crosses (`/versus/noughts`):** 2 players and a 3×3 grid. Rows are teams; columns are career feats, or sometimes a second franchise in the IPL. Name a player who fits both to claim a square.
  - A wrong answer or a pass ends the turn. A player can be used once per match. Each side has one steal, an attempt at a square the other side holds.
  - Three in a row wins. If the grid fills up, or 6 turns in a row go unanswered, whoever holds more squares wins.
  - Every square has at least 6 possible answers. Feats cover the whole career in the format, for any team. If a player's record is too incomplete to check, the answer is refused without costing the turn.
- Settings for both are `TRUMPS` and `NOUGHTS` in `game-config.ts`, and the feats are in `src/domain/noughts/criteria.ts`. Matches are saved in the browser's localStorage.
- **Team rating:** 0.45 × batting (mean of the best seven batting ratings) + 0.45 × bowling (mean of the best five bowling ratings) + 0.10 × balance. While drafting, each open position counts as a weak stand-in (`openPositionScore`), so a good pick never lowers the rating; a complete XI has none. It is shown on `/xi` and in the draft room once the XI is complete.

## Architecture

```
src/domain/        pure TypeScript game logic (no React): config, eligibility, draft, team validation,
                   rating model, versus games (duel, trumps, noughts)
src/data/          dataset indexing (pure)
src/server/        server-only dataset loading
src/persistence/   GameRepository: local (localStorage) and Supabase implementations
src/app/           routes: / (dashboard), /draft, /draft/new, /versus, /duel, /xi, /data; API: /api/pool, /api/cards
src/components/    UI (shadcn/ui + Tailwind, Framer Motion for the roll reveal)
scripts/data/      Python import pipeline
supabase/          migrations + reference-data seed
```

**Rating model:** batting and bowling indices are relative to each season's league averages, which keeps eras comparable. Small samples are shrunk toward career figures and then toward a below-average prior. The formulas are on the `/data` page. The model scores a league-average player 50; `src/domain/rating/display.ts` stretches ratings for the screen only (an average side shows about 70, an outstanding draft about 90), and versus results use the underlying scores.

## Supabase (optional)

1. Create a project, then apply the migrations in `supabase/migrations/` (with `supabase db push` or the SQL editor).
2. Run `npm run data:build`, then load the reference data: `psql "$DATABASE_URL" -f supabase/seed_reference_data.sql`. Run psql from the repo root, because it uses `\copy` from `data/processed/seed/`.
3. Enable **Anonymous sign-ins** under Authentication.
4. Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

The database enforces the core rules itself:
- no duplicate player or position in a draft
- a selection's player must have played for the rolled team-season
- at most 4 overseas players in an IPL draft, and 3 from one country in the others
- at most 25 rolls and 2 rerolls per draft
- selections cannot be changed or deleted

Row-level security limits game data to its owner.

## Data, licensing and limitations

See [data/README.md](data/README.md) and `data/processed/validation_report.md`.

- Match data: [Cricsheet](https://cricsheet.org) (ODC-By 1.0). Some international career totals: [Wikipedia](https://en.wikipedia.org) (CC BY-SA 4.0), linked from each player's details. Names and some bowling styles: Wikidata (CC0).
- Gap-filling CSVs in `data/enrichment/` are maintainer-curated and **unverified**: 338 bowling types and 24 overseas overrides.
- 281 players have no international record in Cricsheet and are treated as uncapped, so they don't count toward the overseas limit. 31 regular bowlers still have an unknown bowling type, so they can only fill the generic Bowler slot.
- ODI, Test and T20 pools cover India, Australia, England, Pakistan, South Africa, New Zealand, Sri Lanka, West Indies, Bangladesh and Zimbabwe, plus Ireland outside Tests. Cricsheet has no Afghanistan matches. Its records start in 2001 (Tests), 2002 (ODIs) and 2005 (T20Is) and miss many matches before about 2006. Where a player's Wikipedia infobox counts more matches, its career totals are used. Strike rate, fours and sixes are blank when under 90% of a career has ball-by-ball data. Players who retired before the records begin are not included.
- 338 international bowling types in `data/enrichment/international_bowling_types.csv` were filled in by an AI model and are **unverified**.
- There are no player photos or team logos. Neutral monograms are used until licensed assets are available.
- The Supabase repository is covered by the migration tests but has not been run against a live project.

Draft XI is not affiliated with the IPL, BCCI or any franchise. Team names are used only to identify historical records.
