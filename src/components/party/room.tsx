"use client";

import { Eye, WifiOff } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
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
import { SideColors } from "@/components/ui/side-colors";
import type { Format } from "@/domain/config/formats";
import { PARTY } from "@/domain/config/game-config";
import {
  applyMove,
  hostOf,
  isPlaying,
  parseCode,
  seatOf,
  seatOnClock,
  sideColors,
  turnDeadline,
  turnKey,
  type PartyAction,
  type PartyEntry,
  type PartyMove,
  type PartyRoom,
} from "@/domain/party/party";
import type { RollOptions } from "@/domain/types";
import { cn } from "@/lib/utils";
import { actInRoom } from "@/persistence/party-api";
import { forgetRoom, rememberRoom, savesFor } from "@/persistence/saves";
import { Lobby } from "./lobby";
import { SettingsSheet } from "./settings-sheet";
import { usePartyRoom } from "./use-party-room";

const HURRY_SECONDS = 10;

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

/** An action on its way to the server. */
interface Sent {
  id: number;
  type: PartyAction["type"];
  /** The turn it belongs to, for a move in a match. */
  turn: string | null;
  /** What it does, when that is known before the server answers. */
  moves: PartyMove[] | null;
  at: string;
  /** How many entries the room has once it is in. Null until the server answers. */
  entries: number | null;
}

type Act = (action: PartyAction, moves?: PartyMove[]) => Promise<boolean>;

