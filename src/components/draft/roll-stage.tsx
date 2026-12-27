"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Dices, Lock, RefreshCw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { FranchiseBadge } from "@/components/brand/franchise-badge";
import { Button } from "@/components/ui/button";
import type { FormatConfig } from "@/domain/config/formats";
import type { DraftRoll } from "@/domain/draft/draft";
import type { Franchise } from "@/domain/types";
import { cn } from "@/lib/utils";

export type RollPhase = "idle" | "rolling-team" | "rolling-season" | "revealed";

/**
 * Two-step reveal: the franchise settles first, then the season. A country is one step. Short,
 * deliberate and skipped for reduced-motion users — not a slot machine.
 * The phase is derived from the roll and timers; nothing is re-rolled.
 */
export function useRollReveal(roll: DraftRoll | null, animate: boolean, hasSeasons: boolean, revealKey?: string): RollPhase {
  const reduce = useReducedMotion();
  const [stage, setStage] = useState<{ key: string; phase: "rolling-season" | "revealed" } | null>(null);
  // Several drafts can share roll indexes (versus drafts), so callers may pass their own key.
  const key = roll ? (revealKey ?? String(roll.index)) : null;
  useEffect(() => {
    if (key === null || !animate || reduce) return;
    if (!hasSeasons) {
      const t = setTimeout(() => setStage({ key, phase: "revealed" }), 1300);
      return () => clearTimeout(t);
    }
    const t1 = setTimeout(() => setStage({ key, phase: "rolling-season" }), 1100);
    const t2 = setTimeout(() => setStage({ key, phase: "revealed" }), 2000);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [key, animate, reduce, hasSeasons]);
  if (key === null) return "idle";
  if (!animate || reduce) return "revealed";
  if (!stage || stage.key !== key) return "rolling-team";
  return stage.phase;
}

function Ticker<T>({ items, render, active, final }: { items: T[]; render: (t: T) => React.ReactNode; active: boolean; final: T }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setI((x) => (x + 1) % items.length), 85);
    return () => clearInterval(id);
  }, [active, items.length]);
  const current = active ? items[i] : final;
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.div
        key={active ? `t-${i}` : "final"}
        initial={{ y: active ? 14 : 22, opacity: 0, filter: active ? "blur(2px)" : "blur(0px)" }}
        animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
        exit={{ y: -14, opacity: 0 }}
        transition={active ? { duration: 0.08 } : { type: "spring", stiffness: 380, damping: 26 }}
      >
        {render(current)}
      </motion.div>
    </AnimatePresence>
  );
}

