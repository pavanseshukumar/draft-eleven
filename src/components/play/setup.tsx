"use client";

import { ChevronDown, ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { Bar, Screen } from "@/components/layout/screen";
import { Button } from "@/components/ui/button";
import { Choice, FormError, Input, Switch } from "@/components/ui/field";
import { SideMark } from "@/components/ui/row";
import { FORMATS, type Format } from "@/domain/config/formats";
import { PARTY, TRUMPS } from "@/domain/config/game-config";
import { GAME_IDS, GAMES, playersLabel, type GameId, type MatchMode } from "@/domain/match/match";
import { MAX_NAME_LENGTH } from "@/domain/names";
import { Rules } from "./rules";

export interface SetupValues {
  mode: MatchMode;
  format: Format;
  /** Pass & Play only, in playing order. */
  names: string[];
  hideRatings: boolean;
  callsEach: number;
  /** Party only. */
  turnSeconds: number;
}

export const secondsLabel = (s: number) => (s < 60 ? `${s} seconds` : s === 60 ? "1 minute" : `${s / 60} minutes`);

const MODES = [
  { value: "party" as const, label: "A phone each", hint: "Party: open a room and send friends the link. Turns are timed." },
  { value: "pass" as const, label: "One phone", hint: "Pass & Play: this phone goes round the group." },
];

export function Setup({
  game,
  formats,
  initial,
  onStart,
}: {
  game: GameId;
  formats: Format[];
  initial: SetupValues;
  /** Rejects with a message to show when the match cannot be started. */
  onStart: (values: SetupValues) => Promise<void>;
}) {
  const { name, pitch, minPlayers, maxPlayers } = GAMES[game];
  const formId = useId();
  const [v, setV] = useState(initial);
  const [count, setCount] = useState(Math.max(minPlayers, Math.min(maxPlayers, initial.names.length)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (change: Partial<SetupValues>) => setV((old) => ({ ...old, ...change }));
  const party = v.mode === "party";

  return (
    <Screen
      side={GAME_IDS.indexOf(game)}
      top={<Link href="/" className="-ml-2 flex min-h-11 items-center gap-1 rounded-lg pr-2 font-medium"><ChevronLeft className="size-6" aria-hidden="true" /> All games</Link>}
      header={<><h1 className="text-3xl">{name}</h1><p className="mt-2 max-w-md text-lg">{pitch}</p></>}
      bar={
        <Bar className="p-3">
          <Button type="submit" form={formId} variant="white" size="lg" className="w-full rounded-2xl sm:w-full" disabled={busy}>
            {busy ? "One moment…" : party ? "Open a room" : "Start the match"}
          </Button>
        </Bar>
      }
    >
      <form
        id={formId}
        className="max-w-xl space-y-7 pt-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            await onStart({ ...v, names: Array.from({ length: count }, (_, i) => v.names[i] ?? "") });
          } catch (err) {
            setError(err instanceof Error ? err.message : "The match didn't start. Try again.");
            setBusy(false);
          }
        }}
      >
        <Choice label="How are you playing?" value={v.mode} options={MODES} onChange={(mode) => set({ mode })} hint={`${MODES.find((m) => m.value === v.mode)!.hint} For ${playersLabel(GAMES[game])}.`} />
        <Choice
          label="Format"
          value={v.format}
          options={formats.map((f) => ({ value: f, label: FORMATS[f].label }))}
          onChange={(format) => set({ format })}
          hint={game === "draft" ? FORMATS[v.format].tagline : undefined}
        />

        {!party && (
          <div>
            {minPlayers < maxPlayers && (
              <div className="mb-4">
                <Choice
                  label="How many players?"
                  value={count}
                  options={Array.from({ length: maxPlayers - minPlayers + 1 }, (_, i) => ({ value: minPlayers + i, label: String(minPlayers + i) }))}
                  onChange={setCount}
                />
              </div>
            )}
            <fieldset className="space-y-2">
              <legend className="mb-2 text-sm font-medium">Names, in playing order</legend>
              {Array.from({ length: count }, (_, i) => (
                <div key={i} className="flex items-center gap-3">
                  <SideMark side={i} name={v.names[i]?.trim() || String(i + 1)} />
                  <Input
                    value={v.names[i] ?? ""}
                    maxLength={MAX_NAME_LENGTH}
                    placeholder={`Player ${i + 1}`}
                    aria-label={`Player ${i + 1}`}
                    autoComplete="off"
                    onChange={(e) => {
                      const names = Array.from({ length: maxPlayers }, (_, j) => v.names[j] ?? "");
                      names[i] = e.target.value;
                      set({ names });
                    }}
                  />
                </div>
              ))}
            </fieldset>
          </div>
        )}

        {game === "trumps" && (
          <Choice label="Calls each" value={v.callsEach} options={TRUMPS.callOptions.map((n) => ({ value: n as number, label: String(n) }))} onChange={(callsEach) => set({ callsEach })} />
        )}
        {party && (
          <Choice
            label="Time for each turn"
            value={v.turnSeconds}
            options={PARTY.turnSeconds.map((s) => ({ value: s as number, label: s < 60 ? `${s} sec` : `${s / 60} min` }))}
            onChange={(turnSeconds) => set({ turnSeconds })}
          />
        )}
        {game === "draft" && (
          <Switch label="Hide ratings" hint="Go on what you know. Ratings appear at the end." checked={v.hideRatings} onChange={(hideRatings) => set({ hideRatings })} />
        )}

        {error && <FormError>{error}</FormError>}
      </form>

      <details className="group mt-6 max-w-xl border-t border-line pt-3">
        <summary className="flex min-h-11 items-center justify-between text-lg font-semibold">
          How to play <ChevronDown className="size-5 transition-transform duration-150 group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="pt-2 pb-4"><Rules game={game} party={party} /></div>
      </details>
    </Screen>
  );
}
