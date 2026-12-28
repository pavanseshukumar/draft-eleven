/**
 * Career cards: one player's whole record in one format, trimmed to what the versus games
 * (Trump Cards, Noughts & Crosses) need. Built from the datasets by `src/data/stat-cards.ts`.
 */
export interface StatCard {
  /** Player id. Somebody who played for two countries has a card for each, with the same id. */
  id: string;
  name: string;
  /** The scorecard name when it differs from `name`, so both can be searched. */
  alias: string | null;
  /** Franchise ids (IPL) or the one country. */
  teams: string[];
  /** For display: "CSK, RPS" or "India". */
  teamsLabel: string;
  from: number;
  to: number;
  matches: number;
  /** At least this many, when totals come from a source that does not count innings. */
  innings: number;
  runs: number;
  /** Faced in matches recorded ball by ball. */
  ballsFaced: number;
  highScore: number | null;
  highScoreNotOut: boolean | null;
  batAverage: number | null;
  strikeRate: number | null;
  hundreds: number;
  /** Null when too much of the career has no ball-by-ball record. */
  sixes: number | null;
  /** Sixes in the recorded matches: a minimum when `sixes` is null. */
  sixesRecorded: number;
  wickets: number;
  ballsBowled: number;
  bowlAverage: number | null;
  economy: number | null;
  fiveWickets: number;
  catches: number;
  stumpings: number;
}

export interface CardTeam {
  id: string;
  short: string;
  name: string;
  primary: string;
  secondary: string;
}

/** Everything the versus games need to know about one format. */
export interface CardSet {
  cards: StatCard[];
  teams: CardTeam[];
}

export const yearsLabel = (c: Pick<StatCard, "from" | "to">) => (c.from === c.to ? String(c.from) : `${c.from}–${c.to}`);

/** Lower case with accents and punctuation removed, for name searches. */
export const searchable = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’.]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** One searchable person: all the cards that share a player id. */
export interface CardPlayer {
  id: string;
  name: string;
  /** Years active, set only when two players share a name. */
  hint: string | null;
  cards: StatCard[];
}

export function groupPlayers(cards: StatCard[]): CardPlayer[] {
  const byId = new Map<string, StatCard[]>();
  for (const c of cards) byId.set(c.id, [...(byId.get(c.id) ?? []), c]);
  const nameCount = new Map<string, number>();
  for (const [c] of byId.values()) nameCount.set(c.name, (nameCount.get(c.name) ?? 0) + 1);
  return [...byId.values()].map((own) => ({
    id: own[0].id,
    name: own[0].name,
    hint:
      nameCount.get(own[0].name)! > 1
        ? yearsLabel({ from: Math.min(...own.map((c) => c.from)), to: Math.max(...own.map((c) => c.to)) })
        : null,
    cards: own,
  }));
}

/** Players whose name has a word starting with every word typed. Alphabetical, so the order gives nothing away. */
export function searchPlayers(players: CardPlayer[], query: string, limit = 8): CardPlayer[] {
  const typed = searchable(query);
  if (typed.length < 2) return [];
  const words = typed.split(" ");
  const matches = players.filter((p) =>
    [p.name, p.cards[0].alias].some((n) => {
      if (!n) return false;
      const parts = searchable(n).split(" ");
      return words.every((w) => parts.some((part) => part.startsWith(w)));
    }),
  );
  return matches.sort((a, b) => a.name.localeCompare(b.name)).slice(0, limit);
}
