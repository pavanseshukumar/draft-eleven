"use client";

import { ArrowDown, EyeOff } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { sideTone } from "@/components/duel/side-tone";
import { PageSkeleton } from "@/components/shared/loading";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { AbandonMatch } from "@/components/versus/abandon-match";
import { ResultBanner, ScoreStrip, TurnBanner } from "@/components/versus/match-bits";
import { ChoiceRow, MatchSetup } from "@/components/versus/match-setup";
import { loadCardSet } from "@/components/versus/use-card-set";
import { yearsLabel, type StatCard } from "@/domain/cards/cards";
import { FORMATS, type Format } from "@/domain/config/formats";
import { TRUMPS } from "@/domain/config/game-config";
import { randomSeed } from "@/domain/rng";
import {
  abandonTrumps,
  advance,
  callBlocked,
  callStat,
  createTrumps,
  currentRound,
  nextStep,
  TRUMP_STATS,
  trumpScores,
  trumpStat,
  trumpWinners,
  type TrumpRound,
  type TrumpSession,
  type TrumpStat,
  type TrumpStatId,
} from "@/domain/trumps/trumps";
import { num } from "@/lib/format";
import { cn } from "@/lib/utils";
import { trumpStore } from "@/persistence/duel-store";
import { currentMatch } from "@/persistence/match-store";
import { newId } from "@/persistence/repository";

const now = () => new Date().toISOString();

interface Setup {
  format: Format;
  names: string[];
  callsEach: number;
}

const setupOf = (m: TrumpSession): Setup => ({ format: m.format, names: m.names, callsEach: m.callsEach });

const show = (stat: TrumpStat, card: StatCard) =>
  `${num(stat.value(card), stat.digits)}${stat.id === "highScore" && card.highScoreNotOut ? "*" : ""}`;

