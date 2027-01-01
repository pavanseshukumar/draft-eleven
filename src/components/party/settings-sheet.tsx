"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import { GameBadge } from "@/components/play/game-art";
import { GameOptions } from "@/components/play/setup";
import { Ball } from "@/components/ui/ball";
import { Button } from "@/components/ui/button";
import { Choice } from "@/components/ui/field";
import { RowText, TAP_ROW } from "@/components/ui/row";
import { Sheet } from "@/components/ui/sheet";
import { FORMATS, type Format } from "@/domain/config/formats";
import { formatFor, GAME_IDS, GAMES, playersLabel, type GameId } from "@/domain/match/match";
import { CLASH } from "@/domain/config/game-config";
import type { PartySettings } from "@/domain/party/party";
import { cn } from "@/lib/utils";

/** The host's way to play something else with the same people, in the same room. */
export function SettingsSheet({
  settings,
  players,
  formats,
  busy,
  onSave,
  onClose,
}: {
  settings: PartySettings;
  /** How many people will be in the next match. */
  players: number;
  formats: Format[];
  busy: boolean;
  onSave: (settings: PartySettings) => void;
  onClose: () => void;
}) {
  /** Each game has its own times to choose from. */
  const timeFor = (game: GameId, seconds: number) => (GAMES[game].time.options.includes(seconds) ? seconds : GAMES[game].time.default);
  // A room from before Card Clash doesn't say how many cards to deal.
  const [v, setV] = useState({ ...settings, handSize: settings.handSize ?? CLASH.defaultHand, turnSeconds: timeFor(settings.game, settings.turnSeconds) });
  const set = (change: Partial<PartySettings>) => setV((old) => ({ ...old, ...change }));
  const playable = formats.filter((f) => GAMES[v.game].formats.includes(f));
  const tooMany = players > GAMES[v.game].maxPlayers;
  return (
    <Sheet open onOpenChange={(open) => !open && onClose()} title="Change the game" description="Everyone stays in the room. You start the match when you're all ready.">
      <fieldset>
        <legend className="text-sm font-medium">Game</legend>
        {GAME_IDS.map((id) => {
          const full = players > GAMES[id].maxPlayers;
          return (
            <label key={id} className={cn(TAP_ROW, "group has-focus-visible:outline-2 has-focus-visible:outline-ink", full && "opacity-50")}>
              <input type="radio" name="game" className="sr-only" checked={v.game === id} disabled={full} onChange={() => set({ game: id, turnSeconds: timeFor(id, v.turnSeconds) })} />
              <GameBadge game={id} />
              <RowText name={GAMES[id].name} note={full ? `For ${playersLabel(GAMES[id])}. There are ${players} of you.` : `For ${playersLabel(GAMES[id])}`} />
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-mist group-has-checked:bg-ink group-has-checked:text-white">
                {v.game === id && <Check className="size-5" aria-hidden="true" />}
              </span>
            </label>
          );
        })}
      </fieldset>
      <div className="mt-5 space-y-5">
        {playable.length > 0 && <Choice label="Format" value={formatFor(v.game, v.format)} options={playable.map((f) => ({ value: f, label: FORMATS[f].label }))} onChange={(format) => set({ format })} />}
        <GameOptions game={v.game} party value={v} onChange={set} />
      </div>
      <Button size="lg" className="mt-6 w-full sm:w-full" disabled={busy || tooMany} onClick={() => onSave(v)}>
        {busy && <Ball light className="size-6!" />}
        {busy ? "One moment…" : "Save"}
      </Button>
    </Sheet>
  );
}
