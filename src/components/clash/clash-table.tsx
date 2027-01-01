"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { CardFan } from "./card-fan";
import { Dock } from "@/components/layout/screen";
import { isMine, Scores, Table, turnTitle, type Seat } from "@/components/play/table";
import { stageName, statText } from "@/components/trumps/trump-table";
import { Button } from "@/components/ui/button";
import { Chip, ROW, RowText, SideMark } from "@/components/ui/row";
import { nextClash, roundShown, sideToPlayCard, type ClashSession } from "@/domain/clash/clash";
import type { StatCard } from "@/domain/cards/cards";
import { FORMATS } from "@/domain/config/formats";
import { sideOnClock } from "@/domain/match/match";
import { currentRound, trumpScores, trumpStat, type TrumpRound, type TrumpStat, type TrumpStatId } from "@/domain/trumps/trumps";
import { cn } from "@/lib/utils";

const winsBy = (stat: TrumpStat) => (stat.better === "high" ? "Highest wins" : "Lowest wins");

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
  const scores = trumpScores(match);
  const stat = round.stat && trumpStat(round.stat);
  const strip = (
    <Scores
      name="Rounds won"
      label={round.stage === 0 ? `Round ${match.rounds.length} of ${match.handSize}` : stageName(match)}
      players={match.names.map((name, side) => ({ side, name, score: scores[side] }))}
    />
  );

  if (roundShown(match)) {
    const clock = sideOnClock({ game: "clash", session: match })!;
    const mine = isMine(seat, clock);
    const next = nextClash(match);
    return (
      <Table
        game="clash"
        side={round.winner ?? round.caller}
        title={`${match.names[round.caller]} named ${stat!.label.toLowerCase()}`}
        seat={seat}
        header={
          <>
            <h2 className="text-3xl" aria-live="polite">{round.winner === null ? "Level, so nobody wins it" : `${match.names[round.winner]} wins the round`}</h2>
            <p className="mt-2">{stat!.label}. {winsBy(stat!)}.{!mine && ` ${match.names[clock]} ${next.kind === "finish" ? "ends the match" : "leads the next round"}.`}</p>
          </>
        }
        strip={strip}
        dock={mine && <Dock><Button className="flex-1" disabled={seat.busy} onClick={onNext}>{next.kind === "finish" ? "See result" : next.stage > round.stage ? "Super Over" : "Next round"}</Button></Dock>}
      >
        <Reveal round={round} names={match.names} stat={stat!} />
      </Table>
    );
  }

  const side = sideToPlayCard(match);
  const mine = isMine(seat, side);
  // On their own phone, players can look through their cards at any time.
  const holder = seat.viewer === undefined ? side : seat.viewer;
  return (
    // A new hand, and a new round, start from the same place.
    <Play
      key={`${holder}:${match.rounds.length}`}
      hand={holder === null ? [] : match.hands[holder]}
      format={FORMATS[match.format].careerLabel}
      leading={!stat}
      mine={mine}
      busy={seat.busy}
      playAt={playAt}
      onPlay={onPlay}
    >
      {(content, dock) => (
        <Table
          game="clash"
          side={side}
          title={turnTitle(seat, side, match.names[side], round.stat ? "turn" : "lead")}
          seat={seat}
          header={
            stat ? (
              <>
                {/* Only whoever named the number may know it. The others find out when the cards are turned over. */}
                <h2 className="text-2xl" aria-live="polite">{mine ? "Answer with any card" : seat.viewer === round.caller ? `You named ${stat.label.toLowerCase()}` : `${match.names[side]} is choosing a card`}</h2>
                <p className="mt-1.5">{seat.viewer === round.caller ? "Nobody else knows yet." : `${match.names[round.caller]}'s number is secret until every card is down.`} {round.cards.length} of {round.players.length} played.</p>
              </>
            ) : (
              <>
                <h2 className="text-2xl" aria-live="polite">{mine ? "Play a card and name a number in secret" : `${match.names[side]} is choosing a card and a number`}</h2>
                <p className="mt-1.5">{mine ? "The others" : "Everyone else"} won&apos;t see the number until every card is down.</p>
              </>
            )
          }
          strip={strip}
          dock={dock}
        >
          {content}
        </Table>
      )}
    </Play>
  );
}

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
  /** Nobody has named a number yet, so whoever plays now does. */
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
  const play = () => card && onPlay(card.id, stat && stat.id);

  // Out of time with a card picked: that is the one to play. Without one, the server picks.
  const timeUp = useEffectEvent(() => {
    if (ready && (leading || chosen)) play();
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
        <Button className="min-w-0 flex-1" disabled={!ready} onClick={play}>
          <span className="truncate">{leading && !stat ? "Tap a number on a card" : blank ? "No record. Pick another card" : `Play ${card.name}`}</span>
        </Button>
      </Dock>
    ),
  );
}

/** Every card that was played, best first. */
function Reveal({ round, names, stat }: { round: TrumpRound; names: string[]; stat: TrumpStat }) {
  const worth = (card: StatCard) => {
    const value = stat.value(card);
    return value === null ? -Infinity : stat.better === "high" ? value : -value;
  };
  const played = round.cards.map((card, i) => ({ card, side: round.players[i] })).sort((a, b) => (worth(a.card) === worth(b.card) ? 0 : worth(b.card) - worth(a.card)));
  return (
    <ol>
      {played.map(({ card, side }) => (
        <li key={side} className={ROW}>
          <SideMark side={side} name={names[side]} />
          <RowText name={card.name} note={names[side]} />
          <Chip value={statText(stat, card)} unit={round.winner === side ? "wins" : undefined} strong={round.winner === side} />
        </li>
      ))}
    </ol>
  );
}
