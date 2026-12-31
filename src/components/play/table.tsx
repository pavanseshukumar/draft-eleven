"use client";

import { ArrowLeftRight, Ellipsis, Pause } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ReactButton } from "@/components/party/react-button";
import { Screen } from "@/components/layout/screen";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/field";
import { Confirm, Sheet } from "@/components/ui/sheet";
import { SideDot } from "@/components/ui/row";
import { useSideColor } from "@/components/ui/side-colors";
import type { GameId } from "@/domain/match/match";
import { mutedStore } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { useDeviceStore } from "@/persistence/device-store";
import { Rules } from "./rules";

/** What every game table is told about the device it is shown on. */
export interface Seat {
  /** The side this device plays, or null when only watching. Undefined on a phone that goes round. */
  viewer?: number | null;
  /** A move is on its way. */
  busy: boolean;
  /** Time left, in party mode. */
  clock?: React.ReactNode;
  /** Stops the match for everyone. */
  onPause?: () => void;
  /** A line about something the player should know, such as being marked away. */
  notice?: React.ReactNode;
  exit: Exit;
  /** Ends the match for everyone in a party. Only the host has it. */
  end?: Exit;
}

/** What "End match" says, in a party and on a shared phone. */
export const END_MATCH = { label: "End match", title: "End this match?" };

export interface Exit {
  label: string;
  title: string;
  description: string;
  onExit: () => void;
  /** The match is kept on this device, so it can be left and picked up again. */
  saved?: boolean;
}

export const isMine = ({ viewer }: Seat, side: number) => viewer === undefined || viewer === side;

/** "Your turn, Ben" on a player's own phone, "Ben's turn" on everyone else's and on a shared one. */
export const turnTitle = ({ viewer }: Seat, side: number, name: string, what = "turn") =>
  viewer === side ? `Your ${what}, ${name}` : `${name}'s ${what}`;

/** Everyone in the match and how they stand, for the top section. `label` says how far the match is. */
export function Scores({ name, label, players }: { /** What the numbers are, for screen readers. */ name: string; label?: string; players: { side: number; name: string; score: React.ReactNode; /** Instead of a dot in their colour. */ mark?: React.ReactNode; out?: boolean }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 text-sm">
      {label && <p className="font-semibold">{label}</p>}
      {/* Its items wrap along with the label. */}
      <ul aria-label={name} className="contents">
        {players.map((p) => (
          <li key={p.side} className={cn("flex max-w-full min-w-0 items-center gap-1.5", p.out && "line-through opacity-70")}>
            {p.mark ?? <SideDot side={p.side} />} <span className="max-w-32 truncate">{p.name}</span> <strong className="tnum text-lg font-semibold">{p.score}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * A match in progress. The top section is what everyone shares, and takes the colour of `side`. The rest is this
 * player's own, and keeps their colour, or the app's on a phone that goes round.
 */
export function Table({
  game,
  side,
  title,
  seat,
  header,
  strip,
  children,
  dock,
}: {
  game: GameId;
  side: number;
  title: string;
  seat: Seat;
  header: React.ReactNode;
  /** The last row of the top section: how the match stands. */
  strip?: React.ReactNode;
  children: React.ReactNode;
  /** A `Dock` with what this player can do now. */
  dock?: React.ReactNode;
}) {
  const [menu, setMenu] = useState(false);
  const muted = useDeviceStore(mutedStore) ?? false;
  const { exit } = seat;
  const base = seat.viewer ?? null;
  return (
    <Screen
      pinned
      side={side}
      base={base}
      top={
        <>
          <h1 className="min-w-0 truncate text-lg font-semibold" aria-live="polite">{title}</h1>
          <div className="flex shrink-0 items-center gap-2">
            {seat.clock}
            {seat.onPause && <Button variant="white" size="icon" aria-label="Pause" onClick={seat.onPause}><Pause /></Button>}
            <Button variant="white" size="icon" aria-label="Menu" onClick={() => setMenu(true)}><Ellipsis /></Button>
          </div>
        </>
      }
      header={
        <>
          {header}
          <div className="mt-3 flex items-center gap-3">
            {strip && <div className="min-w-0 flex-1">{strip}</div>}
            {/* At the end of the row, with or without a strip. */}
            <div className="ml-auto empty:hidden"><ReactButton /></div>
          </div>
        </>
      }
      dock={dock}
    >
      {seat.notice}
      {children}
      <Sheet open={menu} onOpenChange={setMenu} side={base} clock={seat.clock} title="Menu">
        {/* Always one row. */}
        <div className="flex gap-2 *:min-w-0 *:flex-1 *:px-3">
          {exit.saved && <Button asChild variant="soft"><Link href="/">Finish it later</Link></Button>}
          {[exit, seat.end].map((way) => way && (
            <Confirm
              key={way.label}
              trigger={<Button variant="soft" className="text-bad">{way.label}</Button>}
              title={way.title}
              description={way.description}
              action={way.label}
              cancel="Keep playing"
              onConfirm={() => {
                setMenu(false);
                way.onExit();
              }}
            />
          ))}
        </div>
        <div className="mt-5"><Switch label="Sounds" hint="On this device only." checked={!muted} onChange={(on) => mutedStore.set(on ? null : true)} /></div>
        <h3 className="mt-6 mb-2 text-lg">How to play</h3>
        <Rules game={game} />
      </Sheet>
    </Screen>
  );
}

/** Covers the screen while a shared phone changes hands. */
export function PassPhone({ side, name, note, onReady }: { side: number; name: string; note: string; onReady: () => void }) {
  return (
    <button
      type="button"
      autoFocus
      data-side={useSideColor(side)}
      onClick={onReady}
      className="group fixed inset-0 z-40 flex animate-in flex-col items-center justify-center bg-tint p-6 text-center text-ink outline-none duration-200 fade-in-0"
    >
      <ArrowLeftRight className="mb-6 size-8" strokeWidth={1.75} aria-hidden="true" />
      <span className="text-lg">Pass the phone to</span>
      <span className="mt-1 max-w-full text-3xl font-semibold wrap-anywhere">{name}</span>
      <span className="mt-3 text-quiet">{note}</span>
      <span className="mt-12 flex min-h-14 max-w-full items-center rounded-full bg-ink px-8 py-3 text-lg leading-tight font-semibold wrap-anywhere text-white outline-offset-4 group-focus-visible:outline-[2.5px] group-focus-visible:outline-ink">I&apos;m {name}</span>
    </button>
  );
}

/** A tick or cross with what just happened. */
export function Notice({ icon, children, className }: { icon?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div role="status" className={cn("my-3 flex items-center gap-3 rounded-2xl bg-mist px-4 py-3 text-sm [&_svg]:size-5 [&_svg]:shrink-0", className)}>
      {icon}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