function Room({ code, options }: { code: string; options: Options }) {
  const router = useRouter();
  const { account } = useAccount();
  const lastRoom = savesFor(account.uid).room;
  const { state, cards, seen, online, clockOffset } = usePartyRoom(code);
  const [sent, setSent] = useState<Sent[]>([]);
  const [changing, setChanging] = useState(false);
  const ids = useRef(0);
  /** Actions go one at a time, in the order they were tapped. */
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const gone = state.status === "missing";
  /** The most entries the room is known to have, from the database or from an answer. */
  const known = useRef(0);
  const count = state.status === "open" ? state.entries.length : 0;
  useEffect(() => {
    known.current = Math.max(known.current, count);
  }, [count]);

  useEffect(() => {
    if (gone) forgetRoom(account.uid, code);
  }, [gone, account.uid, code]);

  const opened = state.status === "open" ? state.entries[0].at : null;
  const settings = state.status === "open" ? state.room.settings : null;
  const seated = state.status === "open" && seatOf(state.room, account.uid) !== null;
  useEffect(() => {
    if (seated && opened && settings) rememberRoom(account.uid, { code, game: settings.game, format: settings.format, at: opened });
  }, [seated, opened, settings, account.uid, code]);

  /** The room with this player's own moves already made, so a tap shows at once. */
  const shown = useMemo(() => {
    if (state.status !== "open") return null;
    let { room, entries } = state;
    const waiting = sent.filter((s) => s.entries === null || s.entries > state.entries.length);
    for (const { turn, moves, at } of waiting) {
      if (!moves || turn !== turnKey(room)) continue;
      room = moves.reduce((r, move) => applyMove(r, move, at, cards), room);
      entries = [...entries, { at, moves }];
    }
    return {
      room,
      entries,
      busy: waiting.some((s) => !s.moves),
      rolling: waiting.some((s) => (s.type === "roll" || s.type === "reroll") && s.turn === turnKey(room)),
    };
  }, [state, sent, cards]);

  if (state.status === "failed") return <NoRoom>{state.message}</NoRoom>;
  if (state.status === "missing") return <NoRoom />;
  if (!shown) return <Skeleton />;

  const { room, entries, busy, rolling } = shown;
  const me = seatOf(room, account.uid);

  /** With `moves`, the action shows straight away and is taken back if the server refuses it. */
  const act: Act = async (action, moves) => {
    const id = ++ids.current;
    const at = new Date(Date.now() + clockOffset).toISOString();
    const turn = "turn" in action ? action.turn : null;
    const all = moves && (me?.away ? [{ type: "back" as const, seat: me.id }, ...moves] : moves);
    try {
      all?.reduce((r, move) => applyMove(r, move, at, cards), room);
    } catch (e) {
      toast((e as Error).message);
      return false;
    }
    setSent((old) => [...old.filter((s) => s.entries === null || s.entries > count), { id, type: action.type, turn, moves: all ?? null, at, entries: null }]);
    const answer = queue.current.then(async () => {
      const total = await actInRoom(code, action, known.current);
      known.current = Math.max(known.current, total);
      return total;
    });
    queue.current = answer.catch(() => {});
    const done = answer.then(
      (total) => {
        setSent((old) => old.map((s) => (s.id === id ? { ...s, entries: total } : s)));
        return true;
      },
      (e: unknown) => {
        // Whatever was tapped after it was built on it.
        setSent((old) => old.filter((s) => s.id < id));
        toast(e instanceof Error ? e.message : "Something went wrong. Try again.");
        return false;
      },
    );
    return moves ? true : done;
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

  const host = hostOf(room);
  const isHost = me !== null && me.id === host?.id;
  const settingsSheet = changing && isHost && (
    <SettingsSheet
      settings={room.settings}
      players={room.seats.filter((s) => !s.left).length}
      formats={Object.keys(options) as Format[]}
      busy={busy}
      onSave={async (next) => {
        if (await act({ type: "settings", settings: next })) setChanging(false);
      }}
      onClose={() => setChanging(false)}
    />
  );

  // One wrapper for both, so the sheet stays put while the result gives way to the lobby.
  if (!room.match)
    return (
      <>
        <Lobby room={room} me={me} busy={busy} notice={offline} onJoin={join} onStart={() => act({ type: "start" })} onLeave={leave} onColor={(color) => act({ type: "color", color }, [{ type: "color", seat: me!.id, color }])} onSettings={() => setChanging(true)} />
        {settingsSheet}
      </>
    );

  if (!isPlaying(room))
    return (
      <>
      <SideColors value={sideColors(room)}>
      <Result
        match={room.match}
        actions={
          <>
            {isHost && <Button disabled={busy} onClick={() => act({ type: "lobby" })}>Play again</Button>}
            {isHost && <Button variant="white" disabled={busy} onClick={() => setChanging(true)}>Change the game</Button>}
            <Button asChild variant="white"><Link href="/">Home</Link></Button>
          </>
        }
        note={me && !isHost && host ? `Stay here to play again. ${host.name} picks the next match.` : undefined}
      />
      </SideColors>
      {settingsSheet}
      </>
    );

  return (
    <SideColors value={sideColors(room)}>
    <LiveMatch
      room={room}
      entries={entries}
      count={count}
      live={entries.length > seen}
      uid={me && account.uid}
      options={options[room.settings.format]!}
      clockOffset={clockOffset}
      busy={busy}
      rolling={rolling}
      notice={offline}
      act={act}
      onLeave={leave}
    />
    </SideColors>
  );
}

function LiveMatch({
  room,
  entries,
  count,
  live,
  uid,
  options,
  clockOffset,
  busy,
  rolling,
  notice,
  act,
  onLeave,
}: {
  room: PartyRoom;
  entries: PartyEntry[];
  /** How many of them the server has confirmed. */
  count: number;
  /** True once something has happened while this page was open. */
  live: boolean;
  /** Null when only watching. */
  uid: string | null;
  options: RollOptions;
  clockOffset: number;
  busy: boolean;
  rolling: boolean;
  notice: React.ReactNode;
  act: Act;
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
        actInRoom(code, { type: "timeout", turn }, count).catch(() => {});
        report(3_000);
      }, delay);
    };
    report(Math.max(0, deadline - Date.now() - clockOffset) + 300 + Math.random() * 700);
    return () => clearTimeout(timer);
  }, [uid, code, turn, deadline, clockOffset, count]);

  const seat: Seat = {
    viewer: me ? room.order.indexOf(me.id) : null,
    busy,
    clock: <Clock key={turn} deadline={deadline} heldUntil={Date.parse(room.clockHeldUntil)} stopped={rolling} clockOffset={clockOffset} mine={myTurn && !me.away} />,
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
    return <TrumpTable match={match.session} seat={seat} onCall={(stat) => act({ type: "call", turn, stat }, [{ type: "call", stat }])} onNext={() => act({ type: "next", turn }, [{ type: "next" }])} />;
  if (match.game === "noughts")
    return (
      <NoughtsTable
        match={match.session}
        seat={seat}
        onAnswer={(cell, { id }) => act({ type: "answer", turn, cell, playerId: id }, [{ type: "answer", cell, playerId: id }])}
        onPass={() => act({ type: "pass", turn }, [{ type: "pass" }])}
      />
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
      rolling={rolling}
      lastPick={lastPickLine(duel, lastMove?.type === "pick" && lastMove.auto)}
      onRoll={() => act({ type: "roll", turn })}
      onReroll={() => act({ type: "reroll", turn })}
      onPick={(entry, positionId) => act({ type: "pick", turn, playerKey: entry.sp.key, positionId }, [{ type: "pick", player: entry.sp, positionId }])}
      onSkip={() => act({ type: "skip", turn }, [{ type: "skip" }])}
    />
  );
}

/** Turns red for the last ten seconds, and blinks for the player it is waiting for. */
function Clock({
  deadline,
  heldUntil,
  stopped,
  clockOffset,
  mine,
}: {
  deadline: number;
  /** It stands still until this time. */
  heldUntil: number;
  /** It stands still while a roll is on its way. */
  stopped: boolean;
  clockOffset: number;
  mine: boolean;
}) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (stopped) return;
    const tick = () => setNow(Date.now() + clockOffset);
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [clockOffset, stopped]);
  const left = now === null ? null : Math.max(0, Math.ceil((deadline - Math.max(now, heldUntil)) / 1000));
  const hurry = left !== null && left <= HURRY_SECONDS;
  useEffect(() => {
    if (hurry && mine && navigator.userActivation?.hasBeenActive) navigator.vibrate?.([80, 80, 80]);
  }, [hurry, mine]);
  return (
    <>
      {mine && <span role="alert" className="sr-only">{hurry && `${HURRY_SECONDS} seconds left`}</span>}
      <span
        role="timer"
        aria-label="Time left"
        className={cn("tnum flex h-11 min-w-17 items-center justify-center rounded-full px-4 font-semibold transition-colors", hurry ? "bg-bad text-white" : "bg-white in-[[role=dialog]]:bg-mist", hurry && mine && "animate-hurry")}
      >
        {left === null ? "" : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`}
      </span>
    </>
  );
}
