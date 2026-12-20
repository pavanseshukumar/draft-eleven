"use client";

import { AlertTriangle } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RatingDelta } from "@/components/shared/stat";
import type { PoolEntry } from "@/domain/draft/draft";
import { ratingImpact } from "@/domain/rating/rating";
import { displayName, type SeasonPlayer } from "@/domain/types";
import { cn } from "@/lib/utils";

/**
 * Two steps: choose the position (only when several open positions fit),
 * then confirm. Selections are permanent, so the confirmation says so.
 */
interface Props {
  entry: PoolEntry | null;
  onCancel: () => void;
  onConfirm: (positionId: string) => void;
  busy: boolean;
  /** Players already in the XI. */
  team: SeasonPlayer[];
}

export function SelectDialog(props: Props) {
  if (!props.entry) return null;
  // Keyed by player so the steps reset for every new selection.
  return <SelectDialogInner key={props.entry.sp.key} {...props} entry={props.entry} />;
}

function SelectDialogInner({ entry, onCancel, onConfirm, busy, team }: Props & { entry: PoolEntry }) {
  const single = entry.openEligible.length === 1;
  const [positionId, setPositionId] = useState<string | null>(single ? entry.openEligible[0].id : null);
  const [step, setStep] = useState<"choose" | "confirm">(single ? "confirm" : "choose");
  const name = displayName(entry.sp.player);
  const position = entry.openEligible.find((p) => p.id === positionId);
  const impact = ratingImpact(team, entry.sp);
  const reasonFor = (id: string) => entry.matrix.find((m) => m.position.id === id)?.reason;

  return (
    <Dialog open={!!entry} onOpenChange={(o) => !o && !busy && onCancel()}>
      <DialogContent className="sm:max-w-md">
        {step === "choose" ? (
          <>
            <DialogHeader>
              <DialogTitle className="font-heading">Choose a position for {name}</DialogTitle>
              <DialogDescription>
                {name} is eligible for {entry.openEligible.length} open positions. A player fills exactly one.
              </DialogDescription>
            </DialogHeader>
            <fieldset>
              <legend className="sr-only">Open positions</legend>
              <div className="space-y-2">
                {entry.openEligible.map((p) => (
                  <label
                    key={p.id}
                    className={cn(
                      "flex cursor-pointer items-start gap-3 rounded-md border border-border p-3 transition-colors hover:border-gold/40",
                      positionId === p.id && "border-gold bg-gold/5",
                    )}
                  >
                    <input
                      type="radio"
                      name="position"
                      value={p.id}
                      checked={positionId === p.id}
                      onChange={() => setPositionId(p.id)}
                      className="mt-1 accent-[#d6ad68]"
                    />
                    <span>
                      <span className="block text-sm font-semibold">{p.label}</span>
                      <span className="block text-xs text-muted-foreground">{reasonFor(p.id)}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <DialogFooter>
              <Button variant="ghost" onClick={onCancel}>Cancel</Button>
              <Button disabled={!positionId} onClick={() => setStep("confirm")}>Continue</Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="font-heading">
                Select {name} for {position?.label}?
              </DialogTitle>
              <DialogDescription>
                {entry.sp.season.teamName}, {entry.sp.season.season}. {reasonFor(positionId!)}.
              </DialogDescription>
            </DialogHeader>
            <ul className="space-y-1.5 rounded-md bg-muted/60 p-3 text-sm">
              <li>
                <span className="text-muted-foreground">Fills:</span> {position?.label} — this position closes for the rest of the
                draft.
              </li>
              <li className="flex flex-wrap items-baseline gap-x-1.5">
                <span className="text-muted-foreground">Team rating:</span>
                {impact.before === null ? (
                  <span className="tnum font-semibold text-gold">starts at {impact.after}</span>
                ) : (
                  <>
                    <span className="tnum">{impact.before} → <span className="font-semibold text-gold">{impact.after}</span></span>
                    <RatingDelta delta={impact.delta} />
                  </>
                )}
              </li>
              <li>
                <span className="text-muted-foreground">Uses:</span> this roll. Your next roll unlocks straight after.
              </li>
            </ul>
            <p className="flex items-start gap-2 text-xs text-muted-foreground">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-gold" aria-hidden="true" />
              Selections are permanent in the standard game — players cannot be replaced.
            </p>
            <DialogFooter>
              {entry.openEligible.length > 1 && (
                <Button variant="ghost" onClick={() => setStep("choose")} disabled={busy}>Back</Button>
              )}
              <Button variant="ghost" onClick={onCancel} disabled={busy}>Cancel</Button>
              <Button onClick={() => onConfirm(positionId!)} disabled={busy} autoFocus>
                {busy ? "Saving…" : "Confirm selection"}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
