"use client";

import { useEffect, useRef, useState } from "react";
import { BenchGrid, XiGrid } from "@/components/draft/xi-list";
import { BENCH, benchOf, canMove, type AuctionSide } from "@/domain/auction/auction";
import type { Format } from "@/domain/config/formats";
import { AUCTION, POSITIONS } from "@/domain/config/game-config";
import type { DraftSession } from "@/domain/draft/draft";
import { displayName } from "@/domain/types";

/** A finger has to rest this long before it drags, so that a swipe still scrolls the page. */
const HOLD_MS = 220;
const BENCH_SIZE = AUCTION.squadSize - POSITIONS.length;
/** Further than this is a swipe for a finger, and a drag for a mouse. */
const SLOP_PX = 8;

interface Held {
  playerId: string;
  /** How far it has been dragged. Null when it was tapped, and waits for a tap on a place. */
  drag: { x: number; y: number } | null;
  /** The place it is over. */
  over: string | null;
}

const placeAt = (x: number, y: number) => document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-place]")?.dataset.place ?? null;

/** What putting a player on a tile means, or null when they can't go there. On a bench player, the two swap. */
function moveTo(side: AuctionSide, format: Format, playerId: string, tile: string): [playerId: string, to: string] | null {
  const from = side.picks.find((p) => p.player.player.id === playerId)?.positionId;
  const onBench = tile.startsWith("bench-") ? benchOf(side)[Number(tile.slice(6))] : null;
  if (onBench !== null && !from) return null;
  const move: [string, string] = onBench === null ? [playerId, tile] : onBench ? [onBench.player.id, from!] : [playerId, BENCH];
  return canMove(side, ...move, format) ? move : null;
}

/** Your squad, where a player can be dragged to another place, or tapped and then sent to one. */
export function ArrangeXi({ title, action, side, format, draft, onMove }: { title: React.ReactNode; action: React.ReactNode; side: AuctionSide; format: Format; draft: DraftSession; onMove: (playerId: string, to: string) => void }) {
  const [held, setHeld] = useState<Held | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  /** The click that follows a drag is not a tap. */
  const dragged = useRef(false);
  const stop = useRef<(() => void) | null>(null);
  // Someone else's bid, or a sale, can redraw this in the middle of a drag.
  const drop = useRef<(playerId: string, to: string | null) => void>(() => {});
  useEffect(() => {
    drop.current = (playerId, to) => {
      const move = to && moveTo(side, format, playerId, to);
      if (move) onMove(...move);
    };
  });

  useEffect(() => {
    const el = box.current!;
    // Has to be there before the touch begins, or Safari scrolls anyway.
    const hold = (e: TouchEvent) => dragging.current && e.preventDefault();
    const cancel = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      stop.current?.();
      setHeld(null);
    };
    el.addEventListener("touchmove", hold, { passive: false });
    window.addEventListener("keydown", cancel);
    return () => {
      stop.current?.();
      el.removeEventListener("touchmove", hold);
      window.removeEventListener("keydown", cancel);
    };
  }, []);

  const press = (e: React.PointerEvent, playerId: string) => {
    if (!e.isPrimary || e.button !== 0) return;
    stop.current?.();
    dragged.current = false;
    const { clientX, clientY, pointerId, pointerType } = e;
    const from = { x: clientX + window.scrollX, y: clientY + window.scrollY };
    const show = (x: number, y: number) => setHeld({ playerId, drag: { x: x + window.scrollX - from.x, y: y + window.scrollY - from.y }, over: placeAt(x, y) });
    const begin = (x: number, y: number) => {
      dragging.current = dragged.current = true;
      show(x, y);
    };
    const timer = pointerType === "mouse" ? undefined : setTimeout(() => begin(clientX, clientY), HOLD_MS);
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      if (dragging.current) return show(ev.clientX, ev.clientY);
      if (Math.hypot(ev.clientX - clientX, ev.clientY - clientY) < SLOP_PX) return;
      if (pointerType === "mouse") begin(ev.clientX, ev.clientY);
      else end();
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const was = dragging.current;
      end();
      if (!was) return;
      setHeld(null);
      if (ev.type === "pointerup") drop.current(playerId, placeAt(ev.clientX, ev.clientY));
    };
    const end = () => {
      clearTimeout(timer);
      dragging.current = false;
      stop.current = null;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
    stop.current = end;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  const tap = (e: React.MouseEvent, place: string, playerId: string | undefined) => {
    // A key press has no pointer, so it never follows a drag.
    if (dragged.current && e.detail > 0) return;
    const move = held && moveTo(side, format, held.playerId, place);
    if (move) {
      onMove(...move);
      setHeld(null);
    } else setHeld(playerId && playerId !== held?.playerId ? { playerId, drag: null, over: null } : null);
  };

  const moving = held && side.picks.find((p) => p.player.player.id === held.playerId);
  const bench = benchOf(side);
  const tiles = [...POSITIONS.map((p) => p.id), ...Array.from({ length: Math.max(BENCH_SIZE, bench.length) }, (_, i) => `bench-${i}`)];
  const anywhere = moving && tiles.some((tile) => moveTo(side, format, held.playerId, tile));

  const tileProps = (place: string): React.ComponentProps<"button"> => {
    const playerId = place.startsWith("bench-") ? bench[Number(place.slice(6))]?.player.id : side.picks.find((p) => p.positionId === place)?.player.player.id;
    const mine = moving && playerId === held.playerId;
    const fits = moving && moveTo(side, format, held.playerId, place) !== null;
    return {
      // Not a standard attribute, so the type has to be told.
      ...({ "data-place": place } as object),
      "aria-pressed": playerId ? !!mine : undefined,
      disabled: !playerId && !fits,
      onPointerDown: playerId ? (e) => press(e, playerId) : undefined,
      onClick: (e) => tap(e, place, playerId),
      // Android opens a menu on a long press.
      onContextMenu: (e) => dragging.current && e.preventDefault(),
      style: mine && held.drag ? { transform: `translate(${held.drag.x}px, ${held.drag.y}px) scale(1.04)` } : undefined,
      className: [
        "select-none [-webkit-touch-callout:none]",
        playerId && "cursor-grab",
        mine && "outline-2 outline-ink",
        // Out of the way, so that the place under it can be found.
        mine && held.drag && "pointer-events-none relative z-10",
        fits && "outline-2 -outline-offset-2 outline-ink outline-dashed",
        fits && held.over === place && "bg-bright text-ink",
        moving && !mine && !fits && "opacity-45",
      ].filter(Boolean).join(" "),
    };
  };

  return (
    <div ref={box}>
      <div className="mb-2 flex items-center justify-between gap-3">
        <div className="min-w-0">
          {title}
          <p aria-live="polite" className="truncate text-sm leading-tight text-quiet">
            {!moving ? "Drag or tap a player to move them" : anywhere ? `Where should ${displayName(moving.player.player)} play?` : `${displayName(moving.player.player)} has no other place`}
          </p>
        </div>
        {action}
      </div>
      <XiGrid draft={draft} hideRatings tileProps={tileProps} />
      <BenchGrid players={bench} size={BENCH_SIZE} tileProps={tileProps} />
    </div>
  );
}
