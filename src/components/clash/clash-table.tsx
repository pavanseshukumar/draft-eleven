"use client";

import { Check } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import { CardFan } from "./card-fan";
import { Dock } from "@/components/layout/screen";
import { isMine, Scores, Table, turnTitle, type Seat } from "@/components/play/table";
import { stageName, statText } from "@/components/trumps/trump-table";
import { Button } from "@/components/ui/button";
import { Chip, ROW, RowText, SideDot, SideMark } from "@/components/ui/row";
import { SideTint } from "@/components/ui/side-colors";
import { cardDown, nextClash, roundShown, sidesToPlay, type ClashSession } from "@/domain/clash/clash";
import type { StatCard } from "@/domain/cards/cards";
import { FORMATS } from "@/domain/config/formats";
import { list, sideOnClock } from "@/domain/match/match";
import { currentRound, trumpScores, trumpStat, type CardRound, type TrumpStat, type TrumpStatId } from "@/domain/trumps/trumps";
import { play } from "@/lib/sound";
import { cn } from "@/lib/utils";

const winsBy = (stat: TrumpStat) => (stat.better === "high" ? "Highest wins" : "Lowest wins");

/** Between one card turning over and the next, unless there are many. */
const TURN_MS = 600;
/** All of them are face up by then. */
const ALL_TURNED_MS = 2_400;

export function ClashTable({
  match,
  seat,
  playAt = null,
  onPlay,
  onNext,
}: {
  match: ClashSession;
  seat: Seat;
  /** When a card that has been picked is played by itself, by this device's clock. Just before time runs out in a party. */
  playAt?: number | null;
  /** `stat` is null for everyone but the player who leads. */
  onPlay: (cardId: string, stat: TrumpStatId | null) => void;
  onNext: () => void;
}) {
  const round = currentRound(match);
  if (roundShown(match)) return <RoundOver key={match.rounds.length} match={match} seat={seat} onNext={onNext} />;

  const { names } = match;
  const waiting = sidesToPlay(match);
  const shared = seat.viewer === undefined;
  /** Whose hand is on this screen. Null for someone who is only watching. */
  const holder = seat.viewer === undefined ? waiting[0] : seat.viewer;
  const mine = holder !== null && waiting.includes(holder);
  const leads = holder === round.caller;
  const own = holder === null ? null : cardDown(match, holder);
  const secret = "won't see the number until every card is down.";
  const [title, note] = mine
    ? leads
      ? ["Play a card and name a number in secret", shared ? `The others ${secret}` : `The others are picking a card too. They ${secret}`]
      : ["Pick a card to play", `${names[round.caller]}'s number is secret until every card is down.`]
    : [own ? `You played ${own.name}` : "Everyone is choosing a card", `${own && leads && round.stat ? `You named ${trumpStat(round.stat).label.toLowerCase()}. ` : ""}Waiting for ${list(waiting.map((side) => names[side]))}.`];
  return (
    // A new hand, and a new round, start from the same place.
    <Play
      key={`${holder}:${match.rounds.length}`}
      hand={holder === null ? [] : match.hands[holder]}
      format={FORMATS[match.format].careerLabel}
      leading={leads}
      mine={mine}
      busy={seat.busy}
      playAt={playAt}
      onPlay={onPlay}
    >
      {(content, dock) => (
        <Table
          game="clash"
          side={shared ? waiting[0] : round.caller}
          title={shared ? turnTitle(seat, waiting[0], names[waiting[0]], leads ? "lead" : "turn") : turnTitle(seat, round.caller, names[round.caller], "lead")}
          seat={seat}
          header={
            <>
              <h2 className="text-2xl" aria-live="polite">{title}</h2>
              <p className="mt-1.5">{note}</p>
            </>
          }
          strip={<Strip match={match} scores={trumpScores(match)} waiting={shared ? undefined : waiting} />}
          dock={dock}
        >
          {!mine && <OnTheTable match={match} waiting={waiting} />}
          {content}
          {!mine && !content && (
            <EmptyHand>
              {own ? "That was your last card. Everything turns over when the others have played." : holder === null ? "You're watching, so there is no hand to show." : "You're not in this Super Over. The cards turn over when everyone in it has played."}
            </EmptyHand>
          )}
        </Table>
      )}
    </Play>
  );
}

function Strip({ match, scores, waiting }: { match: ClashSession; scores: number[]; /** Who has yet to play, to mark those who have. Left out when there is nobody to wait for. */ waiting?: number[] }) {
  const { stage, players } = currentRound(match);
  const down = (side: number) => waiting && players.includes(side) && !waiting.includes(side);
  return (
    <Scores
      name="Rounds won"
      label={stage === 0 ? `Round ${match.rounds.length} of ${match.handSize}` : stageName(match)}
      players={match.names.map((name, side) => ({
        side,
        name,
        score: scores[side],
        mark: down(side) ? (
          <SideTint side={side}>
            <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-mark text-white"><Check className="size-3" strokeWidth={4} aria-hidden="true" /><span className="sr-only">Has played.</span></span>
          </SideTint>
        ) : undefined,
      }))}
    />
  );
}

