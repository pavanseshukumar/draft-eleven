import { POSITIONS } from "@/domain/config/game-config";
import type { DraftSession } from "@/domain/draft/draft";
import { displayName } from "@/domain/types";

export function RollHistory({ draft, limit = 8 }: { draft: DraftSession; limit?: number }) {
  const rolls = [...draft.rolls].reverse().slice(0, limit);
  if (!rolls.length) return null;
  return (
    <section aria-labelledby="history-h" className="surface p-4">
      <h2 id="history-h" className="mb-3 font-heading text-sm font-bold">Roll history</h2>
      <ol className="space-y-2">
        {rolls.map((r) => {
          const sel = r.resolution?.type === "selected" ? draft.selections.find((s) => s.rollIndex === r.index) : null;
          return (
            <li key={r.index} className="flex items-start gap-2 text-xs">
              <span className="tnum w-5 shrink-0 text-right text-muted-foreground">{r.index + 1}</span>
              <div className="min-w-0">
                <div className="truncate font-medium">
                  {r.teamName} <span className="tnum text-gold">{r.season}</span>
                </div>
                <div className="truncate text-muted-foreground">
                  {r.resolution === null
                    ? "Awaiting selection"
                    : r.resolution.type === "skipped"
                      ? `Skipped — ${r.resolution.reason}`
                      : sel
                        ? `${displayName(sel.player.player)} → ${POSITIONS.find((p) => p.id === sel.positionId)?.label}`
                        : "Selected"}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
