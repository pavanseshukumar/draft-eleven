"use client";

import { Check, Copy, Share2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Bar, Screen, Wordmark } from "@/components/layout/screen";
import { secondsLabel } from "@/components/play/setup";
import { Ball } from "@/components/ui/ball";
import { Button } from "@/components/ui/button";
import { ROW, RowText, SideMark } from "@/components/ui/row";
import { ColorPicker } from "@/components/ui/side-colors";
import { FORMATS } from "@/domain/config/formats";
import { GAMES } from "@/domain/match/match";
import { hostOf, type PartyRoom, type PartySeat } from "@/domain/party/party";
import { cn } from "@/lib/utils";

function Invite({ code, game }: { code: string; game: string }) {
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
    <div className="mt-5 flex flex-wrap gap-2">
      <Button onClick={share}><Share2 aria-hidden="true" /> Invite friends</Button>
      <Button variant="white" onClick={copy}>{copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />} {copied ? "Copied" : "Copy link"}</Button>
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
  const { game, format, hideRatings, turnSeconds, callsEach, rounds } = room.settings;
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
          {me && <Button variant="white" className="h-11" disabled={busy} onClick={onLeave}>Leave</Button>}
        </>
      }
      header={
        <>
          <h1 className="text-lg font-medium">Room code<span className="sr-only"> {[...room.code].join(" ")}</span></h1>
          <p aria-hidden="true" className="-ml-0.5 text-[clamp(3rem,17vw,4.75rem)] leading-[1.1] font-semibold tracking-[0.02em]">{room.code}</p>
          <p className="mt-1">
            {name}, {FORMATS[format].label}. {secondsLabel(turnSeconds)} {GAMES[game].time.per}
            {game === "trumps" && `, ${callsEach} calls each`}{game === "whoami" && `, ${rounds} players to name`}{(game === "draft" || game === "auction") && hideRatings && ", ratings hidden"}.
          </p>
          {isHost && <button type="button" className="link min-h-11 font-medium" disabled={busy} onClick={onSettings}>Change the game</button>}
          {me && <Invite code={room.code} game={name} />}
        </>
      }
      bar={
        <Bar className="p-3">
          {isHost ? (
            <Button variant="white" size="lg" className="w-full rounded-2xl sm:w-full" disabled={busy || missing > 0} onClick={onStart}>
              {busy && <Ball className="size-6!" />}
              {missing > 0 ? "Waiting for someone to join" : "Start the match"}
            </Button>
          ) : me ? (
            <p className="flex h-14 items-center justify-center px-4 text-center font-medium">{host?.name} starts the match</p>
          ) : full ? (
            <p className="flex h-14 items-center justify-center px-4 text-center font-medium">This room is full</p>
          ) : (
            <Button variant="white" size="lg" className="w-full rounded-2xl sm:w-full" disabled={busy} onClick={onJoin}>{busy && <Ball className="size-6!" />}Join this room</Button>
          )}
        </Bar>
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
      <p className="mt-3 max-w-prose text-sm text-quiet">{GAMES[game].partyOnly ? "Everyone plays at once, so keep your phone ready." : "The playing order is drawn when the match starts."}</p>
    </Screen>
  );
}