export function TrumpRoom({ formats }: { formats: Format[] }) {
  const matches = useSyncExternalStore(trumpStore.subscribe, trumpStore.getAll, trumpStore.getServer);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [callsEach, setCallsEach] = useState<number>(TRUMPS.callOptions[1]);
  if (!matches) return <PageSkeleton />;
  const match = currentMatch(matches);

  const start = async (values: Setup) => {
    const { cards } = await loadCardSet(values.format);
    const created = createTrumps(newId(), randomSeed(), values.names, cards, now(), values);
    if (match?.status === "in-progress") trumpStore.save(abandonTrumps(match, now()));
    trumpStore.save(created);
    setSetup(null);
  };
  const openSetup = (m: TrumpSession) => {
    setCallsEach(m.callsEach);
    setSetup(setupOf(m));
  };

  const playing = match && !setup;
  const header = (
    <PageHeader
      eyebrow={playing ? `Versus · ${FORMATS[match.format].label}` : "Versus"}
      title="Trump Cards"
      description="Call the stat you think wins, then turn the cards over. The best number takes the point."
      actions={
        playing && match.status === "in-progress" ? (
          <AbandonMatch
            description="The match ends here with no result. You can then start a new one."
            onAbandon={() => {
              trumpStore.save(abandonTrumps(match, now()));
              openSetup(match);
            }}
          />
        ) : undefined
      }
    />
  );

  if (!playing) {
    return (
      <>
        {header}
        <MatchSetup
          formats={formats}
          initial={setup ?? undefined}
          playerCounts={Array.from({ length: TRUMPS.maxPlayers - TRUMPS.minPlayers + 1 }, (_, i) => TRUMPS.minPlayers + i)}
          startLabel="Deal the cards"
          extra={
            <ChoiceRow
              label="Calls each"
              value={callsEach}
              options={TRUMPS.callOptions.map((n) => ({ value: n as number, label: String(n) }))}
              onChange={setCallsEach}
            />
          }
          rules={[
            "Each round, everyone is dealt one player with their career stats in the format you choose.",
            "The player on the call sees only their own card and names a stat. Then all the cards are turned over.",
            "The best number wins a point: the highest, or the lowest for bowling average and economy.",
            "Players take turns to call, and each stat can be called only once per player. Save your good ones.",
            "If the best number is shared, nobody gets the point.",
            "Level at the end? A Super Over gives each leader one more call.",
            "A dash means we don't have that number for the player. It can't be called and never wins.",
          ]}
          onStart={(v) => start({ ...v, callsEach })}
          onCancel={match ? () => setSetup(null) : undefined}
        />
      </>
    );
  }

  const act = (f: () => TrumpSession) => {
    try {
      trumpStore.save(f());
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "That didn't work.");
    }
  };

  const scores = trumpScores(match);
  const round = currentRound(match);
  const scoreEntries = match.names.map((name, i) => ({ name, score: scores[i] }));

  if (match.status === "finished") {
    const winners = trumpWinners(match);
    const winner = winners.length === 1 ? winners[0] : null;
    const rest = scores.filter((_, i) => i !== winner);
    return (
      <>
        {header}
        <ResultBanner
          winner={winner}
          eyebrow={`Final result · ${FORMATS[match.format].label}`}
          title={winner === null ? "It's a draw" : `${match.names[winner]} wins`}
          detail={
            winner === null
              ? `${winners.map((w) => match.names[w]).join(" and ")} finish level on ${scores[winners[0]]}.`
              : `${scores[winner]}–${Math.max(...rest)}${round.stage > 0 ? " after a Super Over" : ""}, in ${match.rounds.length} rounds.`
          }
          onRematch={() => {
            const same = setupOf(match);
            start({ ...same, names: [...same.names.slice(1), same.names[0]] }).catch((e: Error) => toast.error(e.message));
          }}
          onNew={() => openSetup(match)}
        />
        <ScoreStrip entries={scoreEntries} active={winner} />
        <RoundList match={match} />
      </>
    );
  }

  const called = round.stat !== null;
  const next = called ? nextStep(match) : null;
  const caller = match.names[round.caller];
  const stageName = round.stage === 0 ? `Round ${match.rounds.length}` : round.stage === 1 ? "Super Over" : `Super Over ${round.stage}`;

  return (
    <>
      {header}
      {called ? (
        <TurnBanner
          side={round.winner ?? round.caller}
          eyebrow={`${trumpStat(round.stat!).label} · called by ${caller}`}
          title={round.winner === null ? "Level. No point." : `${match.names[round.winner]} takes the point`}
        >
          <Button
            size="lg"
            className="h-11 shrink-0 bg-navy px-4 font-semibold text-ivory hover:bg-navy/85"
            onClick={() => act(() => advance(match, now()))}
          >
            {next!.kind === "finish" ? "See result" : next!.stage > round.stage ? "Super Over" : "Next round"}
          </Button>
        </TurnBanner>
      ) : (
        <TurnBanner side={round.caller} eyebrow={`${stageName} · call a stat`} title={`${caller}'s call`} />
      )}
      <ScoreStrip entries={scoreEntries} active={round.caller} />
      {called ? (
        <Reveal round={round} names={match.names} />
      ) : (
        <Calling match={match} round={round} onCall={(stat) => act(() => callStat(match, stat, now()))} />
      )}
    </>
  );
}

function CardHead({ card }: { card: StatCard }) {
  return (
    <div className="min-w-0">
      <h2 className="font-heading text-lg leading-tight font-extrabold break-words sm:text-2xl">{card.name}</h2>
      <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
        {card.teamsLabel} · <span className="tnum">{yearsLabel(card)}</span>
      </p>
    </div>
  );
}

