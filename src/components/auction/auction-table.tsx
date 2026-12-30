"use client";

import { useEffect, useState } from "react";
import { TeamsSheet } from "@/components/draft/draft-table";
import { OverseasMark } from "@/components/draft/player-list";
import { latestRating, XiGrid } from "@/components/draft/xi-list";
import { Bar } from "@/components/layout/screen";
import { Table, type Seat } from "@/components/play/table";
import { Button } from "@/components/ui/button";
import { SideDot } from "@/components/ui/row";
import { asDuel, auctionDraft, canBid, cannotTake, maxBid, nextBid, type AuctionSession, type Sale } from "@/domain/auction/auction";
import { AUCTION, POSITIONS, positionName } from "@/domain/config/game-config";
import { eligiblePositionIds } from "@/domain/eligibility/eligibility";
import { displayRating } from "@/domain/rating/display";
import { rateSeasonPlayer } from "@/domain/rating/rating";
import { displayName, recordLabel, type SeasonPlayer } from "@/domain/types";
import { playerLine, roleLabel } from "@/lib/player-line";
import { cn } from "@/lib/utils";
import { ArrangeXi } from "./arrange-xi";

/** How much each button adds to the lowest bid allowed. */
const RAISES = [0, 2, 5];

/** Money, as an auctioneer would say it. */
export const crores = (n: number) => `${n} cr`;

/** Whether a moment of server time has passed. Turns true by itself. */
function usePassed(at: number, clockOffset: number): boolean {
  const [passed, setPassed] = useState<number | null>(null);
  useEffect(() => {
    const id = setTimeout(() => setPassed(at), Math.max(0, at - Date.now() - clockOffset));
    return () => clearTimeout(id);
  }, [at, clockOffset]);
  return passed === at;
}

export function AuctionTable({
  match,
  seat,
  clockOffset,
  onBid,
  onDrop,
  onMove,
}: {
  match: AuctionSession;
  seat: Seat;
  clockOffset: number;
  onBid: (amount: number) => void;
  onDrop: () => void;
  onMove: (playerId: string, to: string) => void;
}) {
  const lot = match.lot!;
  const me = seat.viewer ?? null;
  const [teamsOpen, setTeamsOpen] = useState(false);
  const open = usePassed(Date.parse(lot.opensAt), clockOffset);
  const closed = usePassed(Date.parse(lot.closesAt), clockOffset);
  const last = match.sales.at(-1);
  const own = me === null ? null : match.sides[me];
  const home = me ?? lot.bid?.side ?? 0;
  const leading = lot.bid !== null && lot.bid.side === me;
  const problem = own && cannotTake(own, lot.player, match.format);
  const passed = me !== null && lot.out.includes(me);
  const lowest = nextBid(lot);
  const name = (side: number) => (side === me ? "You" : match.sides[side].name);
  const draft = auctionDraft(match, home);
  const rating = match.hideRatings ? null : latestRating(draft);

  const message = !open
    ? "Get ready"
    : leading
      ? "You have the highest bid"
      : problem
        ? problem
        : passed
          ? "You passed on this player"
          : own && maxBid(own) < lowest
            ? `The most you can bid is ${crores(maxBid(own))}`
            : closed
              ? "Going, going…"
              : null;

  const title = <h2 className="min-w-0 truncate text-lg">{me === null ? `${match.sides[home].name}'s XI` : "Your XI"}{rating !== null && <span className="font-normal text-quiet"> rated {rating}</span>}</h2>;
  const everyXi = <Button variant="soft" className="h-11 shrink-0 px-4 text-sm" onClick={() => setTeamsOpen(true)}>Every XI</Button>;

  return (
    <Table
      game="auction"
      side={open ? (lot.bid?.side ?? home) : (last?.side ?? home)}
      title={open ? `Player ${match.sales.length + 1}` : last ? (last.side === null ? "Unsold" : "Sold") : "First up"}
      seat={seat}
      header={
        <div aria-live="polite" className="min-h-36">
          {open ? (
            <>
              <LotPlayer sp={lot.player} hideRatings={match.hideRatings} />
              <p className="mt-1.5 flex h-9 items-center gap-2 text-lg">
                {lot.bid ? (
                  <><strong key={lot.bid.amount} className="tnum inline-block animate-roll-in text-2xl font-semibold">{crores(lot.bid.amount)}</strong> <span className="min-w-0 truncate">{name(lot.bid.side)}</span></>
                ) : (
                  <span>Bids start at <strong className="font-semibold">{crores(AUCTION.basePrice)}</strong></span>
                )}
              </p>
            </>
          ) : last ? (
            <Sold sale={last} name={name} />
          ) : (
            <><h2 className="text-3xl">The auction is about to start</h2><p className="mt-1">You each have {crores(AUCTION.purse)} for eleven players.</p></>
          )}
        </div>
      }
      bar={
        own && (
          <Bar className="p-2.5">
            {message ? (
              <p role="status" className="flex h-12 items-center justify-center px-3 text-center leading-tight font-medium">{message}</p>
            ) : (
              // Always one row, whatever the amounts.
              <div className="flex gap-1.5">
                <Button className="flex-1 bg-white/15 px-2 hover:bg-white/25" onClick={onDrop}>Pass</Button>
                {RAISES.map((raise) => (
                  <Button
                    key={raise}
                    variant="white"
                    className="tnum flex-1 px-2"
                    disabled={lowest + raise > maxBid(own)}
                    aria-label={`Bid ${lowest + raise} crore`}
                    onClick={() => onBid(lowest + raise)}
                  >
                    {raise === 0 ? `Bid ${lowest}` : lowest + raise}
                  </Button>
                ))}
              </div>
            )}
          </Bar>
        )
      }
    >
      <ul aria-label="What everyone has left" className="grid grid-cols-2 gap-x-5 gap-y-1.5 pt-1 pb-3 sm:grid-cols-3">
        {match.sides.map((side, i) => (
          <li key={i} className={cn("flex min-w-0 items-center gap-2 text-sm", open && !canBid(match, i) && lot.bid?.side !== i && "opacity-55")}>
            <SideDot side={i} />
            <span className="min-w-0 flex-1 truncate">{name(i)}</span>
            <span className="tnum shrink-0"><strong className="font-semibold">{crores(side.purse)}</strong> <span className="text-quiet">{side.picks.length}/{POSITIONS.length}</span></span>
          </li>
        ))}
      </ul>
      {own && own.picks.length > 0 ? (
        <ArrangeXi title={title} action={everyXi} side={own} draft={draft} hideRatings={match.hideRatings} onMove={onMove} />
      ) : (
        <>
          <div className="mb-2 flex items-center justify-between gap-3">{title}{everyXi}</div>
          <XiGrid draft={draft} hideRatings={match.hideRatings} />
        </>
      )}
      {teamsOpen && <TeamsSheet clock={seat.clock} duel={asDuel(match)} first={home} entries={null} left={(side) => `${crores(match.sides[side].purse)} left.`} onClose={() => setTeamsOpen(false)} />}
    </Table>
  );
}

