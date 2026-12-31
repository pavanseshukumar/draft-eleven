"use client";

import { Fragment } from "react";
import { Bar } from "@/components/layout/screen";
import { isMine, Table, turnTitle, type Seat } from "@/components/play/table";
import { Button } from "@/components/ui/button";
import { SideDot } from "@/components/ui/row";
import { yearsLabel, type StatCard } from "@/domain/cards/cards";
import { FORMATS } from "@/domain/config/formats";
import { sideOnClock } from "@/domain/match/match";
import {
  callBlocked,
  currentRound,
  nextStep,
  TRUMP_STATS,
  trumpScores,
  trumpStat,
  type TrumpRound,
  type TrumpSession,
  type TrumpStat,
  type TrumpStatId,
} from "@/domain/trumps/trumps";
import { num } from "@/lib/format";
import { cn } from "@/lib/utils";

export const statText = (stat: TrumpStat, card: StatCard) =>
  `${num(stat.value(card), stat.digits)}${stat.id === "highScore" && card.highScoreNotOut ? "*" : ""}`;

const stageName = (match: TrumpSession) => {
  const { stage } = currentRound(match);
  return stage === 0 ? `Round ${match.rounds.length}` : stage === 1 ? "Super Over" : `Super Over ${stage}`;
};

const CardHeader = ({ card, format }: { card: StatCard; format: string }) => (
  <>
    <p className="text-lg font-medium">{card.teamsLabel}</p>
    <h2 className="mt-0.5 text-3xl break-words">{card.name}</h2>
    <p className="mt-1.5">{format}, {yearsLabel(card)}</p>
  </>
);