/** A place for everyone's card: an outline until it is down, then its back. */
function OnTheTable({ match, waiting }: { match: ClashSession; waiting: number[] }) {
  return (
    <section className="pt-1 pb-6">
      <h3 className="mb-2 text-lg">On the table</h3>
      <ul className="grid auto-rows-fr grid-cols-2 gap-1.5 sm:grid-cols-3">
        {currentRound(match).players.map((side) => {
          const down = !waiting.includes(side);
          return (
            <SideTint key={side} side={side}>
              <li className={cn("flex min-h-19 min-w-0 items-center gap-3 rounded-2xl border-2 px-3 py-2 transition-colors duration-200", down ? "border-ink bg-ink text-white" : "border-dashed border-mark text-ink")}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{match.names[side]}</span>
                  <span className="block text-sm">{down ? "Card down" : "Choosing…"}</span>
                </span>
                {down && <Check className="size-5 shrink-0" aria-hidden="true" />}
              </li>
            </SideTint>
          );
        })}
      </ul>
    </section>
  );
}

/** Where the hand was, or would be. */
const EmptyHand = ({ children }: { children: React.ReactNode }) => (
  <div className="flex flex-col items-center rounded-2xl bg-mist px-6 py-8 text-center">
    <div aria-hidden="true" className="relative mb-5 h-20 w-28">
      {[-16, 0, 16].map((deg) => (
        <span key={deg} style={{ transform: `rotate(${deg}deg)` }} className="absolute inset-y-0 left-7 w-14 origin-bottom rounded-xl border-2 border-dashed border-mark bg-white" />
      ))}
    </div>
    <p className="max-w-xs">{children}</p>
  </div>
);

