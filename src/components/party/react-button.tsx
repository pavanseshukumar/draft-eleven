"use client";

import { SmilePlus } from "lucide-react";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { REACTIONS, type Emoji } from "@/domain/party/reactions";

/** Sends a reaction. `at` is when it was tapped. Null outside a party, and for someone who is only watching. */
export const SendReaction = createContext<((emoji: Emoji, at: number) => void) | null>(null);

/** One tap to say something to the room. It is part of the page, so it never covers anything. */
export function ReactButton() {
  const send = useContext(SendReaction);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!send) return null;
  return (
    <div ref={box} className="relative shrink-0">
      <Button variant="white" size="icon" aria-label="React" aria-expanded={open} onClick={() => setOpen(!open)}><SmilePlus /></Button>
      {open && (
        <div role="group" aria-label="Send a reaction" className="absolute top-1/2 right-0 z-30 flex -translate-y-1/2 animate-appear rounded-full bg-ink p-1 shadow-[0_10px_28px_-10px_rgb(0_0_0/0.45)]">
          {REACTIONS.map(({ emoji, label }, i) => (
            <button key={emoji} type="button" autoFocus={i === 0} aria-label={label} onClick={(e) => send(emoji, e.timeStamp)} className="flex size-11 items-center justify-center rounded-full text-2xl leading-none transition duration-150 hover:bg-white/15 focus-visible:outline-white active:scale-125">
              {emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