export function RollStage({
  roll,
  phase,
  format,
  franchises,
  seasons,
  canRoll,
  rollBlockedReason,
  rollsRemaining,
  rerollsRemaining,
  onRoll,
  onReroll,
  busy,
  summary,
  heading,
}: {
  roll: DraftRoll | null;
  phase: RollPhase;
  format: FormatConfig;
  franchises: Franchise[];
  seasons: number[];
  canRoll: boolean;
  rollBlockedReason?: string;
  rollsRemaining: number;
  rerollsRemaining: number;
  onRoll: () => void;
  onReroll: () => void;
  busy: boolean;
  summary?: React.ReactNode;
  /** Overrides the "Your roll" label, e.g. with the duelling player's name. */
  heading?: string;
}) {
  const franchise = useMemo(() => franchises.find((f) => f.id === roll?.franchiseId) ?? null, [franchises, roll]);
  const showRoll = phase !== "idle" && roll && franchise;
  const canReroll = phase === "revealed" && rerollsRemaining > 0;
  /** A roll is waiting for a pick. Phones drop the locked ROLL button to keep the player list close. */
  const picking = !canRoll && phase === "revealed";

  return (
    <section
      aria-labelledby="roll-heading"
      className="surface relative overflow-hidden"
      style={
        showRoll && phase === "revealed"
          ? { boxShadow: `inset 0 3px 0 0 ${franchise!.primary}` }
          : undefined
      }
    >
      {showRoll && phase === "revealed" && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.10]"
          style={{ background: `radial-gradient(600px 220px at 15% 0%, ${franchise!.primary}, transparent 70%)` }}
        />
      )}
      <div className="relative flex flex-col gap-4 p-4 sm:gap-6 sm:p-6 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0 flex-1">
          <h2 id="roll-heading" className="eyebrow mb-2 sm:mb-3">
            {phase === "idle" ? "Next pick" : phase === "revealed" ? (heading ?? "Your roll") : "Rolling…"}
          </h2>

          {!showRoll ? (
            <div>
              <p className="font-heading text-xl font-bold sm:text-2xl">
                {format.hasSeasons ? "Roll a franchise and a season" : "Roll a country"}
              </p>
              <p className="mt-1 hidden text-sm text-muted-foreground sm:block">
                The roll picks only {format.hasSeasons ? "a team and a year" : "a country"}. You choose the player — and the open position they
                fill.
              </p>
            </div>
          ) : (
            <div className="flex items-center gap-4 sm:gap-5" aria-live="polite">
              <div className="h-14 sm:h-24">
                <Ticker
                  items={franchises}
                  active={phase === "rolling-team"}
                  final={franchise!}
                  render={(f) => <FranchiseBadge short={f.short} primary={f.primary} secondary={f.secondary} size="xl" className="max-sm:size-14 max-sm:text-sm" />}
                />
              </div>
              {!format.hasSeasons ? (
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-muted-foreground sm:text-base">{format.label} careers</p>
                  <div className="h-10 overflow-hidden sm:h-16">
                    <Ticker
                      items={franchises}
                      active={phase === "rolling-team"}
                      final={franchise!}
                      render={(f) => (
                        <p className={cn("truncate font-heading text-3xl leading-10 font-extrabold sm:text-5xl sm:leading-16", phase === "revealed" ? "text-gold" : "text-ivory/70")}>
                          {f.names[0].name}
                        </p>
                      )}
                    />
                  </div>
                  {phase === "revealed" && <span className="sr-only">Rolled {roll!.teamName}.</span>}
                </div>
              ) : (
              <div className="min-w-0">
                <div className="h-7 overflow-hidden sm:h-8">
                  <Ticker
                    items={franchises}
                    active={phase === "rolling-team"}
                    final={franchise!}
                    render={(f) => (
                      <p className="truncate font-heading text-lg font-bold sm:text-2xl">
                        {f.id === franchise!.id && phase !== "rolling-team" ? roll!.teamName : f.names[f.names.length - 1].name}
                      </p>
                    )}
                  />
                </div>
                <div className="h-12 overflow-hidden sm:h-14">
                  {phase === "rolling-team" ? (
                    <p className="tnum font-heading text-4xl font-extrabold text-muted-foreground/40 sm:text-5xl">····</p>
                  ) : (
                    <Ticker
                      items={seasons}
                      active={phase === "rolling-season"}
                      final={roll!.season}
                      render={(y) => (
                        <p className={cn("tnum font-heading text-4xl font-extrabold sm:text-5xl", phase === "revealed" ? "text-gold" : "text-ivory/70")}>
                          {y}
                        </p>
                      )}
                    />
                  )}
                </div>
                {phase === "revealed" && (
                  <span className="sr-only">
                    Rolled {roll!.teamName}, {roll!.season} season.
                  </span>
                )}
              </div>
              )}
            </div>
          )}
        </div>

        <div className={cn("flex shrink-0 flex-col items-stretch gap-2 md:items-end", picking && !canReroll && "max-md:hidden")}>
          <Button
            size="lg"
            onClick={onRoll}
            disabled={!canRoll || busy}
            aria-describedby="roll-help"
            className={cn(
              "h-14 w-full min-w-44 gap-2.5 px-8 md:w-auto font-heading text-base font-extrabold tracking-[0.2em] shadow-[0_8px_30px_-10px_color-mix(in_oklab,var(--primary)_60%,transparent)] transition-transform hover:-translate-y-0.5 disabled:shadow-none",
              picking && "max-md:hidden",
            )}
          >
            {canRoll ? <Dices className="size-5" /> : <Lock className="size-4" />}
            ROLL
          </Button>
          {phase === "revealed" && (
            <Button
              variant="outline"
              onClick={onReroll}
              disabled={!canReroll || busy}
              className="h-11 min-w-44 gap-2 font-semibold"
            >
              <RefreshCw className="size-4" />
              Reroll
              <span className="tnum font-normal text-muted-foreground">
                {rerollsRemaining} left
              </span>
            </Button>
          )}
          <p id="roll-help" className={cn("text-center text-xs text-muted-foreground md:text-right", picking && "max-md:hidden")}>
            {canRoll ? (
              <>
                <span className="tnum font-semibold text-foreground">{rollsRemaining}</span> draft opportunities ·{" "}
                <span className="tnum font-semibold text-foreground">{rerollsRemaining}</span>{" "}
                {rerollsRemaining === 1 ? "reroll" : "rerolls"} left
              </>
            ) : canReroll ? (
              `Draft a player, or reroll the ${format.hasSeasons ? "team and season" : "country"}.`
            ) : (
              rollBlockedReason
            )}
          </p>
        </div>
      </div>
      {summary && phase === "revealed" && <div className="relative border-t border-border px-4 py-2.5 sm:px-6 sm:py-3">{summary}</div>}
    </section>
  );
}
