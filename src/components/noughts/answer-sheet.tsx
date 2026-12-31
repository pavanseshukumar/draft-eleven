"use client";

import { NameSearch } from "@/components/play/name-search";
import { Sheet } from "@/components/ui/sheet";
import type { CardPlayer } from "@/domain/cards/cards";
import type { Criterion } from "@/domain/noughts/criteria";

/** Names a cricketer for one square. Tapping a name is the answer. Mount with a `key` per square so the search starts empty. */
export function AnswerSheet({
  criteria,
  side,
  clock,
  stealFrom,
  players,
  used,
  busy,
  failed,
  onRetry,
  onAnswer,
  onClose,
}: {
  criteria: [Criterion, Criterion];
  side: number | null;
  /** Time left, in party mode. */
  clock?: React.ReactNode;
  /** The other player's name when this is a steal. */
  stealFrom: string | null;
  players: CardPlayer[] | null;
  used: Set<string>;
  busy: boolean;
  failed: boolean;
  onRetry: () => void;
  onAnswer: (player: CardPlayer) => void;
  onClose: () => void;
}) {
  return (
    <Sheet
      open
      keyboard
      side={side}
      clock={clock}
      onOpenChange={(open) => !open && onClose()}
      title={`${criteria[0].label} and ${criteria[1].label}`}
      description={stealFrom ? `Take this square from ${stealFrom}. Right or wrong, it uses your steal.` : "Name a player who fits both. A wrong answer ends your turn."}
    >
      <NameSearch players={players} used={used} busy={busy} failed={failed} onRetry={onRetry} onAnswer={onAnswer} />
    </Sheet>
  );
}
