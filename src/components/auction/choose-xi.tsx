"use client";

import { useState } from "react";
import { BenchGrid, XiGrid } from "@/components/draft/xi-list";
import { Dock, DockNote } from "@/components/layout/screen";
import { Table, type Seat } from "@/components/play/table";
import { Button } from "@/components/ui/button";
import { SideDot } from "@/components/ui/row";
import { auctionDraft, benchOf, canComplete, isChoosing, xiSize, type AuctionSession } from "@/domain/auction/auction";
import { AUCTION, POSITIONS } from "@/domain/config/game-config";
import { ArrangeXi } from "./arrange-xi";
import { SquadsSheet } from "./auction-table";

/** After the last sale: everyone picks eleven of their squad. */
export function ChooseXi({ match, seat, onMove, onReady }: { match: AuctionSession; seat: Seat; onMove: (playerId: string, to: string) => void; onReady: () => void }) {
  const me = seat.viewer ?? null;
  const [squadsOpen, setSquadsOpen] = useState(false);
  const home = me ?? 0;
  const own = match.sides[home];
  const draft = auctionDraft(match, home);
  const open = POSITIONS.length - xiSize(own);
  const able = canComplete(own, match.format);
  const ready = match.choosing!.ready.includes(home);
  const title = <h2 className="min-w-0 truncate text-lg">{me === null ? `${own.name}'s XI` : "Your XI"}</h2>;
  const every = <Button variant="soft" className="h-11 shrink-0 px-4 text-sm" onClick={() => setSquadsOpen(true)}>Every XI</Button>;

  return (
    <Table
      game="auction"
      side={home}
      title="The final XIs"
      seat={seat}
      header={
        <>
          <h2 className="text-3xl">{me === null ? "Everyone is picking their XI" : "Pick your final XI"}</h2>
          <p className="mt-1">Only these eleven count towards the team rating. Ratings appear in the result.</p>
        </>
      }
      strip={<p className="font-semibold">{match.choosing!.ready.length} of {match.sides.filter((_, i) => match.choosing!.ready.includes(i) || isChoosing(match, i)).length} ready</p>}
      dock={
        me !== null && (
          <Dock>
            {able && !ready ? (
              <Button className="flex-1" disabled={open > 0} onClick={onReady}>
                {open > 0 ? `${open} ${open === 1 ? "place" : "places"} to fill` : "Confirm my XI"}
              </Button>
            ) : (
              <DockNote>{ready ? "You're ready. Waiting for the others" : "Your squad can't make a full XI"}</DockNote>
            )}
          </Dock>
        )
      }
    >
      <ul aria-label="Who is ready" className="grid grid-cols-2 gap-x-5 gap-y-1.5 pt-1 pb-3 sm:grid-cols-3">
        {match.sides.map((side, i) => (
          <li key={i} className="flex min-w-0 items-center gap-2 text-sm">
            <SideDot side={i} />
            <span className="min-w-0 flex-1 truncate">{i === me ? "You" : side.name}</span>
            <span className="shrink-0 text-quiet">{match.choosing!.ready.includes(i) ? "Ready" : isChoosing(match, i) ? "Picking" : "No full XI"}</span>
          </li>
        ))}
      </ul>
      {me === null ? (
        <>
          <div className="mb-2 flex items-center justify-between gap-3">{title}{every}</div>
          <XiGrid draft={draft} hideRatings />
          <BenchGrid players={benchOf(own)} size={AUCTION.squadSize - POSITIONS.length} />
        </>
      ) : (
        <ArrangeXi title={title} action={every} side={own} format={match.format} draft={draft} onMove={onMove} />
      )}
      {squadsOpen && <SquadsSheet match={match} first={home} clock={seat.clock} onClose={() => setSquadsOpen(false)} />}
    </Table>
  );
}
