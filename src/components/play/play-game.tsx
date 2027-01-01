"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useAccount } from "@/components/auth/auth-provider";
import { ClashTable } from "@/components/clash/clash-table";
import { DraftTable, rollKey } from "@/components/draft/draft-table";
import { Skeleton } from "@/components/layout/screen";
import { NoughtsTable } from "@/components/noughts/noughts-table";
import { TrumpTable } from "@/components/trumps/trump-table";
import { Button } from "@/components/ui/button";
import { SideColors } from "@/components/ui/side-colors";
import { advanceClash, createClash, playCard, roundShown, sidesToPlay, type ClashSession } from "@/domain/clash/clash";
import { freeColor } from "@/domain/colors";
import { cleanNames } from "@/domain/names";
import type { Format } from "@/domain/config/formats";
import { CLASH, POSITIONS, TRUMPS, VERSUS, WHOAMI } from "@/domain/config/game-config";
import { createDuel, duelReroll, duelRoll, duelSelect, duelSkip, type DuelSession } from "@/domain/duel/duel";
import { formatFor, GAMES, historyEntry, isClash, sideNames, sideOnClock, type GameId, type Match } from "@/domain/match/match";
import { answer, createNoughts, pass, type NoughtsSession } from "@/domain/noughts/noughts";
import { createRng, randomSeed } from "@/domain/rng";
import { advance, callStat, createTrumps, currentRound, type TrumpSession } from "@/domain/trumps/trumps";
import type { RollOptions } from "@/domain/types";
import { useMatchSounds, useSoundUnlock } from "@/lib/sound";
import { useDeviceStore } from "@/persistence/device-store";
import { saveToHistory } from "@/persistence/history";
import { openRoom } from "@/persistence/party-api";
import { savesFor } from "@/persistence/saves";
import { lastPickLine } from "./last-pick";
import { Result } from "./result";
import { Setup, type SetupValues } from "./setup";
import { END_MATCH, PassPhone, type Seat } from "./table";
import { Toss } from "./toss";
import { loadCardSet } from "./use-card-set";

const now = () => new Date().toISOString();

const ANY_COLORS = Array.from({ length: VERSUS.maxTeams }, (_, i) => i);

/** Every player's colour, with spare ones for players who may be added. */
const withSpares = (colors: number[]) => {
  const all = [...colors];
  while (all.length < VERSUS.maxTeams) all.push(freeColor(all));
  return all;
};

/** The settings of a match, to change them or play it again. */
const setupOf = (m: Match, blank: SetupValues): SetupValues => ({
  ...blank,
  mode: "pass",
  format: m.session.format ?? "ipl",
  names: sideNames(m),
  colors: withSpares(m.colors ?? ANY_COLORS.slice(0, sideNames(m).length)),
  ...(m.game === "draft" ? { hideRatings: m.session.hideRatings ?? false } : {}),
  ...(m.game === "trumps" ? { callsEach: m.session.callsEach } : {}),
  ...(isClash(m) ? { handSize: m.session.handSize } : {}),
});

const rotated = <T,>(list: T[], by: number): T[] => [...list.slice(by), ...list.slice(0, by)];

/** Anyone may start, and the phone still goes round in the same order. `again` leaves out whoever went first last time. */
function tossed({ names, colors, ...rest }: SetupValues, again: boolean): SetupValues {
  const n = names.length;
  const by = again ? 1 + createRng(randomSeed()).int(n - 1) : createRng(randomSeed()).int(n);
  // Players without a name get their number before they move.
  return { ...rest, names: rotated(cleanNames(names), by), colors: rotated(colors.slice(0, n), by) };
}

async function newMatch(game: GameId, { format, names, hideRatings, callsEach, handSize }: SetupValues): Promise<Match> {
  const id = crypto.randomUUID();
  if (game === "draft") return { game, session: createDuel(id, randomSeed(), names, now(), { format, hideRatings }) };
  if (game === "ring") return { game, session: createClash(id, randomSeed(), names, null, now(), { format, handSize }) };
  const set = await loadCardSet(format);
  if (game === "trumps") return { game, session: createTrumps(id, randomSeed(), names, set.cards, now(), { format, callsEach }) };
  if (game === "noughts") return { game, session: createNoughts(id, randomSeed(), names, set, now(), format) };
  if (game === "clash") return { game, session: createClash(id, randomSeed(), names, set.cards, now(), { format, handSize }) };
  throw new Error("This game needs a phone each.");
}

