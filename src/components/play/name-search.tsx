"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { searchPlayers, type CardPlayer } from "@/domain/cards/cards";

const NOBODY = new Set<string>();

/** Finds a cricketer by name. Tapping one is the answer. */
export function NameSearch({
  players,
  used = NOBODY,
  busy,
  failed,
  onRetry,
  onAnswer,
  children,
}: {
  players: CardPlayer[] | null;
  used?: Set<string>;
  busy: boolean;
  failed: boolean;
  onRetry: () => void;
  onAnswer: (player: CardPlayer) => void;
  /** Shown until something is typed. */
  children?: React.ReactNode;
}) {
  const [query, setQuery] = useState("");
  const results = useMemo(() => (players ? searchPlayers(players, query, 6) : []), [players, query]);
  const typed = query.trim().length >= 2;
  return (
    <>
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
        {players && typed && results.length === 0 && <p className="py-2 text-quiet">Nobody by that name in this format. Check the spelling.</p>}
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
      {!typed && children}
    </>
  );
}
