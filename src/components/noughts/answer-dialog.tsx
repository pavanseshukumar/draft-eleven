"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { searchPlayers, type CardPlayer } from "@/domain/cards/cards";
import type { Criterion } from "@/domain/noughts/criteria";

/** Names a cricketer for one square. Tapping a name is the answer. Mount with a `key` per square so the search starts empty. */
export function AnswerDialog({
  criteria,
  steal,
  players,
  used,
  failed,
  onRetry,
  onAnswer,
  onClose,
}: {
  criteria: [Criterion, Criterion];
  /** The other side's name when this is a steal. */
  steal: string | null;
  players: CardPlayer[] | null;
  used: Set<string>;
  failed: boolean;
  onRetry: () => void;
  onAnswer: (player: CardPlayer) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const results = useMemo(() => (players ? searchPlayers(players, query) : []), [players, query]);
  const typed = query.trim().length >= 2;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      {/* Sits at the top so a phone keyboard does not cover the results. */}
      <DialogContent className="top-4 max-h-[calc(100dvh-2rem)] translate-y-0 content-start overflow-y-auto sm:top-24 sm:max-w-md">
        <div className="pr-8">
          <DialogTitle className="font-heading text-lg leading-snug font-bold">
            {criteria[0].label} <span className="text-muted-foreground">×</span> {criteria[1].label}
          </DialogTitle>
          <DialogDescription className="mt-1">
            {steal ? `Steal this square from ${steal}. This uses your steal, right or wrong.` : "Name a player who fits both. A wrong answer ends your turn."}
          </DialogDescription>
        </div>
        {failed ? (
          <div role="alert" className="flex items-center justify-between gap-3">
            <p>Could not load the players.</p>
            <Button variant="outline" onClick={onRetry}>Try again</Button>
          </div>
        ) : (
          <Input
            autoFocus
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={players ? "Type a name" : "Loading players…"}
            aria-label="Player name"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            className="h-11"
          />
        )}
        <div aria-live="polite">
          {typed && players && results.length === 0 && (
            <p className="px-1 text-muted-foreground">No player with that name in this format. Check the spelling.</p>
          )}
          {results.length > 0 && (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {results.map((p) => {
                const taken = used.has(p.id);
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      disabled={taken}
                      onClick={() => onAnswer(p)}
                      className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 px-3 py-2 text-left text-base font-medium hover:bg-accent focus-visible:bg-accent disabled:cursor-default disabled:opacity-50"
                    >
                      <span className="min-w-0 truncate">
                        {p.name}
                        {p.hint && <span className="tnum text-sm text-muted-foreground"> · {p.hint}</span>}
                      </span>
                      {taken && <span className="shrink-0 text-xs text-muted-foreground">Already used</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