/** Sets a game up, and plays it when everyone shares this phone. A party moves on to its room. */
export function PlayGame({ game, options }: { game: GameId; options: Partial<Record<Format, RollOptions>> }) {
  const router = useRouter();
  const { account } = useAccount();
  const saves = savesFor(account.uid);
  const store = saves.match[game];
  const match = useDeviceStore(store);
  useSoundUnlock();
  useMatchSounds(match);
  const [setup, setSetup] = useState<SetupValues | null>(null);
  const [animateKey, setAnimateKey] = useState<string | null>(null);
  /** The side about to take the phone, until they say they have it. */
  const [handoff, setHandoff] = useState<number | null>(null);
  /** Card Clash and Ring Clash: the turn whose player has said they have the phone. Until then no hand is shown, not even after a reload. */
  const [holding, setHolding] = useState<string | null>(null);

  if (match === undefined) return <Skeleton />;

  const formats = (Object.keys(options) as Format[]).filter((f) => GAMES[game].formats.includes(f));
  const blank: SetupValues = {
    mode: "party",
    format: formats[0] ?? formatFor(game, "ipl"),
    names: [account.name],
    colors: ANY_COLORS,
    hideRatings: false,
    callsEach: TRUMPS.defaultCalls,
    rounds: WHOAMI.defaultRounds,
    handSize: CLASH.defaultHand,
    turnSeconds: GAMES[game].time.default,
  };

  const start = async (values: SetupValues, again = false) => {
    if (values.mode === "party") {
      const { format, hideRatings, callsEach, rounds, handSize, turnSeconds } = values;
      const code = await openRoom({ game, format, hideRatings, callsEach, rounds, handSize, turnSeconds }, account.name);
      saves.room.set(code);
      router.push(`/party/${code}`);
      return;
    }
    const drawn = tossed(values, again);
    store.set({ ...(await newMatch(game, drawn)), colors: drawn.colors });
    setSetup(null);
    window.scrollTo({ top: 0 });
  };

  if (!match || setup) return <Setup game={game} formats={formats} initial={setup ?? blank} onStart={start} />;

  if (match.session.status === "finished") {
    const again = setupOf(match, blank);
    return (
      <SideColors value={match.colors ?? null}>
      <Result
        match={match}
        actions={
          <>
            <Button onClick={() => start(again, true).catch((e: Error) => toast(e.message))}>Play again</Button>
            <Button variant="white" onClick={() => { store.set(null); setSetup(again); }}>Change setup</Button>
            <Button asChild variant="white"><Link href="/">Home</Link></Button>
          </>
        }
      />
      </SideColors>
    );
  }

  const side = sideOnClock(match)!;
  const seat: Seat = {
    busy: false,
    exit: {
      ...END_MATCH,
      description: "It stops here with no result, and it won't be in your history.",
      saved: true,
      onExit: () => {
        store.set(null);
        setSetup(setupOf(match, blank));
      },
    },
  };

  const toss = <Toss key={match.session.id} names={sideNames(match)} startedAt={Date.parse(match.session.createdAt)} />;

  /** Makes a move. A move the rules refuse is explained and changes nothing. */
  const move = (f: () => Match): Match | null => {
    try {
      const next = { ...f(), colors: match.colors };
      store.set(next);
      if (next.session.status === "finished") saveToHistory(account.uid, historyEntry(next, "pass", null));
      return next;
    } catch (e) {
      toast(e instanceof Error ? e.message : "That didn't work.");
      return null;
    }
  };

  if (match.game === "trumps") {
    const play = (f: (s: TrumpSession) => TrumpSession) => {
      if (move(() => ({ game: "trumps", session: f(match.session) }))) window.scrollTo({ top: 0 });
    };
    return <SideColors value={match.colors ?? null}><TrumpTable match={match.session} seat={seat} onCall={(stat) => play((s) => callStat(s, stat, now()))} onNext={() => play((s) => advance(s, now()))} />{toss}</SideColors>;
  }
  if (match.game === "noughts") {
    const play = (f: (s: NoughtsSession) => NoughtsSession) => move(() => ({ game: "noughts", session: f(match.session) }));
    return <SideColors value={match.colors ?? null}><NoughtsTable match={match.session} seat={seat} onAnswer={(cell, player) => play((s) => answer(s, cell, player, now()))} onPass={() => play((s) => pass(s, now()))} />{toss}</SideColors>;
  }

  if (isClash(match)) {
    const { game: theme, session } = match;
    const round = currentRound(session);
    const waiting = sidesToPlay(session);
    const [holder] = waiting;
    const turn = `${session.id}:${session.rounds.length}:${waiting.length}`;
    const play = (f: (s: ClashSession) => ClashSession) => {
      if (move(() => ({ game: theme, session: f(session) }))) window.scrollTo({ top: 0 });
    };
    return (
      <SideColors value={match.colors ?? null}>
        {roundShown(session) || holding === turn ? (
          <ClashTable match={session} seat={seat} onPlay={(cardId, named) => play((s) => playCard(s, holder, cardId, named, now()))} onNext={() => play((s) => advanceClash(s, now()))} />
        ) : (
          <PassPhone key={turn} side={holder} name={session.names[holder]} note={round.stat ? `${session.names[round.caller]} has named a number. Answer with a card.` : "You lead this round"} onReady={() => setHolding(turn)} />
        )}
        {toss}
      </SideColors>
    );
  }

  // The other games need a phone each, so none is ever kept here.
  if (match.game !== "draft") return null;

  const duel = match.session;
  const { franchises, teamSeasons } = options[duel.format ?? "ipl"]!;
  const play = (f: (s: DuelSession) => DuelSession) => move(() => ({ game: "draft", session: f(duel) }));
  const roll = (action: typeof duelRoll) => {
    const next = play((s) => action(s, franchises, teamSeasons, now()));
    if (next) setAnimateKey(rollKey(next.session as DuelSession, side));
  };
  const endTurn = (next: Match | null) => {
    if (!next) return false;
    window.scrollTo({ top: 0 });
    const then = sideOnClock(next);
    if (then !== side) setHandoff(then);
    return true;
  };

  return (
    <SideColors value={match.colors ?? null}>
      <DraftTable
        duel={duel}
        options={{ franchises, teamSeasons }}
        seat={seat}
        animateKey={animateKey}
        lastPick={lastPickLine(duel)}
        onRoll={() => roll(duelRoll)}
        onReroll={() => roll(duelReroll)}
        onPick={async (entry, positionId) => endTurn(play((s) => duelSelect(s, entry.sp, positionId, now())))}
        onSkip={(entries) => endTurn(play((s) => duelSkip(s, entries, now())))}
      />
      {handoff === side && (
        <PassPhone
          side={side}
          name={duel.sides[side].name}
          note={`${duel.sides[side].draft.selections.length} of ${POSITIONS.length} picked`}
          onReady={() => setHandoff(null)}
        />
      )}
      {toss}
    </SideColors>
  );
}
