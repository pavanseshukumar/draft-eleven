import { roleProfile } from "@/domain/eligibility/eligibility";
import { formatOf } from "@/domain/config/formats";
import type { SeasonPlayer } from "@/domain/types";
import { num } from "./format";

/** The job a player did in this record, in a word or two. */
export function roleLabel(sp: SeasonPlayer): string {
  const p = roleProfile(sp);
  const { eligibility } = formatOf(sp);
  switch (p.primaryRole) {
    case "Wicketkeeper-Batter":
      return "Keeper";
    case "All-rounder":
      return p.bowlingType === "pace" ? "Pace all-rounder" : p.bowlingType === "spin" ? "Spin all-rounder" : "All-rounder";
    case "Bowler":
      return p.bowlingType === "pace" ? "Fast bowler" : p.bowlingType === "spin" ? "Spinner" : "Bowler";
    case "Batter":
      if (p.openerShare >= eligibility.openerShare) return "Opener";
      if (p.topOrderShare >= eligibility.topOrderShare) return "Top order";
      if (p.middleOrderShare >= eligibility.middleOrderShare) return "Middle order";
      return p.finisherShare >= eligibility.finisherShare ? "Lower order" : "Batter";
  }
}

/** A name for a narrow tile: long ones keep the surname and shorten the first name to its initial. "AB" and "KL" are initials already. */
export function tileName(name: string, room = 15): string {
  const [first, ...rest] = name.split(" ");
  return name.length <= room || rest.length === 0 || first === first.toUpperCase() ? name : `${[...first][0]} ${rest.join(" ")}`;
}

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
