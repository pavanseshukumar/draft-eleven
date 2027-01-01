"use client";

import { ChevronLeft, CircleHelp } from "lucide-react";
import Link from "next/link";
import { startTransition, useState } from "react";
import { Screen } from "@/components/layout/screen";
import { Ball } from "@/components/ui/ball";
import { Button } from "@/components/ui/button";
import { Choice, CountChoice, FormError, Input, Switch } from "@/components/ui/field";
import { SideMark } from "@/components/ui/row";
import { ColorPicker } from "@/components/ui/side-colors";
import { COLORS, swapColor } from "@/domain/colors";
import { FORMATS, type Format } from "@/domain/config/formats";
import { maxHandIn } from "@/domain/clash/clash";
import { CLASH, TRUMPS, WHOAMI } from "@/domain/config/game-config";
import { GAMES, playersLabel, type GameId, type MatchMode } from "@/domain/match/match";
import { MAX_NAME_LENGTH } from "@/domain/names";
import { GameArt, gameSide } from "./game-art";

export interface SetupValues {
  mode: MatchMode;
  format: Format;
  /** Pass & Play only, in playing order. */
  names: string[];
  /** Pass & Play only: each player's colour. One for every possible player. */
  colors: number[];
  hideRatings: boolean;
  callsEach: number;
  /** Who Am I? and Jersey Number only. */
  rounds: number;
  /** Card Clash and Ring Clash only. */
  handSize: number;
  /** Party only. */
  turnSeconds: number;
}

export const secondsLabel = (s: number) => (s < 60 ? `${s} seconds` : s === 60 ? "1 minute" : `${s / 60} minutes`);

const MODES = [
  { value: "party" as const, label: "A phone each", hint: "Party: open a room and send friends the link. Turns are timed." },
  { value: "pass" as const, label: "One phone", hint: "Pass & Play: this phone goes round the group." },
];

type Options = Pick<SetupValues, "callsEach" | "turnSeconds" | "hideRatings" | "rounds" | "handSize">;

/** The settings that depend on the game, and the turn time in a party. */
export function GameOptions({ game, party, value, onChange }: { game: GameId; party: boolean; value: Options; onChange: (change: Partial<Options>) => void }) {
  const { time } = GAMES[game];
  return (
    <>
      {game === "trumps" && (
        <CountChoice label="Calls each" value={value.callsEach} options={TRUMPS.callOptions} min={TRUMPS.minCalls} max={TRUMPS.maxCalls} onChange={(callsEach) => onChange({ callsEach })} />
      )}
      {(game === "clash" || game === "ring") && (
        <CountChoice key={game} label="Cards each" value={Math.min(value.handSize, maxHandIn(game))} options={CLASH.handOptions} min={CLASH.minHand} max={maxHandIn(game)} onChange={(handSize) => onChange({ handSize })} />
      )}
      {(game === "whoami" || game === "jersey") && (
        <Choice label={game === "jersey" ? "Shirts to name" : "Players to name"} value={value.rounds} options={WHOAMI.roundOptions.map((n) => ({ value: n as number, label: String(n) }))} onChange={(rounds) => onChange({ rounds })} />
      )}
      {party && (
        <Choice
          label={time.label}
          value={value.turnSeconds}
          options={time.options.map((s) => ({ value: s, label: s < 60 ? `${s} sec` : `${s / 60} min` }))}
          onChange={(turnSeconds) => onChange({ turnSeconds })}
        />
      )}
      {game === "draft" && (
        <Switch label="Hide ratings" hint="Go on what you know. Ratings appear at the end." checked={value.hideRatings} onChange={(hideRatings) => onChange({ hideRatings })} />
      )}
    </>
  );
}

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
  const { name, pitch, minPlayers, maxPlayers, partyOnly } = GAMES[game];
  const [v, setV] = useState(initial);
  const [count, setCount] = useState(Math.max(minPlayers, Math.min(maxPlayers, initial.names.length)));
  /** The player whose colour is being chosen. */
  const [coloring, setColoring] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (change: Partial<SetupValues>) => setV((old) => ({ ...old, ...change }));
  const party = partyOnly || v.mode === "party";

  return (
    <Screen
      side={gameSide(game)}
      top={
        <>
          <Link href="/" className="-ml-2 flex min-h-11 items-center gap-1 rounded-lg pr-2 font-medium"><ChevronLeft className="size-6" aria-hidden="true" /> All games</Link>
          <Button asChild variant="white" className="h-11 px-4"><Link href={`/rules/${game}`}><CircleHelp aria-hidden="true" /> How to play</Link></Button>
        </>
      }
      header={
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0"><h1 className="text-2xl md:text-3xl">{name}</h1><p className="mt-1 max-w-prose">{pitch}</p></div>
          <GameArt game={game} className="size-18 md:size-24" />
        </div>
      }
    >
      <form
        className="grid gap-4 pt-1 lg:grid-cols-2 lg:gap-x-12 lg:gap-y-7"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            await onStart({ ...v, mode: party ? "party" : v.mode, names: Array.from({ length: count }, (_, i) => v.names[i] ?? "") });
          } catch (err) {
            setError(err instanceof Error ? err.message : "The match didn't start. Try again.");
          } finally {
            // Also after success: this page is kept as it was left, for coming back to.
            startTransition(() => setBusy(false));
          }
        }}
      >
        {partyOnly ? <p className="lg:col-span-2">A phone each, for {playersLabel(GAMES[game])}. Open a room and send friends the link.</p> : <Choice label="How are you playing?" value={v.mode} options={MODES} onChange={(mode) => set({ mode })} hint={`${MODES.find((m) => m.value === v.mode)!.hint} For ${playersLabel(GAMES[game])}.`} />}
        {formats.length > 0 && (
          <Choice
            label="Format"
            value={v.format}
            options={formats.map((f) => ({ value: f, label: FORMATS[f].label }))}
            onChange={(format) => set({ format })}
            hint={game === "draft" ? FORMATS[v.format].tagline : undefined}
          />
        )}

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
                  <button
                    type="button"
                    className="shrink-0 rounded-full"
                    aria-expanded={coloring === i}
                    aria-label={`Colour for ${v.names[i]?.trim() || `player ${i + 1}`}: ${COLORS[v.colors[i]]}`}
                    onClick={() => setColoring(coloring === i ? null : i)}
                  >
                    <SideMark side={v.colors[i]} name={v.names[i]?.trim() || String(i + 1)} />
                  </button>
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
              {coloring !== null && coloring < count ? (
                <div className="animate-appear pt-2">
                  <ColorPicker
                    key={coloring}
                    swaps
                    label={`Colour for ${v.names[coloring]?.trim() || `Player ${coloring + 1}`}`}
                    value={v.colors[coloring]}
                    takenBy={(color) => {
                      const i = v.colors.indexOf(color);
                      return i < 0 || i >= count ? undefined : v.names[i]?.trim() || String(i + 1);
                    }}
                    onChange={(color) => set({ colors: swapColor(v.colors, coloring, color) })}
                  />
                </div>
              ) : (
                <p className="text-sm text-quiet">A toss decides who starts. Tap a circle to change that player&apos;s colour.</p>
              )}
            </fieldset>
          </div>
        )}

        <GameOptions game={game} party={party} value={v} onChange={set} />

        <div className="lg:col-span-2">
          <Button type="submit" size="lg" disabled={busy}>
            {busy && <Ball light className="size-6!" />}
            {busy ? "One moment…" : party ? "Open a room" : "Start the match"}
          </Button>
          {error && <FormError>{error}</FormError>}
        </div>
      </form>
    </Screen>
  );
}
