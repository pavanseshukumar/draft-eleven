"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { searchPlayers, type CardPlayer } from "@/domain/cards/cards";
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
  side: number;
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
  const [query, setQuery] = useState("");
  const results = useMemo(() => (players ? searchPlayers(players, query, 6) : []), [players, query]);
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
      {failed ? (
        <div role="alert" className="flex items-center justify-between gap-3">
          <p>The players didn&apos;t load.</p>
          <Button variant="soft" onClick={onRetry}>Try again</Button>
        </div>
      ) : (
        <Input
          autoFocus
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={players ? "Type a name" : "Loading players…"}
          aria-label="Player's name"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
        />
      )}
      <div aria-live="polite" className="pt-2">
        {players && query.trim().length >= 2 && results.length === 0 && <p className="py-2 text-quiet">Nobody by that name in this format. Check the spelling.</p>}
        <ul>
          {results.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                disabled={busy || used.has(p.id)}
                onClick={() => onAnswer(p)}
                className="-mx-3 flex min-h-12 w-[calc(100%+1.5rem)] items-center justify-between gap-3 rounded-2xl px-3 text-left text-lg font-medium transition-colors duration-150 hover:bg-mist active:bg-tint disabled:opacity-55"
              >
                <span className="min-w-0 truncate">{p.name}{p.hint && <span className="tnum text-sm font-normal text-quiet"> {p.hint}</span>}</span>
                {used.has(p.id) && <span className="shrink-0 text-sm font-normal">Already used</span>}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Sheet>
  );
}
