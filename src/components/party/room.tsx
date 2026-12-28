"use client";

import { Eye, WifiOff } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useAccount } from "@/components/auth/auth-provider";
import { DraftTable, rollKey } from "@/components/draft/draft-table";
import { AppScreen } from "@/components/layout/app-screen";
import { Skeleton } from "@/components/layout/screen";
import { NoughtsTable } from "@/components/noughts/noughts-table";
import { lastPickLine } from "@/components/play/last-pick";
import { Result } from "@/components/play/result";
import { Notice, type Seat } from "@/components/play/table";
import { TrumpTable } from "@/components/trumps/trump-table";
import { Button } from "@/components/ui/button";
import type { Format } from "@/domain/config/formats";
import { PARTY } from "@/domain/config/game-config";
import {
  hostOf,
  isPlaying,
  parseCode,
  seatOf,
  seatOnClock,
  turnDeadline,
  turnKey,
  type PartyAction,
  type PartyEntry,
  type PartyRoom,
} from "@/domain/party/party";
import type { RollOptions } from "@/domain/types";
import { cn } from "@/lib/utils";
import { actInRoom } from "@/persistence/party-api";
import { savesFor } from "@/persistence/saves";
import { Lobby } from "./lobby";
import { usePartyRoom } from "./use-party-room";

type Options = Partial<Record<Format, RollOptions>>;

export function PartyRoomPage({ code: raw, options }: { code: string; options: Options }) {
  const code = parseCode(raw);
  return code ? <Room key={code} code={code} options={options} /> : <NoRoom />;
}

function NoRoom({ children = `Check the code with whoever sent it. Rooms close after about ${PARTY.keepDays} days.` }: { children?: React.ReactNode }) {
  return (
    <AppScreen header={<h1 className="text-3xl">This room isn&apos;t open</h1>}>
      <p className="max-w-prose pt-5 pb-6">{children}</p>
      <Button asChild><Link href="/">Play something</Link></Button>
    </AppScreen>
  );
}

function Room({ code, options }: { code: string; options: Options }) {
  const router = useRouter();
  const { account } = useAccount();
  const lastRoom = savesFor(account.uid).room;
  const { state, seen, online, clockOffset } = usePartyRoom(code);
  const [sending, setSending] = useState(false);
  /** The entry count the server last told us about. Until it arrives here, the screen is out of date. */
  const [expected, setExpected] = useState(0);
  const gone = state.status === "missing";

  useEffect(() => {
    if (gone && lastRoom.get() === code) lastRoom.set(null);
  }, [gone, lastRoom, code]);

  if (state.status === "failed") return <NoRoom>{state.message}</NoRoom>;
  if (state.status === "missing") return <NoRoom />;
  if (state.status === "loading") return <Skeleton />;

  const { room, entries } = state;
  const me = seatOf(room, account.uid);
  const busy = sending || expected > entries.length;

  const act = async (action: PartyAction): Promise<boolean> => {
    setSending(true);
    try {
      setExpected(await actInRoom(code, action));
      return true;
    } catch (e) {
      toast(e instanceof Error ? e.message : "Something went wrong. Try again.");
      return false;
    } finally {
      setSending(false);
    }
  };
  const join = async () => {
    if (await act({ type: "join", name: account.name })) lastRoom.set(code);
  };
  const leave = async () => {
    // Someone watching has no seat to give up.
    if (me && !(await act({ type: "leave" }))) return;
    lastRoom.set(null);
    router.push("/");
  };
  const offline = !online && <Notice icon={<WifiOff aria-hidden="true" />}>No connection. Trying again…</Notice>;

  if (!room.match)
    return <Lobby room={room} me={me} busy={busy} notice={offline} onJoin={join} onStart={() => act({ type: "start" })} onLeave={leave} />;

  if (!isPlaying(room)) {
    const host = hostOf(room);
    return (
      <Result
        match={room.match}
        actions={
          me && me.id === host?.id ? (
            <Button disabled={busy} onClick={() => act({ type: "lobby" })}>Play again</Button>
          ) : (
            <Button asChild variant="white"><Link href="/">Done</Link></Button>
          )
        }
        note={me && me.id !== host?.id && host ? `Stay here to play again. ${host.name} opens the next match.` : undefined}
      />
    );
  }

  return (
    <LiveMatch
      room={room}
      entries={entries}
      live={entries.length > seen}
      uid={me && account.uid}
      options={options[room.settings.format]!}
      clockOffset={clockOffset}
      busy={busy}
      notice={offline}
      act={act}
      onLeave={leave}
    />
  );
}

