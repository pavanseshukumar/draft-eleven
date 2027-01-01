# Gully Club

Games to play with friends, built on real records. Seven are about cricket and one about wrestling, for 2 to 6 people:

- **Draft XI:** roll a team, pick a player who was in it, and build the strongest XI.
- **Auction Room:** bid against each other for a squad of 15, then pick your strongest XI from it. Party only.
- **Who Am I?:** clues about a mystery player appear one by one. Buzz first and name them. Party only.
- **Trump Cards:** call your card's best number. The top number wins the point.
- **Noughts & Crosses:** name a player who fits the row and the column.
- **Card Clash:** hold a hand of players and choose which one to play each round.
- **Jersey Number:** see a country and a shirt number. Buzz first and say who wore it. Party only.
- **Ring Clash:** Card Clash with wrestling legends.

The cricket games can be played in IPL, ODI, Test or T20 records, except Jersey Number, which is ODI or T20. The ones that aren't party only can be played in two ways:

- **Pass & Play:** one phone goes round the group.
- **Party:** a phone each. One person opens a room and the others join with a link or a 5-letter code.

Everyone signs in first, with Google or with an email and password. Finished matches are kept in each account's history.

## Quick start

```bash
npm install
npm run dev          # http://localhost:3000
```

Sign-in, party rooms and history need a Firebase project; see [Set up Firebase](#set-up-firebase). Until it is set up, the app opens on a page that says sign-in isn't ready.

| Script | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js 16 (App Router, Turbopack, Cache Components) |
| `npm test` | Vitest: eligibility, draft rules, ratings, the games, party rooms, match results, sign-in tokens |
| `npm run lint` / `typecheck` | ESLint / `tsc --noEmit` |
| `npm run data:fetch` | Download Cricsheet IPL + international archives, the people register, Wikidata names/styles, Wikipedia career totals and championship lists into `data/raw/` |
| `npm run data:build` | Rebuild the IPL, ODI, Test and T20 datasets, shirt numbers and wrestlers in `data/processed/`, and their reports |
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
- **Draft XI:** 2 to 6 players pick in snake order (for three teams: A, B, C, C, B, A, A, …).
  - Each turn is one ROLL for the team on the clock, which fills one of its own eleven positions under the rules above. Each team has its own 2 rerolls, and a reroll keeps the turn.
  - A player drafted by any team, in any season, is off the board for everyone.
  - Ratings can be hidden for the whole draft. They are revealed with the final standings.
  - When every XI is done, the highest team rating wins. Level ratings go to the higher total of player ratings, then a draw. A team that runs out of rolls forfeits and ranks below every complete XI.
  - Logic lives in `src/domain/duel/`.
- **Trump Cards:** 2 to 4 players. Each round deals everyone one career card, from the 200 most experienced players in the format.
  - The player on the call sees only their own card and names a stat. The best number wins a point: the highest, or the lowest for bowling average and economy. A shared best number scores nothing.
  - Players call in turn, 3, 5, 7 or 9 times each, or any number from 1 to 12. A stat can be called again only after all the others on the caller's card. The match ends early when a lead cannot be caught.
  - Level leaders play a Super Over of one more call each, up to 3 times, then it is a draw.
- **Noughts & Crosses:** 2 players and a 3×3 grid. Rows are teams; columns are career feats, or sometimes a second franchise in the IPL. Name a player who fits both to claim a square.
  - A wrong answer or a pass ends the turn. A player can be used once per match. Each side has one steal, an attempt at a square the other side holds.
  - Three in a row wins. If the grid fills up, or 6 turns in a row go unanswered, whoever holds more squares wins.
  - Every square has at least 6 possible answers. Feats cover the whole career in the format, for any team. If a player's record is too incomplete to check, the answer is refused without costing the turn.
- **Card Clash:** 2 to 6 players, each dealt 7, 9 or 11 of the Trump Cards, or any number from 7 to 20 (`CLASH`).
  - Everyone plays a card at the same time, in any order, and whoever leads also names a stat, which stays secret. Once every card is down, the cards and the stat are shown together. On one phone, it goes round instead. The best number wins the round, and a shared one wins nothing.
  - The lead moves on one player each round. Stats can be repeated; a card is played only once.
  - Most rounds won wins. Level leaders get new cards and lead once each in a Super Over, up to 3 times.
  - In a party, one clock runs for the whole round: 20, 30, 45 or 60 seconds (`roundSeconds`). It doesn't wait for people who are away. A card picked before time runs out is played. If none was, the server plays a strong one without using the secret stat. The stat is hidden on screen but is in the room's log, as the deal is.
  - Logic lives in `src/domain/clash/`.
- **Ring Clash:** the rules and code of Card Clash, with 147 wrestlers of all eras (`src/domain/ring/`) and ten numbers of their own (`RING_STATS`).
  - 7 to 14 cards each (`maxRingHand`). It has no formats, and its tie-break is called sudden death. A session with `deckOf: "wrestlers"` is one of these.
  - Names and facts only: no logos, photos or win-loss records. Which titles count is in `data/processed/wrestlers_report.md`.
- **The toss:** in every game where someone goes first, a toss decides who, and every phone shows it for 4 seconds (`PARTY.tossSeconds`) before the first clock starts. Nobody starts twice in a row in a room, or when a match on one phone is played again.
- **Auction Room:** 2 to 6 players with 100 crore each. Players come up one at a time and everyone bids at once, from 25 lakh and in steps of 25 lakh (`basePrice` and `bidStep`, in crores).
  - The highest bid wins when the time runs out. A bid leaves at least 6 seconds to answer it, and one already on its way when the clock stops still counts (`graceMs`). A lot ends early when nobody could or would bid higher.
  - Each side buys 15 players (`squadSize`). They go into an XI, under the same positions and team limits as a draft, or onto the bench, which has no limits. Their owner can drag them to another place, or on and off the bench, at any time. Once they have, a purchase moves nobody: the new player takes an open place, or goes to the bench. A bid must leave 25 lakh for every place in the squad, and a player who would make a full XI impossible can't be bought.
  - Each lot fits a place that somebody needs. A player nobody bids for goes unsold and does not come up again; nobody is ever given one. The buying ends when everyone still in the room has a full squad, or when no player is left that they can use.
  - Then everyone has 90 seconds (`chooseSeconds`) to pick the final XI. It ends early when all have confirmed, and gaps are filled from the bench. Ratings are hidden until the result. The best team rating wins, as in Draft XI, and an XI with gaps cannot win. The server draws the lots in `src/server/lots.ts`.
- **Who Am I?:** 2 to 6 players, and 5, 10 or 15 mystery players from the 150 with the most matches in the format.
  - Six clues go from vague to obvious. The first to buzz stops them and has 15 seconds to answer: 6 points on the first clue, down to 1 on the last. A wrong answer, or none, puts them out until the next player.
  - The first buzz to reach the server wins. Clues come from the records in `src/data/mysteries.ts`.
  - Phones can read a room's log, so the answer is written there encrypted and each clue only when it is due (`src/server/seal.ts`).
- **Jersey Number:** the rules and code of Who Am I?, in ODIs and T20Is. The first clue is the country and the number, drawn on a shirt, and the rest are about the player.
  - Shirts belong to the 150 with the most matches whose number is known. Anyone in the data who wore that number for that country is a right answer, and a match never shows the same shirt twice.
- Settings for these are `AUCTION`, `WHOAMI`, `TRUMPS` and `NOUGHTS` in `game-config.ts`, and the feats are in `src/domain/noughts/criteria.ts`.
- **Team rating:** 0.45 × batting (mean of the best seven batting ratings) + 0.45 × bowling (mean of the best five bowling ratings) + 0.10 × balance. While drafting, each open position counts as a weak stand-in (`openPositionScore`), so a good pick never lowers the rating; a complete XI has none.

## Architecture

```
src/domain/        pure TypeScript game logic (no React): config, eligibility, draft, team validation, ratings,
                   the games (duel, auction, whoami, trumps, noughts, clash, ring), match results (match) and rooms (party)
src/data/          dataset indexing (pure)
src/server/        server-only: dataset loading, sign-in checks, party rooms, Firebase access
src/persistence/   what the browser keeps (matches in progress, last room), history and calls to the party API
src/app/           routes: / (play), /play/{draft,auction,whoami,trumps,noughts,clash,jersey,ring}, /party/[code], /history, /account, /data
                   API: /api/pool, /api/cards, /api/party
src/components/    UI (Tailwind, Radix primitives). The design system is described in DESIGN.md
scripts/data/      Python import pipeline
```

**Rating model:** batting and bowling indices are relative to each season's league averages, which keeps eras comparable. Small samples are shrunk toward career figures and then toward a below-average prior. The formulas are on the `/data` page. The model scores a league-average player 50; `src/domain/rating/display.ts` stretches ratings for the screen only (an average side shows about 70, an outstanding draft about 90), and results use the underlying scores.

## Set up Firebase

The free plan is enough.

1. In the [Firebase console](https://console.firebase.google.com), create a project and a Realtime Database.
2. Under Authentication, Sign-in method, turn on **Google** and **Email/Password**.
3. Under Realtime Database, Rules, paste [`database.rules.json`](database.rules.json) and publish.
4. Under Project settings, General, Your apps, add a **Web app**. Its `apiKey`, `authDomain`, `projectId` and `databaseURL` are public and go in the four `NEXT_PUBLIC_FIREBASE_…` variables.
5. Under Project settings, Service accounts, generate a private key. Keep the file **outside this folder**: it gives full access to the database.
6. Copy `.env.example` to `.env.local` and fill it in. `FIREBASE_KEY_FILE` is the full path to the key file, in quotes if it contains spaces.

On a host such as Netlify, set the four public variables plus `FIREBASE_CLIENT_EMAIL` and `FIREBASE_PRIVATE_KEY`, and mark the private key as secret. Add the site's domain under Authentication, Settings, Authorized domains, then redeploy.

## How accounts, rooms and history work

- The browser signs in with Firebase and sends its ID token with every party request. `src/server/auth.ts` checks the token's signature, project and expiry. A player's seat is their account, so a refresh or a second device keeps it.
- A sign-in lasts until the player signs out. It is kept in local storage rather than Firebase's default, IndexedDB, because a sleeping tab can lock that, and Firebase then shows the sign-in page to someone who is signed in.
- A room is a numbered list of entries in `rooms/<code>/log` that is only ever added to. Phones listen to it and replay it with the rules in `src/domain/party/`.
- Phones never write to a room. They ask `/api/party`, which checks the move against the rules, draws the rolls and deals, and writes the next entry. The write only succeeds if that number is still free, so two simultaneous taps can't both count.
- Between matches the host can change the game, format, turn time and other options. The room, its code and everyone in it stay, as long as the new game has enough places.
- The clock waits 3 seconds at each handover, so the next player doesn't pay for the time their turn takes to reach them. It also stops for 3 seconds per roll. Both are in `PARTY` in `src/domain/config/game-config.ts`.
- Anyone playing Draft XI can pause it, and anyone can resume it. The turn keeps the time it had left, nothing is played for anybody, and the players on offer are hidden until it resumes.
- The host can end any party match early, from the menu. Everyone goes back to the lobby, and nothing is added to anybody's history. On a shared phone, anyone holding it can.
- **Reactions:** anyone in a room can send one of six emoji (`src/domain/party/reactions.ts`). They go through the server to `rooms/<code>/reactions/<uid>`, where each replaces the person's last one. They are not in the room's log, so they never hold up a move.
- **Sounds** are made with Web Audio in `src/lib/sound.ts`, from what changed in the match (`src/domain/match/sounds.ts`), in parties and on a shared phone. There are no audio files. The switch is in the match menu and is kept per device. Browsers allow sound only after the first tap.
- Every move goes from the phone to the server, on to the database, and from there to the other phones. Handovers are quickest when the server's functions and the database are in the same region, close to the players. A database's location can't be changed after it is created.
- When a turn's time runs out, the server plays the turn and marks that player as away. Away players get 5 seconds per turn until they come back.
- Rooms are deleted two calendar days after they were opened, when someone next opens a room.
- Matches are saved under `users/<uid>/history`, which only that account can read. The server writes party matches for every player. A Pass & Play match is written by the phone it was played on, and waits there if the connection is down.
- Deleting an account deletes its history.

## Installing it as an app

`src/app/manifest.ts` makes the site installable. The Install button is on the home page and the account page (`src/components/layout/install-button.tsx`). Chrome, Edge and Samsung Internet ask by themselves; on iPhones and in other Android browsers it explains which menu to use. It is hidden once the app is installed, and where the browser can't install. There is no service worker, so the app needs a connection. The icons in `public/icons` and `src/app/apple-icon.png` are drawn from `src/app/icon.svg`.

## Data, licensing and limitations

See [data/README.md](data/README.md) and `data/processed/validation_report.md`.

- Match data: [Cricsheet](https://cricsheet.org) (ODC-By 1.0). Some international career totals: [Wikipedia](https://en.wikipedia.org) (CC BY-SA 4.0), linked from each player's details. Names and some bowling styles: Wikidata (CC0).
- Gap-filling CSVs in `data/enrichment/` are maintainer-curated and **unverified**: 338 bowling types and 24 overseas overrides.
- 281 players have no international record in Cricsheet and are treated as uncapped, so they don't count toward the overseas limit. 31 regular bowlers still have an unknown bowling type, so they can only fill the generic Bowler slot.
- ODI, Test and T20 pools cover India, Australia, England, Pakistan, South Africa, New Zealand, Sri Lanka, West Indies, Bangladesh and Zimbabwe, plus Ireland outside Tests. Cricsheet has no Afghanistan matches. Its records start in 2001 (Tests), 2002 (ODIs) and 2005 (T20Is) and miss many matches before about 2006. Where a player's Wikipedia infobox counts more matches, its career totals are used. Strike rate, fours and sixes are blank when under 90% of a career has ball-by-ball data. Players who retired before the records begin are not included.
- 338 international bowling types in `data/enrichment/international_bowling_types.csv` were filled in by an AI model and are **unverified**.
- There are no player photos or team logos. Neutral monograms are used until licensed assets are available.
- A room is readable by anyone who is signed in and knows its code, including the names the players typed.

Gully Club is not affiliated with the IPL, BCCI or any franchise. Team names are used only to identify historical records.
