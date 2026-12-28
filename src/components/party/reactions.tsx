"use client";

import { SmilePlus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { seatOf, type PartyRoom } from "@/domain/party/party";
import { REACTIONS, type Emoji, type Reaction } from "@/domain/party/reactions";
import { firebaseDatabase } from "@/lib/firebase";
import { play } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { reactInRoom } from "@/persistence/party-api";

const SHOWN_MS = 2_600;
/** Between two of your own. */
const GAP_MS = 400;

interface Shown {
  id: number;
  seat: string;
  emoji: Emoji;
}

/** Calls back for each reaction somebody else sends from now on. */
function useIncoming(code: string, uid: string, onReaction: (seat: string, emoji: Emoji) => void) {
  useEffect(() => {
    let stopped = false;
    let stop: (() => void) | null = null;
    let seen: Record<string, Reaction> | null = null;
    firebaseDatabase()
      .then(({ db, ref, onValue }) => {
        if (stopped) return;
        stop = onValue(ref(db, `rooms/${code}/reactions`), (snapshot) => {
          const now = (snapshot.val() ?? {}) as Record<string, Reaction>;
          // The first answer is what was sent before this page opened.
          if (seen) for (const [seat, { emoji, at }] of Object.entries(now)) if (seat !== uid && at !== seen[seat]?.at) onReaction(seat, emoji);
          seen = now;
        });
      })
      // Without them the room works just the same.
      .catch(() => {});
    return () => {
      stopped = true;
      stop?.();
    };
  }, [code, uid, onReaction]);
}

/** One tap to say something to the room, and what everyone else is saying. */
export function Reactions({ room, uid, low }: { room: PartyRoom; uid: string; /** There is no bar at the bottom of the screen. */ low: boolean }) {
  const [shown, setShown] = useState<Shown[]>([]);
  const [open, setOpen] = useState(false);
  const ids = useRef(0);
  const sentAt = useRef(-GAP_MS);
  const row = useRef<HTMLDivElement>(null);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const me = seatOf(room, uid);

  const show = useCallback((seat: string, emoji: Emoji) => {
    const id = ++ids.current;
    // A person's next one takes the place of their last, so nobody can fill the screen.
    setShown((old) => [...old.filter((s) => s.seat !== seat), { id, seat, emoji }]);
    play("react");
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      setShown((old) => old.filter((s) => s.id !== id));
    }, SHOWN_MS);
    timers.current.add(timer);
  }, []);
  useIncoming(room.code, uid, show);
  useEffect(() => {
    const all = timers.current;
    return () => all.forEach(clearTimeout);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !row.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  /** `at` is when it was tapped. */
  const send = (emoji: Emoji, at: number) => {
    if (at - sentAt.current < GAP_MS) return;
    sentAt.current = at;
    show(uid, emoji);
    // Not worth a message if it gets lost.
    reactInRoom(room.code, emoji).catch(() => {});
  };

  return (
    <>
      {/* Clear of the open row, above sheets too, and taps pass through. */}
      <div role="status" className={cn("pointer-events-none fixed left-4 z-[55] flex max-w-[60vw] flex-col items-start gap-1.5", low ? "bottom-[calc(5.25rem+env(safe-area-inset-bottom))]" : "bottom-[calc(11.25rem+env(safe-area-inset-bottom))]")}>
        {shown.map(({ id, seat, emoji }) => {
          const from = seatOf(room, seat);
          return (
            from && (
              <span key={id} data-side={from.color} className="flex max-w-full animate-roll-in items-center gap-2 rounded-full bg-ink py-1.5 pr-4 pl-3 text-sm font-semibold text-white shadow-[0_8px_24px_-8px_rgb(0_0_0/0.35)]">
                <span className="text-2xl leading-none">{emoji}</span> <span className="truncate">{seat === uid ? "You" : from.name}</span>
              </span>
            )
          );
        })}
      </div>
      {me && !me.left && (
        <div ref={row} data-side={me.color} className={cn("fixed right-4 z-30", low ? "bottom-[max(1.25rem,env(safe-area-inset-bottom))]" : "bottom-[calc(7.25rem+env(safe-area-inset-bottom))]")}>
          {open ? (
            <div role="group" aria-label="Send a reaction" className="flex animate-appear rounded-full bg-ink p-1.5 shadow-[0_10px_28px_-10px_rgb(0_0_0/0.45)]">
              {REACTIONS.map(({ emoji, label }, i) => (
                <button key={emoji} type="button" autoFocus={i === 0} aria-label={label} onClick={(e) => send(emoji, e.timeStamp)} className="flex size-11 items-center justify-center rounded-full text-2xl leading-none transition duration-150 hover:bg-white/15 focus-visible:outline-white active:scale-125">
                  {emoji}
                </button>
              ))}
            </div>
          ) : (
            <button type="button" aria-label="React" aria-expanded={false} onClick={() => setOpen(true)} className="flex size-12 items-center justify-center rounded-full bg-ink text-white shadow-[0_10px_28px_-10px_rgb(0_0_0/0.45)] transition active:scale-95 [&_svg]:size-5.5">
              <SmilePlus aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </>
  );
}
