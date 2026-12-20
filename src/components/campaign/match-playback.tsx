"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { MatchResult } from "@/domain/simulation/types";

/**
 * Replays an already-simulated result over by over. The outcome is fixed
 * before playback starts (it is stored first), so this is presentation only.
 */
export function MatchPlayback({ result, teamA, teamB, onDone }: { result: MatchResult; teamA: string; teamB: string; onDone: () => void }) {
  const reduce = useReducedMotion();
  const totalOvers = result.innings[0].overRuns.length + result.innings[1].overRuns.length;
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (reduce) {
      onDone();
      return;
    }
    if (step >= totalOvers) {
      const t = setTimeout(onDone, 500);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setStep((s) => s + 1), 95);
    return () => clearTimeout(t);
  }, [step, totalOvers, reduce, onDone]);

  const show = (inn: 0 | 1) => {
    const offset = inn === 0 ? 0 : result.innings[0].overRuns.length;
    const n = Math.max(0, Math.min(result.innings[inn].overRuns.length, step - offset));
    const runs = result.innings[inn].overRuns.slice(0, n).reduce((a, b) => a + b, 0);
    const wkts = result.innings[inn].overWickets.slice(0, n).reduce((a, b) => a + b, 0);
    const complete = n === result.innings[inn].overRuns.length;
    return { runs: complete ? result.innings[inn].runs : runs, wkts, overs: n, active: n > 0 };
  };
  const nameOf = (side: "A" | "B") => (side === "A" ? teamA : teamB);

  return (
    <div className="surface p-5" aria-live="polite" aria-busy={step < totalOvers}>
      <p className="eyebrow mb-4">Simulating · seed {result.seed}</p>
      <div className="space-y-4">
        {([0, 1] as const).map((inn) => {
          const s = show(inn);
          return (
            <div key={inn} className={s.active ? "" : "opacity-40"}>
              <div className="flex items-baseline justify-between">
                <span className="font-heading font-bold">{nameOf(result.innings[inn].battingSide)}</span>
                <span className="tnum font-heading text-2xl font-extrabold">
                  {s.runs}/{s.wkts} <span className="text-sm font-medium text-muted-foreground">({s.overs} ov)</span>
                </span>
              </div>
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-secondary">
                <motion.div className="h-full bg-gold" animate={{ width: `${(s.overs / 20) * 100}%` }} transition={{ duration: 0.09 }} />
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-4 flex justify-end">
        <Button size="sm" variant="ghost" onClick={onDone}>Skip to result</Button>
      </div>
    </div>
  );
}
