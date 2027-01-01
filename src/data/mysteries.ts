import { yearsLabel, type StatCard } from "@/domain/cards/cards";
import { FORMATS, type Format } from "@/domain/config/formats";
import { ELIGIBILITY, WHOAMI } from "@/domain/config/game-config";
import { CAREER_SEASON, recordedPart, type Dataset, type StatLine } from "@/domain/types";
import { list } from "@/domain/match/match";
import type { Mystery, Shirt } from "@/domain/whoami/whoami";
import { highScore, num, pluralize } from "@/lib/format";
import { buildCardSet } from "./stat-cards";

export interface MysteryPlayer extends Mystery {
  /** From vague to obvious. Always `WHOAMI.clues` of them. */
  clues: string[];
  /** Jersey Number only. */
  shirt?: Shirt;
  /** Ids of others who wore the same number for the same country, so naming them is right too. */
  alsoRight?: string[];
}

const share = (pos: number[], from: number, to: number) => {
  const total = pos.reduce((a, b) => a + b, 0);
  return total ? pos.slice(from - 1, to).reduce((a, b) => a + b, 0) / total : 0;
};

/** "M. S. D." from "MS Dhoni": capitals written together are initials already. */
export const initials = (name: string) =>
  name
    .split(/[\s-]+/)
    .flatMap((word) => (word.length <= 3 && word === word.toUpperCase() ? [...word] : [word[0].toUpperCase()]))
    .map((c) => `${c}.`)
    .join(" ");

const isBowler = (c: StatCard) => c.wickets * 20 > c.runs;

function role(card: StatCard, keeper: boolean, type: "pace" | "spin" | null, line: StatLine): string {
  const bowls = card.ballsBowled / card.matches >= ELIGIBILITY.allRounderBallsPerMatch;
  const kind = type === "pace" ? "fast bowler" : type === "spin" ? "spinner" : "bowler";
  if (keeper) return "I'm a wicketkeeper.";
  // Bowlers who average 20 with the bat are more than bowlers.
  if (isBowler(card) && !(bowls && (card.batAverage ?? 0) >= 20)) return `I'm a ${kind}.`;
  if (bowls && (isBowler(card) || card.wickets * 60 > card.runs)) return `I'm an all-rounder${type ? ` who bowls ${type}` : ""}.`;
  const { pos } = recordedPart(line).bat;
  if (share(pos, 1, 2) >= 0.5) return "I'm an opening batter.";
  return share(pos, 1, 4) >= 0.5 ? "I'm a top-order batter." : "I'm a middle-order batter.";
}

function figures(c: StatCard): [string, string] {
  if (isBowler(c)) {
    return [
      `I took ${pluralize(c.wickets, "wicket")}${c.bowlAverage === null ? "" : ` at an average of ${num(c.bowlAverage, 1)}`}.`,
      [c.economy !== null && `My economy rate is ${num(c.economy, 2)}`, c.fiveWickets > 0 ? `I took five in an innings ${c.fiveWickets === 1 ? "once" : `${c.fiveWickets} times`}` : `I held ${pluralize(c.catches, "catch", "catches")}`].filter(Boolean).join(", and ") + ".",
    ];
  }
  return [
    `I made ${num(c.runs)} runs${c.batAverage === null ? "" : ` at an average of ${num(c.batAverage, 1)}`}.`,
    [c.highScore !== null && `My highest score is ${highScore(c.highScore, false)}${c.highScoreNotOut ? " not out" : ""}`, c.hundreds > 0 ? `I made ${pluralize(c.hundreds, "hundred")}` : `I never made a hundred`].filter(Boolean).join(", and ") + ".",
  ];
}

/** What they did, and when they played. */
const roleAndYears = (card: StatCard, player: Dataset["players"][number], line: StatLine) => [
  role(card, player.wicketkeeper, player.bowlingType, line),
  `I played ${pluralize(card.matches, "match", "matches")}, ${card.from === card.to ? `in ${card.from}` : `from ${card.from} to ${card.to}`}.`,
];

/** Shirts of the best known players in an international format. `numbers` has what each player wore, the latest first. */
export function buildShirts(dataset: Dataset, format: Format, numbers: Record<string, number[]>): MysteryPlayer[] {
  const players = new Map(dataset.players.map((p) => [p.id, p]));
  const careers = new Map(dataset.playerSeasons.map((s) => [s.playerId, s]));
  const cards = buildCardSet(dataset).cards.filter((c) => numbers[c.id]);
  return cards
    .toSorted((a, b) => b.matches - a.matches)
    .slice(0, WHOAMI.poolSize)
    .map((card) => {
      const [number] = numbers[card.id];
      const team = card.teamsLabel;
      const others = cards.filter((c) => c.id !== card.id && c.teams[0] === card.teams[0] && numbers[c.id].includes(number)).sort((a, b) => b.matches - a.matches);
      const [main, extra] = figures(card);
      return {
        playerId: card.id,
        name: card.name,
        line: `${team}, ${yearsLabel(card)}${others.length > 0 ? `. ${list(others.map((c) => c.name))} wore it too` : ""}`,
        shirt: { team, number },
        alsoRight: others.map((c) => c.id),
        clues: [`I wore number ${number} for ${team} in ${FORMATS[format].plural}.`, ...roleAndYears(card, players.get(card.id)!, careers.get(card.id)!), main, extra, `My initials are ${initials(card.name)}`],
      };
    });
}

/** The best known players of a format, with their clues. */
export function buildMysteries(dataset: Dataset, format: Format): MysteryPlayer[] {
  const players = new Map(dataset.players.map((p) => [p.id, p]));
  const careers = new Map(dataset.playerSeasons.filter((s) => s.season === CAREER_SEASON).map((s) => [`${s.playerId}:${s.franchiseId}`, s]));
  // Somebody who played for two countries is asked about as a player of the one they played for most.
  const known = new Set<string>();
  return buildCardSet(dataset)
    .cards.toSorted((a, b) => b.matches - a.matches)
    .filter((c) => !known.has(c.id) && known.add(c.id))
    .slice(0, WHOAMI.poolSize)
    .map((card) => {
      const player = players.get(card.id)!;
      const line: StatLine = player.career ?? careers.get(`${card.id}:${card.teams[0]}`)!;
      const [main, extra] = figures(card);
      const first = roleAndYears(card, player, line);
      const last = `My initials are ${initials(card.name)}`;
      const clues =
        format === "ipl"
          ? [
              ...first,
              main,
              player.country ? `I'm from ${player.country}. ${extra}` : extra,
              card.teams.length === 1 ? `I only ever played for ${card.teamsLabel}.` : `I played for ${card.teamsLabel}.`,
              last,
            ]
          : [...first, main, extra, `I played for ${card.teamsLabel}.`, last];
      return { playerId: card.id, name: card.name, line: `${card.teamsLabel}, ${yearsLabel(card)}`, clues };
    });
}
