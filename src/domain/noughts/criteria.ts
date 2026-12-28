/** Row and column headings for Noughts & Crosses: teams, and career feats per format. */
import type { CardTeam, StatCard } from "../cards/cards";
import type { Format } from "../config/formats";

/** Saved with the match, so only plain data. `id` finds the test for a feat. */
export type Criterion =
  | { kind: "team"; id: string; label: string; short: string; primary: string; secondary: string }
  | { kind: "feat"; id: string; label: string };

interface Feat {
  id: string;
  label: string;
  /** A grid takes at most one feat per group, so its columns ask for different kinds of player. */
  group: "runs" | "hundreds" | "hitting" | "wickets" | "hauls" | "all-round" | "fielding" | "longevity";
  /** Null when the data cannot say either way. */
  test: (c: StatCard) => boolean | null;
}

const runs = (n: number): Feat => ({ id: `runs-${n}`, label: `${n.toLocaleString("en-IN")}+ runs`, group: "runs", test: (c) => c.runs >= n });
const wickets = (n: number): Feat => ({ id: `wickets-${n}`, label: `${n}+ wickets`, group: "wickets", test: (c) => c.wickets >= n });
const matches = (n: number): Feat => ({ id: `matches-${n}`, label: `${n}+ matches`, group: "longevity", test: (c) => c.matches >= n });
const sixes = (n: number): Feat => ({ id: `sixes-${n}`, label: `${n}+ sixes`, group: "hitting", test: (c) => c.sixesRecorded >= n || (c.sixes === null ? null : c.sixes >= n) });
const catches = (n: number): Feat => ({ id: `catches-${n}`, label: `${n}+ catches`, group: "fielding", test: (c) => c.catches >= n });
const hundreds = (n: number): Feat => ({
  id: `hundreds-${n}`,
  label: n === 1 ? "Scored a hundred" : `${n}+ hundreds`,
  group: "hundreds",
  test: (c) => c.hundreds >= n,
});
const strikeRate = (sr: number, balls: number): Feat => ({
  id: `strike-rate-${sr}`,
  label: `Strike rate ${sr}+ (min ${balls} balls)`,
  group: "hitting",
  test: (c) => (c.strikeRate === null && c.runs > 0 ? null : c.ballsFaced >= balls && c.strikeRate !== null && c.strikeRate >= sr),
});
const average = (avg: number, innings: number): Feat => ({
  id: `average-${avg}`,
  label: `Batting average ${avg}+ (min ${innings} inns)`,
  group: "runs",
  test: (c) => c.innings >= innings && c.batAverage !== null && c.batAverage >= avg,
});
const allRound = (r: number, w: number): Feat => ({
  id: `all-round-${r}-${w}`,
  label: `${r.toLocaleString("en-IN")}+ runs and ${w}+ wickets`,
  group: "all-round",
  test: (c) => c.runs >= r && c.wickets >= w,
});
const FIVE_FOR: Feat = { id: "five-for", label: "Took a five-wicket haul", group: "hauls", test: (c) => c.fiveWickets > 0 };
const STUMPING: Feat = { id: "stumping", label: "Made a stumping", group: "fielding", test: (c) => c.stumpings > 0 };
const DOUBLE: Feat = { id: "double-hundred", label: "Scored a double hundred", group: "hundreds", test: (c) => (c.highScore ?? 0) >= 200 };

export const FEATS: Record<Format, readonly Feat[]> = {
  ipl: [runs(1000), runs(2500), hundreds(1), sixes(50), sixes(100), strikeRate(140, 500), wickets(50), wickets(100), FIVE_FOR, allRound(500, 25), catches(40), STUMPING, matches(100)],
  odi: [runs(3000), average(40, 20), hundreds(1), hundreds(5), sixes(50), wickets(50), wickets(100), FIVE_FOR, allRound(1000, 50), catches(50), STUMPING, matches(100)],
  t20: [runs(500), runs(1000), hundreds(1), sixes(50), strikeRate(140, 200), wickets(25), wickets(50), FIVE_FOR, allRound(300, 20), catches(25), STUMPING, matches(50)],
  test: [runs(2000), average(40, 20), hundreds(1), hundreds(5), DOUBLE, sixes(25), wickets(50), wickets(100), FIVE_FOR, allRound(1000, 50), catches(50), STUMPING, matches(50)],
};

export const featCriterion = ({ id, label }: Feat): Criterion => ({ kind: "feat", id, label });

export const teamCriterion = (t: CardTeam): Criterion => ({
  kind: "team",
  id: t.id,
  label: t.name,
  short: t.short,
  primary: t.primary,
  secondary: t.secondary,
});

/** True or false, or null when this player's record is too incomplete to tell. */
export function check(card: StatCard, criterion: Criterion, format: Format): boolean | null {
  if (criterion.kind === "team") return card.teams.includes(criterion.id);
  const feat = FEATS[format].find((f) => f.id === criterion.id);
  return feat ? feat.test(card) : false;
}

export const meets = (card: StatCard, criterion: Criterion, format: Format): boolean => check(card, criterion, format) === true;
