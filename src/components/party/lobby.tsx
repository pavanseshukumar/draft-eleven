"use client";

import { Check, Copy, Share2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Screen, Wordmark } from "@/components/layout/screen";
import { secondsLabel } from "@/components/play/setup";
import { ReactButton } from "./react-button";
import { Ball } from "@/components/ui/ball";
import { Button } from "@/components/ui/button";
import { ROW, RowText, SideMark } from "@/components/ui/row";
import { ColorPicker } from "@/components/ui/side-colors";
import { gameLabel, GAMES } from "@/domain/match/match";
import { hostOf, type PartyRoom, type PartySeat } from "@/domain/party/party";
import { cn } from "@/lib/utils";

/** Two ways to send the link. They make way for `children`, the next thing to do. */
function Invite({ code, game, children }: { code: string; game: string; children?: React.ReactNode }) {
  const [copied, setCopied] = useState(false);
  const link = () => `${window.location.origin}/party/${code}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast(`The link didn't copy. Send your friends the code ${code}.`);
    }
  };
  const share = async () => {
    if (!navigator.share) return copy();
    try {
      await navigator.share({ title: "Gully Club", text: `Play ${game} with me on Gully Club. Room ${code}.`, url: link() });
    } catch {
      // Closing the share sheet is not an error.
    }
  };
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      {children}
      {children ? (
        <Button variant="white" size="icon" className="size-12" aria-label="Invite friends" onClick={share}><Share2 /></Button>
      ) : (
        <Button onClick={share}><Share2 aria-hidden="true" /> Invite friends</Button>
      )}
      <Button variant="white" size="icon" className="size-12" aria-label={copied ? "Copied" : "Copy link"} onClick={copy}>{copied ? <Check /> : <Copy />}</Button>
    </div>
  );
}

export function Lobby({
  room,
  me,
  busy,
  notice,
  onJoin,
  onStart,
  onLeave,
  onColor,
  onSettings,
}: {
  room: PartyRoom;
  me: PartySeat | null;
  busy: boolean;
  notice: React.ReactNode;
  onJoin: () => void;
  onStart: () => void;
  onLeave: () => void;
  onColor: (color: number) => void;
  onSettings: () => void;
}) {
  const { game, format, hideRatings, turnSeconds, callsEach, rounds, handSize } = room.settings;
  const { name, minPlayers, maxPlayers } = GAMES[game];
  const host = hostOf(room);
  const isHost = me !== null && me.id === host?.id;
  const missing = minPlayers - room.seats.length;
  const full = room.seats.length >= maxPlayers;

  return (
    <Screen
      side={me?.color}
      top={
        <>
          <Wordmark />
          {me && <div className="flex items-center gap-2"><ReactButton /><Button variant="white" className="h-11" disabled={busy} onClick={onLeave}>Leave</Button></div>}
        </>
      }
      header={
        <>
          <h1 className="text-lg font-medium">Room code<span className="sr-only"> {[...room.code].join(" ")}</span></h1>
          <p aria-hidden="true" className="-ml-0.5 text-[clamp(3rem,17vw,4.75rem)] leading-[1.1] font-semibold tracking-[0.02em]">{room.code}</p>
          <p className="mt-1">
            {gameLabel(game, format)}. {secondsLabel(turnSeconds)} {GAMES[game].time.per}
            {game === "trumps" && `, ${callsEach} calls each`}{(game === "clash" || game === "ring") && `, ${handSize} cards each`}{game === "whoami" && `, ${rounds} players to name`}{game === "jersey" && `, ${rounds} shirts to name`}{game === "draft" && hideRatings && ", ratings hidden"}.
          </p>
          <div className="flex flex-wrap gap-x-5">
            <Link href={`/rules/${game}`} className="link flex min-h-11 items-center font-medium">How to play</Link>
            {isHost && <button type="button" className="link min-h-11 font-medium" disabled={busy} onClick={onSettings}>Change the game</button>}
          </div>
          {me ? (
            <>
              <Invite code={room.code} game={name}>
                {isHost && missing <= 0 && <Button className="min-w-0 flex-1 px-4 sm:max-w-64" disabled={busy} onClick={onStart}>{busy && <Ball light className="size-6!" />}Start the match</Button>}
              </Invite>
              {(!isHost || missing > 0) && <p role="status" className="mt-3 text-sm">{isHost ? "You can start when someone joins." : `${host?.name} starts the match.`}</p>}
            </>
          ) : full ? (
            <p className="mt-3 font-semibold">This room is full.</p>
          ) : (
            <Button className="mt-4 px-8" disabled={busy} onClick={onJoin}>{busy && <Ball light className="size-6!" />}Join this room</Button>
          )}
        </>
      }
    >
      {notice}
      {me && (
        <div className="mb-4">
          <ColorPicker label="Your colour" value={me.color} takenBy={(color) => room.seats.find((s) => s.color === color)?.name} onChange={onColor} />
        </div>
      )}
      <h2 className="mt-1 mb-1 text-lg">Who&apos;s in <span className="font-normal text-quiet">{room.seats.length} of {maxPlayers}</span></h2>
      <ul aria-live="polite">
        {room.seats.map((seat) => (
          <li key={seat.id} className={cn(ROW, "min-h-15 py-1.5 animate-in duration-200 fade-in-0")}>
            <SideMark side={seat.color} name={seat.name} />
            <RowText name={seat.name} note={[seat.id === me?.id && "You", seat.id === host?.id && "Host"].filter(Boolean).join(", ") || undefined} />
          </li>
        ))}
      </ul>
      <p className="mt-3 max-w-prose text-sm text-quiet">{GAMES[game].partyOnly ? "Everyone plays at once, so keep your phone ready." : "A toss decides who starts, and nobody starts twice in a row."}</p>
    </Screen>
  );
}
