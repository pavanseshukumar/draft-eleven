"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { statText } from "@/components/trumps/trump-table";
import { Button } from "@/components/ui/button";
import { yearsLabel } from "@/domain/cards/cards";
import { isWrestler, RING_STATS, TRUMP_STATS, type PlayingCard, type TrumpStatId } from "@/domain/trumps/trumps";
import { cn } from "@/lib/utils";

/** Red, orange, yellow, green, blue and purple, as `data-side` colours. They tell cards apart and belong to no player. */
const CARD_COLORS = [6, 1, 4, 2, 0, 3];
/** Cards that peek out on each side of the one in front. */
const PEEKING = 3;
/** A drag this long turns the card when it is let go, and so does a shorter flick at this speed. */
const SWIPE_PX = 60;
const FLICK_PX = 20;
const FLICK_PX_PER_MS = 0.4;
/** Less than this is a tap. */
const TAP_PX = 8;
/** A drag this long has brought the next card all the way up. */
const FULL_PX = 220;
const TURN_MS = 480;

/** Where a card rests, `away` places behind the front one. Between places while a card is dragged. */
const behind = (away: number) => `translateX(${away * 5}px) rotate(${away * 1.9}deg) scale(${1 - Math.abs(away) * 0.035})`;
const dragged = (px: number) => `translateX(${px}px) rotate(${px * 0.05}deg)`;

/**
 * A hand of cards held like a fan: one in front with everything on it, and the edges of the others behind.
 * Swipe, tap an edge or use the arrows to bring another to the front. It goes round and round.
 */