function LiveMatch({
  room,
  entries,
  live,
  uid,
  options,
  clockOffset,
  busy,
  notice,
  act,
  onLeave,
}: {
  room: PartyRoom;
  entries: PartyEntry[];
  /** True once something has happened while this page was open. */
  live: boolean;
  /** Null when only watching. */
  uid: string | null;
  options: RollOptions;
  clockOffset: number;
  busy: boolean;
  notice: React.ReactNode;
  act: (action: PartyAction) => Promise<boolean>;
  onLeave: () => void;
}) {
  const match = room.match!;
  const turn = turnKey(room)!;
  const deadline = turnDeadline(room)!;
  const me = seatOf(room, uid);
  const myTurn = me !== null && seatOnClock(room)?.id === me.id;
  const latest = entries.at(-1)!.moves;
  const code = room.code;

  // Get the attention of the player whose turn has just come up.
  const wasMyTurn = useRef(myTurn);
  useEffect(() => {
    if (myTurn && !wasMyTurn.current) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      // Browsers refuse, and log an error, before the first tap.
      if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(150);
    }
    wasMyTurn.current = myTurn;
  }, [myTurn]);

  // Any phone in the room may report that time is up. The server checks, and plays the turn once.
  useEffect(() => {
    if (!uid) return;
    let timer: ReturnType<typeof setTimeout>;
    const report = (delay: number) => {
      timer = setTimeout(() => {
        actInRoom(code, { type: "timeout", turn }).catch(() => {});
        report(3_000);
      }, delay);
    };
    report(Math.max(0, deadline - Date.now() - clockOffset) + 300 + Math.random() * 700);
    return () => clearTimeout(timer);
  }, [uid, code, turn, deadline, clockOffset]);

  const seat: Seat = {
    viewer: me ? room.order.indexOf(me.id) : null,
    busy,
    clock: <Clock deadline={deadline} clockOffset={clockOffset} />,
    notice: (
      <>
        {notice}
        {!me && <Notice icon={<Eye aria-hidden="true" />}>You&apos;re watching. You can join when this match is over.</Notice>}
        {me?.away && (
          <Notice>
            <p><span className="font-semibold">{me.left ? "You left this match." : "You ran out of time."}</span> Your turns are being played for you.</p>
            <Button className="mt-3" disabled={busy} onClick={() => act({ type: "back" })}>I&apos;m back</Button>
          </Notice>
        )}
      </>
    ),
    exit: me
      ? {
          label: "Leave",
          title: "Leave this match?",
          description: "Your turns will be played for you so the others can finish. The same link brings you back.",
          onExit: onLeave,
        }
      : { label: "Stop watching", title: "Stop watching?", description: "The same link brings you back.", onExit: onLeave },
  };

  if (match.game === "trumps")
    return <TrumpTable match={match.session} seat={seat} onCall={(stat) => act({ type: "call", turn, stat })} onNext={() => act({ type: "next", turn })} />;
  if (match.game === "noughts")
    return (
      <NoughtsTable match={match.session} seat={seat} onAnswer={(cell, player) => act({ type: "answer", turn, cell, playerId: player.id })} onPass={() => act({ type: "pass", turn })} />
    );

  const duel = match.session;
  const justRolled = live && latest.some((m) => m.type === "roll" || m.type === "reroll");
  const lastMove = entries.flatMap((e) => e.moves).findLast((m) => m.type === "pick" || m.type === "skip");
  return (
    <DraftTable
      duel={duel}
      options={options}
      seat={seat}
      animateKey={justRolled ? rollKey(duel, room.order.indexOf(seatOnClock(room)!.id)) : null}
      lastPick={lastPickLine(duel, lastMove?.type === "pick" && lastMove.auto)}
      onRoll={() => act({ type: "roll", turn })}
      onReroll={() => act({ type: "reroll", turn })}
      onPick={(entry, positionId) => act({ type: "pick", turn, playerKey: entry.sp.key, positionId })}
      onSkip={() => act({ type: "skip", turn })}
    />
  );
}

function Clock({ deadline, clockOffset }: { deadline: number; clockOffset: number }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now() + clockOffset);
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [clockOffset]);
  const left = now === null ? null : Math.max(0, Math.ceil((deadline - now) / 1000));
  return (
    <span
      role="timer"
      aria-label="Time left"
      className={cn("tnum flex h-11 min-w-17 items-center justify-center rounded-full px-4 font-semibold transition-colors", left !== null && left <= 10 ? "bg-ink text-white" : "bg-white")}
    >
      {left === null ? "" : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`}
    </span>
  );
}
