/** The cards of Ring Clash, which is Card Clash with wrestlers. Made by `scripts/data/build_wrestlers.py`. */
import wrestlers from "../../../data/processed/wrestlers.json";

export interface Wrestler {
  id: string;
  /** The ring name they are best known by. */
  name: string;
  /** Billed, in inches. */
  height: number;
  /** Billed, in pounds. Null when their article gives none. */
  weight: number | null;
  /** The year of their first match anywhere. */
  debut: number;
  /** Reigns. Which championships count is in `data/processed/wrestlers_report.md`. */
  world: number;
  worldDays: number;
  intercontinental: number;
  unitedStates: number;
  tag: number;
  rumble: number;
}

/** Few enough to be part of the app, so a room never has to load them. */
export const WRESTLERS: readonly Wrestler[] = wrestlers;
