import { ELIGIBILITY, RULES } from "./game-config";

/**
 * Draft formats. The IPL is drafted by franchise and season. The international formats are
 * drafted by country only: each player has one record per country, covering their whole career.
 */
export type Format = "ipl" | "odi" | "test" | "t20";

type Widen<T> = { [K in keyof T]: T[K] extends number ? number : T[K] };
export type EligibilityRules = Widen<typeof ELIGIBILITY>;

export interface FormatConfig {
  id: Format;
  /** Short name, e.g. on the format picker. */
  label: string;
  /** Used in sentences: "in ODIs". */
  plural: string;
  careerLabel: string;
  tagline: string;
  /** False when a roll is a country alone and records cover whole careers. */
  hasSeasons: boolean;
  /** Overseas players allowed in an XI, or null when the rule does not apply. */
  maxOverseas: number | null;
  /** Players allowed from one country, or null for no limit. A country at the limit is no longer rolled. */
  maxPerTeam: number | null;
  eligibility: EligibilityRules;
}

const COUNTRY_RULES = { hasSeasons: false, maxOverseas: null, maxPerTeam: 3 } as const;

export const FORMATS: Record<Format, FormatConfig> = {
  ipl: {
    id: "ipl",
    label: "IPL",
    plural: "the IPL",
    careerLabel: "IPL career",
    tagline: "Roll a franchise and a season. Players are rated on that year.",
    hasSeasons: true,
    maxOverseas: RULES.maxOverseas,
    maxPerTeam: null,
    eligibility: ELIGIBILITY,
  },
  odi: {
    id: "odi",
    label: "ODI",
    plural: "ODIs",
    careerLabel: "ODI career",
    tagline: "Roll a country. Players are rated on their whole ODI career.",
    ...COUNTRY_RULES,
    eligibility: {
      ...ELIGIBILITY,
      finisherMinStrikeRate: 85,
      finisherMinBalls: 100,
      bowlerBallsPerMatch: 30,
      allRounderBallsPerMatch: 18,
      allRounderMinBallsPerInnings: 12,
      bowlingOptionBallsPerMatch: 18,
    },
  },
  test: {
    id: "test",
    label: "Test",
    plural: "Tests",
    careerLabel: "Test career",
    tagline: "Roll a country. Players are rated on their whole Test career.",
    ...COUNTRY_RULES,
    eligibility: {
      ...ELIGIBILITY,
      finisherMinStrikeRate: 50,
      finisherMinBalls: 200,
      bowlerBallsPerMatch: 90,
      allRounderBallsPerMatch: 48,
      allRounderMinBallsPerInnings: 20,
      bowlingOptionBallsPerMatch: 48,
    },
  },
  t20: {
    id: "t20",
    label: "T20",
    plural: "T20Is",
    careerLabel: "T20I career",
    tagline: "Roll a country. Players are rated on their whole T20 international career.",
    ...COUNTRY_RULES,
    eligibility: { ...ELIGIBILITY, finisherMinStrikeRate: 125 },
  },
};

export const FORMAT_IDS = Object.keys(FORMATS) as Format[];

export const isFormat = (x: unknown): x is Format => typeof x === "string" && Object.hasOwn(FORMATS, x);

/** Games and players saved before formats existed are IPL. */
export const formatOf = (x: { format?: Format } | null | undefined): FormatConfig => FORMATS[x?.format ?? "ipl"];