export function TrumpTable({ match, seat, onCall, onNext }: { match: TrumpSession; seat: Seat; onCall: (stat: TrumpStatId) => void; onNext: () => void }) {
  const round = currentRound(match);
  const scores = trumpScores(match);
  const clock = sideOnClock({ game: "trumps", session: match })!;
  const mine = isMine(seat, clock);

  const bar = (action?: React.ReactNode) => (
    <Bar className="flex items-center gap-4 p-3 pl-5">
      <ul aria-label="Points" className="flex min-w-0 flex-1 flex-wrap gap-x-5 gap-y-0.5 text-sm">
        {match.names.map((name, i) => (
          <li key={i} className="flex max-w-full min-w-0 items-baseline gap-1.5">
            <span className="truncate">{name}</span> <strong className="tnum text-lg font-semibold text-bright">{scores[i]}</strong>
          </li>
        ))}
      </ul>
      {action ?? <span className="shrink-0 pr-2 text-sm">{stageName(match)}</span>}
    </Bar>
  );

  if (round.stat) {
    const stat = trumpStat(round.stat);
    const next = nextStep(match);
    const label = next.kind === "finish" ? "See result" : next.stage > round.stage ? "Super Over" : "Next round";
    return (
      <Table
        game="trumps"
        side={round.winner ?? round.caller}
        title={`${match.names[round.caller]} called ${stat.label.toLowerCase()}`}
        seat={seat}
        header={
          <>
            <h2 className="text-3xl" aria-live="polite">{round.winner === null ? "Level, so no point" : `${match.names[round.winner]} takes the point`}</h2>
            {!mine && <p className="mt-2">{match.names[clock]} {next.kind === "finish" ? "ends the match" : "deals the next round"}.</p>}
          </>
        }
        bar={bar(mine ? <Button variant="white" disabled={seat.busy} onClick={onNext}>{label}</Button> : undefined)}
      >
        <Reveal round={round} names={match.names} />
      </Table>
    );
  }

  const caller = round.caller;
  // On their own phone, players wait with their own card in view.
  const holder = seat.viewer !== undefined && seat.viewer !== null && round.players.includes(seat.viewer) ? seat.viewer : seat.viewer === null ? null : caller;
  const card = holder === null ? null : round.cards[round.players.indexOf(holder)];
  return (
    <Table
      game="trumps"
      side={caller}
      title={turnTitle(seat, caller, match.names[caller], "call")}
      seat={seat}
      header={card ? <CardHeader card={card} format={FORMATS[match.format].careerLabel} /> : <h2 className="text-3xl">{match.names[caller]} is choosing a number</h2>}
      bar={bar()}
    >
      {card && (
        <>
          <p className="pt-3 pb-3 text-sm text-quiet">
            {mine ? "Tap the number you think beats everyone else's." : `This is your card. ${match.names[caller]} is choosing a number.`}
          </p>
          <ul className="grid auto-rows-fr grid-cols-2 gap-2 sm:grid-cols-5">
            {TRUMP_STATS.map((stat) => {
              const blocked = mine ? callBlocked(match, stat.id) : null;
              const body = (
                <>
                  <span className="block text-sm text-quiet">{stat.label}</span>
                  <span className="block text-xl font-semibold">{statText(stat, card)}</span>
                  {(blocked === "used" || stat.better === "low") && <span className="block text-xs text-quiet">{blocked === "used" ? "Already called" : "Lowest wins"}</span>}
                </>
              );
              const box = "flex h-full w-full flex-col justify-center rounded-2xl bg-mist px-4 py-2.5 text-left";
              return (
                <li key={stat.id}>
                  {mine ? (
                    <button
                      type="button"
                      disabled={blocked !== null || seat.busy}
                      onClick={() => onCall(stat.id)}
                      className={cn(box, "transition-[background-color,scale] duration-150 hover:bg-tint active:scale-[0.98]", blocked && "bg-transparent opacity-60 ring-1 ring-line ring-inset")}
                    >
                      {body}
                    </button>
                  ) : (
                    <div className={box}>{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Table>
  );
}

/**
 * Every card side by side, with the number that was called on top. Two cards are read outwards from the labels.
 * With more, a phone has no room for a column of labels, so each label sits above its numbers instead.
 */
function Reveal({ round, names }: { round: TrumpRound; names: string[] }) {
  const called = trumpStat(round.stat!);
  const many = round.players.length > 2;
  /** One cell per card, with the label between two cards or in front of more. */
  const cells = (label: React.ReactNode, card: (i: number) => React.ReactNode) => {
    const all = round.players.map((_, i) => card(i));
    return many ? [label, ...all] : [all[0], label, all[1]];
  };
  return (
    <div className={cn("relative pt-4", many && "max-sm:-mx-4")}>
      <table className={cn("tnum w-full table-fixed border-separate border-spacing-x-1.5 border-spacing-y-0", many && "max-sm:border-spacing-x-1")}>
        <colgroup>{cells(<col key="label" className={cn("w-24", many && "max-sm:hidden")} />, (i) => <col key={i} />)}</colgroup>
        <thead>
          <tr className="align-top">
            {cells(<td key="label" className={cn(many && "max-sm:hidden")} />, (i) => (
              <th key={i} scope="col" className="pb-3 font-normal">
                <span className="flex items-center justify-center gap-1.5 text-sm text-quiet"><SideDot side={round.players[i]} /> <span className="min-w-0 truncate">{names[round.players[i]]}</span></span>
                <span className={cn("mt-1 block text-base leading-snug font-semibold break-words", many && "max-sm:text-xs max-sm:tracking-tight")}>{round.cards[i].name}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[called, ...TRUMP_STATS.filter((s) => s.id !== called.id)].map((stat) => {
            const top = stat === called;
            return (
              <Fragment key={stat.id}>
                {many && (
                  <tr className="sm:hidden">
                    <th colSpan={round.players.length} className={cn("text-sm", top ? "pb-1.5 font-semibold" : "pt-3 font-normal text-quiet")}>{stat.label}</th>
                  </tr>
                )}
                <tr>
                  {cells(
                    <th key="label" scope="row" className={cn("px-1 text-sm font-normal", many ? "text-left max-sm:hidden" : "text-center", top ? "font-semibold" : "text-quiet")}>{stat.label}</th>,
                    (i) => {
                      const won = top && round.winner === round.players[i];
                      return (
                        <td key={i} className={cn("text-center", top ? cn("rounded-2xl py-4 text-2xl font-semibold", many && "max-sm:text-xl") : cn("h-11 text-lg", many && "max-sm:h-8"), won ? "bg-ink text-white" : top && "bg-mist")}>
                          {statText(stat, round.cards[i])}{won && <span className="sr-only"> wins</span>}
                        </td>
                      );
                    },
                  )}
                </tr>
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
