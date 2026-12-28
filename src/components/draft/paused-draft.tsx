import { Bar } from "@/components/layout/screen";
import { Table, type Seat } from "@/components/play/table";
import { Button } from "@/components/ui/button";
import { activeSide, type DuelSession } from "@/domain/duel/duel";
import { XiGrid } from "./xi-list";

/** Shown to everyone while a draft is stopped. The players on offer are hidden, so a pause is no time to study them. */
export function PausedDraft({ duel, seat, by, onResume }: { duel: DuelSession; seat: Seat; /** Who stopped it. Null when it was this player. */ by: string | null; onResume: () => void }) {
  const active = activeSide(duel)!;
  const viewer = seat.viewer ?? null;
  const home = viewer ?? active;
  return (
    <Table
      game="draft"
      side={active}
      title="Paused"
      seat={seat}
      header={
        <>
          <h2 className="text-3xl wrap-anywhere">{by ?? "You"} paused the draft</h2>
          <p className="mt-1">It&apos;s {active === viewer ? "your" : `${duel.sides[active].name}'s`} turn when you carry on. The clock picks up where it stopped.</p>
        </>
      }
      bar={
        viewer !== null && (
          <Bar className="p-3">
            <Button variant="white" size="lg" className="w-full rounded-2xl sm:w-full" onClick={onResume}>Resume</Button>
          </Bar>
        )
      }
    >
      <h2 className="mt-2 mb-2 text-lg">{viewer === null ? `${duel.sides[home].name}'s XI` : "Your XI"}</h2>
      <XiGrid draft={duel.sides[home].draft} hideRatings={duel.hideRatings ?? false} />
    </Table>
  );
}