/** The hand, and what the player is about to do with it. */
function Play({
  hand,
  format,
  leading,
  mine,
  busy,
  playAt,
  onPlay,
  children,
}: {
  hand: StatCard[];
  format: string;
  /** They lead this round, so they name the number. */
  leading: boolean;
  mine: boolean;
  busy: boolean;
  playAt: number | null;
  onPlay: (cardId: string, stat: TrumpStatId | null) => void;
  children: (content: React.ReactNode, dock: React.ReactNode) => React.ReactNode;
}) {
  // The third card, so that some peek out on both sides.
  const [index, setIndex] = useState(2);
  /** They have picked something themselves. The card that happened to be in front doesn't count. */
  const [chosen, setChosen] = useState(false);
  const [picked, setPicked] = useState<TrumpStatId | null>(null);
  const front = Math.min(index, hand.length - 1);
  const card = hand[front] as StatCard | undefined;
  const stat = leading && mine && picked ? trumpStat(picked) : null;
  const blank = !!stat && !!card && stat.value(card) === null;
  const ready = mine && !busy && (!leading || (!!stat && !blank));

  const pickCard = (i: number) => {
    setIndex(i);
    setChosen(true);
  };
  const send = () => card && onPlay(card.id, stat && stat.id);

  // Out of time with a card picked: that is the one to play. Without one, the server picks.
  const timeUp = useEffectEvent(() => {
    if (ready && (leading || chosen)) send();
  });
  useEffect(() => {
    if (!mine || playAt === null) return;
    const timer = setTimeout(timeUp, Math.max(0, playAt - Date.now()));
    return () => clearTimeout(timer);
  }, [mine, playAt]);

  return children(
    card && (
      <div className="grid gap-x-12 gap-y-5 pt-1 lg:grid-cols-[22rem_1fr]">
        <CardFan hand={hand} front={front} format={format} stat={stat?.id ?? null} onFront={pickCard} onStat={leading && mine ? setPicked : undefined} />
        <section>
          <h3 className="mb-2 text-lg">Your hand <span className="font-normal text-quiet">{stat ? stat.label.toLowerCase() : hand.length}</span></h3>
          <ul className="grid auto-rows-fr grid-cols-2 gap-1.5 sm:grid-cols-3">
            {hand.map((c, i) => (
              <li key={c.id} className="min-w-0">
                <button
                  type="button"
                  aria-current={i === front || undefined}
                  onClick={() => pickCard(i)}
                  className={cn("flex h-full min-h-13 w-full items-center justify-between gap-2 rounded-2xl px-3 py-2 text-left transition-colors duration-150", i === front ? "bg-tint ring-2 ring-ink ring-inset" : "bg-mist hover:bg-tint")}
                >
                  <span className="line-clamp-2 min-w-0 text-sm leading-tight font-medium wrap-anywhere">{c.name}</span>
                  {stat && <span className="shrink-0 font-semibold">{statText(stat, c)}</span>}
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    ),
    mine && card && (
      <Dock>
        <Button className="min-w-0 flex-1" disabled={!ready} onClick={send}>
          <span className="truncate">{leading && !stat ? "Tap a number on a card" : blank ? "No record. Pick another card" : `Play ${card.name}`}</span>
        </Button>
      </Dock>
    ),
  );
}

/** The cards turn over one by one, from the worst to the best, and then it says who won. */
function RoundOver({ match, seat, onNext }: { match: ClashSession; seat: Seat; onNext: () => void }) {
  const round = currentRound(match);
  const { names } = match;
  const { winner, players } = round;
  const n = players.length;
  const [turned, setTurned] = useState(0);
  const over = turned >= n;
  const won = winner !== null && (seat.viewer === undefined || seat.viewer === winner);
  useEffect(() => {
    let up = 0;
    const id = setInterval(() => {
      setTurned(++up);
      if (up < n) return;
      clearInterval(id);
      if (won) play("right");
    }, Math.min(TURN_MS, ALL_TURNED_MS / n));
    return () => clearInterval(id);
  }, [n, won]);

  const stat = trumpStat(round.stat!);
  const clock = sideOnClock({ game: "clash", session: match })!;
  const mine = isMine(seat, clock);
  const next = nextClash(match);
  const hand = seat.viewer == null ? null : match.hands[seat.viewer];
  // The one on the table counts once it has been won.
  const rounds = over ? match.rounds : match.rounds.slice(0, -1);
  return (
    <Table
      game="clash"
      side={over && winner !== null ? winner : round.caller}
      title={turnTitle(seat, round.caller, names[round.caller], "lead")}
      seat={seat}
      header={
        <>
          <h2 className="text-3xl" aria-live="polite">{!over ? `${names[round.caller]} named ${stat.label.toLowerCase()}` : winner === null ? "Level, so nobody wins it" : `${names[winner]} wins the round`}</h2>
          <p className="mt-2">{stat.label}. {winsBy(stat)}.{over && !mine && ` ${names[clock]} ${next.kind === "finish" ? "ends the match" : "leads the next round"}.`}</p>
        </>
      }
      strip={<Strip match={match} scores={trumpScores({ names, rounds })} />}
      dock={over && mine && <Dock><Button className="flex-1" disabled={seat.busy} onClick={onNext}>{next.kind === "finish" ? "See result" : next.stage > round.stage ? "Super Over" : "Next round"}</Button></Dock>}
    >
      <Reveal round={round} names={names} stat={stat} turned={turned} />
      <div className="mt-6 grid gap-x-12 gap-y-6 lg:grid-cols-2">
        {hand && next.kind !== "finish" && (
          <section>
            <h3 className="mb-2 text-lg">Your hand <span className="font-normal text-quiet">{hand.length}</span></h3>
            {hand.length > 0 ? (
              <ul className="grid auto-rows-fr grid-cols-2 gap-1.5">
                {hand.map((c) => <li key={c.id} className="flex min-h-13 min-w-0 items-center rounded-2xl bg-mist px-3 py-2 text-sm leading-tight font-medium wrap-anywhere">{c.name}</li>)}
              </ul>
            ) : (
              <EmptyHand>{over && next.kind === "round" && next.players.includes(seat.viewer!) ? "You've played every card. New ones are dealt for the Super Over." : "You've played every card."}</EmptyHand>
            )}
          </section>
        )}
        {rounds.length > 0 && (
          <section>
            <h3 className="mb-1 text-lg">Rounds so far</h3>
            <ol className="divide-y divide-line">
              {rounds.map((r, i) => (
                <li key={i} className="flex min-h-11 items-center justify-between gap-4 py-2 text-sm">
                  <span className="text-quiet">{r.stage > 0 ? "Super Over" : `Round ${i + 1}`}, {trumpStat(r.stat!).label.toLowerCase()}</span>
                  {r.winner === null ? <span className="text-quiet">Level</span> : <span className="flex min-w-0 items-center gap-1.5 font-semibold"><SideDot side={r.winner} /> <span className="truncate">{names[r.winner]}</span></span>}
                </li>
              )).reverse()}
            </ol>
          </section>
        )}
      </div>
    </Table>
  );
}

/** Every card that was played, best first. The ones still to turn over give nothing away. */
function Reveal({ round, names, stat, turned }: { round: CardRound; names: string[]; stat: TrumpStat; /** How many are face up, from the bottom. */ turned: number }) {
  const worth = (card: StatCard) => {
    const value = stat.value(card);
    return value === null ? -Infinity : stat.better === "high" ? value : -value;
  };
  const played = round.cards.map((card, i) => ({ card: card!, side: round.players[i] })).sort((a, b) => (worth(a.card) === worth(b.card) ? 0 : worth(b.card) - worth(a.card)));
  return (
    <ol>
      {played.map(({ card, side }, i) =>
        i >= played.length - turned ? (
          <li key={side} className={cn(ROW, "animate-roll-in")}>
            <SideMark side={side} name={names[side]} />
            <RowText name={card.name} note={names[side]} />
            <Chip value={statText(stat, card)} unit={round.winner === side ? "wins" : undefined} strong={round.winner === side} />
          </li>
        ) : (
          <li key={side} className={ROW}>
            <span className="sr-only">A card still face down</span>
            <span aria-hidden="true" className="size-11 shrink-0 rounded-full bg-mist" />
            <span aria-hidden="true" className="flex-1 space-y-2"><span className="block h-4 w-36 max-w-full rounded-full bg-mist" /><span className="block h-3 w-20 rounded-full bg-mist" /></span>
            <Chip value="?" />
          </li>
        ),
      )}
    </ol>
  );
}
