import { roundShown } from "../clash/clash";
import { currentRound } from "../trumps/trumps";
import { whoRound } from "../whoami/whoami";
import type { Match } from "./match";

/** Something in a match that is worth hearing. */
export type MatchSound = "start" | "finish" | "pick" | "flip" | "right" | "wrong" | "clue" | "buzz" | "bid" | "hammer";

/**
 * The one sound for what changed between two looks at a match. A phone may see several moves at
 * once, or take back one the server refused, so only the most telling step forward counts.
 */
export function soundBetween(before: Match | null, now: Match | null): MatchSound | null {
  if (!now) return null;
  if (before?.session.id !== now.session.id) return now.session.status === "in-progress" ? "start" : null;
  if (before.session.status === "finished") return null;
  if (now.session.status === "finished") return "finish";

  if (now.game === "draft" && before.game === "draft") {
    const picks = (m: typeof now) => m.session.sides.reduce((sum, s) => sum + s.draft.selections.length, 0);
    return picks(now) > picks(before) ? "pick" : null;
  }
  if (now.game === "auction" && before.game === "auction") {
    if (now.session.sales.length > before.session.sales.length) return "hammer";
    return now.session.sales.length === before.session.sales.length && (now.session.lot?.bid?.amount ?? 0) > (before.session.lot?.bid?.amount ?? 0) ? "bid" : null;
  }
  if (now.game === "whoami" && before.game === "whoami") {
    if (now.session.rounds.length !== before.session.rounds.length) return now.session.rounds.length > before.session.rounds.length ? "clue" : null;
    const [a, b] = [whoRound(before.session), whoRound(now.session)];
    if (!a || !b) return null;
    if (b.answer && !a.answer) return b.winner === null ? "wrong" : "right";
    if (b.wrong.length > a.wrong.length) return "wrong";
    if (b.buzz !== null && a.buzz === null && b.wrong.length === a.wrong.length) return "buzz";
    return b.clues.length > a.clues.length ? "clue" : null;
  }
  if (now.game === "trumps" && before.game === "trumps") {
    if (now.session.rounds.length !== before.session.rounds.length) return null;
    return currentRound(now.session).stat && !currentRound(before.session).stat ? "flip" : null;
  }
  if (now.game === "clash" && before.game === "clash") {
    if (now.session.rounds.length !== before.session.rounds.length) return null;
    if (currentRound(now.session).cards.length <= currentRound(before.session).cards.length) return null;
    return roundShown(now.session) ? "flip" : "pick";
  }
  if (now.game === "noughts" && before.game === "noughts") {
    if (now.session.turns.length <= before.session.turns.length) return null;
    const { result } = now.session.turns.at(-1)!;
    return result === "claimed" || result === "stolen" ? "right" : result === "missed" ? "wrong" : null;
  }
  return null;
}