function Calling({ match, round, onCall }: { match: TrumpSession; round: TrumpRound; onCall: (stat: TrumpStatId) => void }) {
  const own = round.cards[round.players.indexOf(round.caller)];
  const tone = sideTone(round.caller);
  const others = round.players.filter((p) => p !== round.caller);
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_260px]">
      <section className={cn("surface p-4 sm:p-6", tone.ring)} aria-label={`${match.names[round.caller]}'s card`}>
        <CardHead card={own} />
        <div className="mt-4 grid grid-cols-2 gap-2">
          {TRUMP_STATS.map((stat) => {
            const blocked = callBlocked(match, stat.id);
            return (
              <button
                key={stat.id}
                type="button"
                disabled={blocked !== null}
                onClick={() => onCall(stat.id)}
                className={cn(
                  "min-h-14 rounded-lg border border-input px-3 py-2 text-left transition-colors",
                  blocked ? "border-dashed opacity-50" : cn("cursor-pointer hover:bg-accent active:bg-accent", tone.soft),
                )}
              >
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  {stat.label}
                  {stat.better === "low" && (
                    <>
                      <ArrowDown className="size-3" aria-hidden="true" />
                      <span className="sr-only">(lowest wins)</span>
                    </>
                  )}
                  {blocked === "used" && <span className="ml-auto">Used</span>}
                </span>
                <span className="tnum block font-heading text-xl font-bold">{show(stat, own)}</span>
              </button>
            );
          })}
        </div>
        <p className="mt-3 flex items-center gap-1 text-xs text-muted-foreground">
          <ArrowDown className="size-3" aria-hidden="true" /> Lowest wins. Everywhere else, highest wins.
        </p>
      </section>
      <div className={cn("grid content-start gap-2 lg:grid-cols-1", others.length > 1 ? "grid-cols-2" : "grid-cols-1")}>
        {others.map((p) => (
          <div key={p} className="surface flex items-center gap-3 border-dashed p-4">
            <EyeOff className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <p className="min-w-0 text-sm">
              <span className={cn("block truncate font-semibold", sideTone(p).text)}>{match.names[p]}</span>
              <span className="text-muted-foreground">Card face down</span>
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function Reveal({ round, names }: { round: TrumpRound; names: string[] }) {
  const called = trumpStat(round.stat!);
  return (
    <ul className={cn("grid grid-cols-2 gap-3", round.players.length === 3 && "sm:grid-cols-3", round.players.length === 4 && "lg:grid-cols-4")}>
      {round.players.map((p, i) => {
        const card = round.cards[i];
        const tone = sideTone(p);
        const won = round.winner === p;
        return (
          <li key={p} className={cn("surface min-w-0 animate-in p-3 duration-300 fade-in-0 zoom-in-95 sm:p-5", won && cn(tone.ring, tone.soft))}>
            <p className={cn("mb-2 truncate text-xs font-bold", tone.text)}>{names[p]}</p>
            <CardHead card={card} />
            <div className={cn("my-3 rounded-lg px-3 py-2", won ? tone.solid : "bg-secondary")}>
              <p className="text-xs opacity-80">{called.label}</p>
              <p className="tnum font-heading text-2xl font-extrabold sm:text-3xl">{show(called, card)}</p>
            </div>
            <dl className="space-y-1 text-xs sm:text-sm">
              {TRUMP_STATS.filter((s) => s.id !== called.id).map((s) => (
                <div key={s.id} className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">{s.label}</dt>
                  <dd className="tnum font-semibold">{show(s, card)}</dd>
                </div>
              ))}
            </dl>
          </li>
        );
      })}
    </ul>
  );
}

function RoundList({ match }: { match: TrumpSession }) {
  return (
    <section aria-labelledby="rounds-h">
      <h2 id="rounds-h" className="mb-3 font-heading text-lg font-bold">Round by round</h2>
      <ol className="surface divide-y divide-border">
        {match.rounds.map((r, i) => {
          const stat = trumpStat(r.stat!);
          return (
            <li key={i} className="px-4 py-3 text-sm">
              <p className="text-xs text-muted-foreground">
                {r.stage > 0 ? "Super Over" : `Round ${i + 1}`} · {match.names[r.caller]} called {stat.label}
                {r.winner === null && " · level"}
              </p>
              <ul className="mt-1 flex flex-wrap gap-x-5 gap-y-0.5">
                {r.players.map((p, j) => (
                  <li key={p} className={cn(r.winner === p ? cn("font-semibold", sideTone(p).text) : "text-muted-foreground")}>
                    {r.cards[j].name} <span className="tnum">{show(stat, r.cards[j])}</span>
                    {r.winner === p && <span className="sr-only"> (won by {match.names[p]})</span>}
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
