import { roleProfile } from "@/domain/eligibility/eligibility";
import type { SeasonPlayer } from "@/domain/types";
import { num } from "./format";

/** The one number a player is known by in this record, and a line about how they got it. */
export function playerLine(sp: SeasonPlayer): { value: string; unit: string; note: string } {
  const { bat, bowl, matches } = sp.season;
  const role = roleProfile(sp).primaryRole;
  const bowls = bowl.balls > 0 && (role === "Bowler" || (role === "All-rounder" && bowl.wkts * 20 >= (bat.runs ?? 0)));
  const parts = bowls
    ? [bat.runs !== null && bat.runs >= 100 && `${num(bat.runs)} runs`, bowl.econ !== null && `economy ${num(bowl.econ, 1)}`]
    : [bat.avg !== null && `average ${num(bat.avg, 1)}`, bat.sr !== null && `strike rate ${num(bat.sr)}`];
  const text = parts.filter(Boolean).join(", ") || `${matches} ${matches === 1 ? "match" : "matches"}`;
  const [value, unit] = bowls ? [num(bowl.wkts), bowl.wkts === 1 ? "wicket" : "wickets"] : [num(bat.runs), bat.runs === 1 ? "run" : "runs"];
  return { value, unit, note: text[0].toUpperCase() + text.slice(1) };
}