export function CardFan({
  hand,
  front,
  format,
  stat,
  onFront,
  onStat,
}: {
  hand: PlayingCard[];
  /** Index of the card in front. */
  front: number;
  /** Cricketers only. */
  format: string;
  /** The number about to be named. */
  stat: TrumpStatId | null;
  onFront: (index: number) => void;
  /** Only for the player who leads. */
  onStat?: (stat: TrumpStatId) => void;
}) {
  const n = hand.length;
  const half = Math.floor(n / 2);
  /** How far behind card `at` a card is: below zero on the left, above on the right. */
  const places = (i: number, at: number) => ((((i - at + half) % n) + n) % n) - half;
  const start = useRef<{ x: number; at: number } | null>(null);
  /** A swipe that ends on a number is not a tap on it. */
  const swiped = useRef(false);
  /** How far the front card has been dragged. Null when nobody is holding it. */
  const [drag, setDrag] = useState<number | null>(null);
  /** The card that was in front before. Its face stays on while it flies off. */
  const [leaving, setLeaving] = useState<string | null>(null);
  const els = useRef(new Map<string, HTMLDivElement>());
  const last = useRef({ id: hand[front].id, index: front, px: 0 });
  const id = hand[front].id;

  const go = (to: number, px = 0) => {
    if (to === front) return;
    last.current.px = px;
    setLeaving(id);
    onFront(to);
  };
  const turn = (by: number, px = 0) => go((front + by + n) % n, px);

  // The old front card flies off to the side it was pushed to, then slides in behind the others.
  useLayoutEffect(() => {
    const was = last.current;
    last.current = { id, index: front, px: 0 };
    const el = els.current.get(was.id);
    if (was.id === id || !el || hand[was.index]?.id !== was.id || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const side = was.px ? Math.sign(was.px) : -Math.sign(places(front, was.index));
    const out = `translateX(${side * 92}%) rotate(${side * 13}deg) scale(0.96)`;
    const flight = el.animate(
      [
        { transform: dragged(was.px), zIndex: n + 1, easing: "cubic-bezier(0.3, 0.6, 0.4, 1)" },
        { transform: out, zIndex: n + 1, offset: 0.45 },
        { transform: out, zIndex: 0, offset: 0.451, easing: "cubic-bezier(0.3, 0, 0.2, 1)" },
        // Ends wherever its place behind the front card is.
        { zIndex: 0 },
      ],
      TURN_MS,
    );
    return () => flight.cancel();
    // Only a new card in front starts a flight.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const letGo = (e: React.PointerEvent) => {
    const from = start.current;
    start.current = null;
    setDrag(null);
    if (!from || drag === null) return;
    // The click that follows, if there is one, comes before this.
    setTimeout(() => (swiped.current = false));
    const px = e.clientX - from.x;
    const flicked = Math.abs(px) > FLICK_PX && Math.abs(px) / (e.timeStamp - from.at) > FLICK_PX_PER_MS;
    if (Math.abs(px) > SWIPE_PX || flicked) turn(px < 0 ? 1 : -1, px);
  };
  const shift = drag === null ? 0 : Math.max(-1, Math.min(1, drag / FULL_PX));

  return (
    <div role="group" aria-label="Your cards">
      {/* Cut off at the edge of the sheet, so a card in flight doesn't make the page slide. */}
      <div
        className={cn("-mx-6 grid grid-cols-[minmax(0,1fr)] touch-pan-y justify-items-center overflow-x-clip px-15 pt-2 max-[350px]:px-12 select-none", n > 1 && (drag === null ? "cursor-grab" : "cursor-grabbing"))}
        onPointerDown={(e) => {
          if (n < 2 || !e.isPrimary || e.button !== 0) return;
          start.current = { x: e.clientX, at: e.timeStamp };
          swiped.current = false;
        }}
        onPointerMove={(e) => {
          if (!start.current || !e.isPrimary) return;
          const px = e.clientX - start.current.x;
          if (drag === null) {
            if (Math.abs(px) < TAP_PX) return;
            swiped.current = true;
            // Keeps hold of it outside the cards. Not done for a tap, which has to reach the number under it.
            e.currentTarget.setPointerCapture(e.pointerId);
          }
          setDrag(px);
        }}
        onPointerUp={letGo}
        onPointerCancel={() => {
          start.current = null;
          swiped.current = false;
          setDrag(null);
        }}
        onClickCapture={(e) => swiped.current && e.stopPropagation()}
      >
        {hand.map((card, i) => {
          const away = places(i, front);
          const depth = Math.abs(away);
          const top = away === 0;
          // The card that would come next rises as the front one is pulled away.
          const next = !top && drag !== null && (n === 2 || away === -Math.sign(drag));
          return (
            <div
              key={card.id}
              ref={(el) => {
                if (el) els.current.set(card.id, el);
                else els.current.delete(card.id);
              }}
              data-side={CARD_COLORS[i % CARD_COLORS.length]}
              onClick={top ? undefined : () => go(i)}
              className={cn(
                "col-start-1 row-start-1 w-full max-w-80 origin-bottom rounded-[20px] bg-bright text-ink",
                drag === null && "transition-[transform,opacity] duration-[420ms] ease-[cubic-bezier(0.25,1.25,0.4,1)]",
                !top && "cursor-pointer",
                depth > PEEKING && "pointer-events-none opacity-0",
              )}
              style={{ zIndex: n - depth, transform: top ? dragged(drag ?? 0) : behind(next ? away * (1 - Math.abs(shift)) : away + shift * 0.5) }}
            >
              {/* Cards that only peek out are plain. */}
              {(depth <= 1 || card.id === leaving) && (
                <div inert={!top} className={cn("transition-opacity duration-150", !top && !next && card.id !== leaving && "opacity-0")}>
                  <Face card={card} format={format} stat={stat} onStat={onStat} />
                </div>
              )}
            </div>
          );
        })}
      </div>
      {n > 1 && (
        <div className="mt-3 flex items-center justify-center gap-4">
          <Button variant="soft" size="icon" aria-label="Previous card" onClick={() => turn(-1)}><ChevronLeft /></Button>
          <p className="tnum min-w-16 text-center text-sm text-quiet" aria-live="polite"><span className="sr-only">{hand[front].name}, </span>{front + 1} of {n}</p>
          <Button variant="soft" size="icon" aria-label="Next card" onClick={() => turn(1)}><ChevronRight /></Button>
        </div>
      )}
    </div>
  );
}

function Face({ card, format, stat: chosen, onStat }: { card: PlayingCard; format: string; stat: TrumpStatId | null; onStat?: (stat: TrumpStatId) => void }) {
  return (
    <div className="p-3.5">
      {!isWrestler(card) && <p className="truncate text-sm font-medium">{card.teamsLabel}</p>}
      <h3 className="truncate text-xl">{card.name}</h3>
      {!isWrestler(card) && <p className="text-xs">{format}, {yearsLabel(card)}</p>}
      <ul className="mt-2.5 grid grid-cols-2 gap-1.5">
        {(isWrestler(card) ? RING_STATS : TRUMP_STATS).map((stat) => {
          const on = stat.id === chosen;
          const body = (
            <>
              <span className="block text-xs leading-tight">{stat.label}</span>
              <span className="block text-lg leading-tight font-semibold">{statText(stat, card)}</span>
            </>
          );
          const box = cn("flex h-full w-full flex-col justify-center gap-0.5 rounded-xl px-2.5 py-1.5 text-left transition-colors duration-150", on ? "bg-ink text-white" : "bg-white/50");
          return (
            <li key={stat.id} className="min-w-0">
              {onStat ? (
                <button type="button" aria-pressed={on} disabled={stat.value(card) === null} onClick={() => onStat(stat.id)} className={cn(box, !on && "hover:bg-white/80 disabled:bg-white/20")}>{body}</button>
              ) : (
                <div className={box}>{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
