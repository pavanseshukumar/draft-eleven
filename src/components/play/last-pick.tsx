import { POSITIONS, positionName } from "@/domain/config/game-config";
import type { DuelSession } from "@/domain/duel/duel";
import { sideOnClock } from "@/domain/match/match";
import { displayName } from "@/domain/types";

/** What happened on the turn before, so nobody misses a pick made on another phone. */
export function lastPickLine(duel: DuelSession, auto = false): React.ReactNode {
  const last = duel.turns.at(-1);
  if (!last) return null;
  const { name, draft } = duel.sides[last.side];
  const picked = draft.selections.find((s) => s.rollIndex === last.rollIndex);
  const again = sideOnClock({ game: "draft", session: duel }) === last.side && ` ${name} goes again, because the order turns around each round.`;
  if (!picked) return <>Nobody fitted, so {name} skipped.{again}</>;
  const position = positionName(POSITIONS.find((p) => p.id === picked.positionId)!).toLowerCase();
  return (
    <>
      {auto ? `Time ran out for ${name}, who got ` : `${name} picked `}
      <strong className="font-semibold">{displayName(picked.player.player)}</strong> as {position}.{again}
    </>
  );
}
