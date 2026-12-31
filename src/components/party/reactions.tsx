"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { seatOf, type PartyRoom } from "@/domain/party/party";
import { type Emoji, type Reaction } from "@/domain/party/reactions";
import { firebaseDatabase } from "@/lib/firebase";
import { play } from "@/lib/sound";
import { reactInRoom } from "@/persistence/party-api";
import { SendReaction } from "./react-button";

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

/** Shows what everyone is saying over the room, and lets the `ReactButton` inside it send. */
export function Reactions({ room, uid, children }: { room: PartyRoom; uid: string; children: React.ReactNode }) {
  const [shown, setShown] = useState<Shown[]>([]);
  const ids = useRef(0);
  const sentAt = useRef(-GAP_MS);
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

  /** `at` is when it was tapped. */
  const send = (emoji: Emoji, at: number) => {
    if (at - sentAt.current < GAP_MS) return;
    sentAt.current = at;
    show(uid, emoji);
    // Not worth a message if it gets lost.
    reactInRoom(room.code, emoji).catch(() => {});
  };

  return (
    <SendReaction.Provider value={me && !me.left ? send : null}>
      {children}
      {/* Clear of the dock, above sheets too, and taps pass through. */}
      <div role="status" className="pointer-events-none fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] left-4 z-[55] flex max-w-[60vw] flex-col items-start gap-1.5">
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
    </SendReaction.Provider>
  );
}