const placesFor = (sp: SeasonPlayer) => {
  const ids = eligiblePositionIds(sp);
  return [...new Set(POSITIONS.filter((p) => ids.includes(p.id)).map((p) => positionName(p).toLowerCase()))];
};

/** Who is up for sale, in what they did rather than how they look. */
function LotPlayer({ sp, hideRatings }: { sp: SeasonPlayer; hideRatings: boolean }) {
  const { value, unit, note } = playerLine(sp);
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <h2 className="flex items-center text-2xl"><span className="min-w-0">{displayName(sp.player)}</span><OverseasMark sp={sp} /></h2>
        <p className="mt-0.5 text-sm">{recordLabel(sp.season)}. {roleLabel(sp)}</p>
        <p className="text-sm"><strong className="font-semibold">{value} {unit}</strong>, {note[0].toLowerCase() + note.slice(1)}</p>
        <p className="mt-0.5 text-sm text-quiet">Can play as {placesFor(sp).join(", ")}</p>
      </div>
      {!hideRatings && (
        <p className="flex h-15 min-w-15 shrink-0 flex-col items-center justify-center rounded-2xl bg-white px-2">
          <span className="tnum text-2xl leading-none font-semibold">{displayRating(rateSeasonPlayer(sp).overall)}</span>
          <span className="text-xs text-quiet">rating</span>
        </p>
      )}
    </div>
  );
}

function Sold({ sale, name }: { sale: Sale; name: (side: number) => string }) {
  const player = displayName(sale.player.player);
  if (sale.side === null) return <><h2 className="text-3xl">Unsold</h2><p className="mt-1 text-lg">Nobody bid for {player}.</p></>;
  return (
    <>
      <h2 className="text-3xl">{player}</h2>
      <p className="mt-1 text-lg">
        To {name(sale.side) === "You" ? "you" : name(sale.side)} for <strong className="tnum font-semibold">{crores(sale.price)}</strong>.
      </p>
    </>
  );
}
