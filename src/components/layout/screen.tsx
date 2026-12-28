"use client";

import { cn } from "cn";
import { useSideColor } from "@/components/ui/side-colors";

/**
 * Every page: a soft colour with the one thing to know on it, and a white sheet with the details.
 * `side` is the player whose colours fill the screen.
 */
export function Screen({
  side = 0,
  top,
  header,
  children,
  bar,
  fit = false,
  pinned = false,
}: {
  side?: number;
  /** The slim first row: whose turn it is, or the app's name. */
  top?: React.ReactNode;
  header?: React.ReactNode;
  children: React.ReactNode;
  /** Floats at the bottom of the screen. */
  bar?: React.ReactNode;
  /** Leaves little space at the end, for a page meant to be seen without scrolling. */
  fit?: boolean;
  /** Keeps the first row on screen while the rest scrolls. It is 4rem high. */
  pinned?: boolean;
}) {
  const first = top && <div className="flex min-h-16 items-center justify-between gap-3">{top}</div>;
  return (
    <div data-side={useSideColor(side)} className="flex min-h-dvh flex-col bg-tint text-ink">
      <div className={cn("bg-tint pt-[env(safe-area-inset-top)]", pinned && "sticky top-0 z-20")}>
        {pinned && <div className="mx-auto w-full max-w-5xl px-6">{first}</div>}
      </div>
      <header className={cn("mx-auto w-full max-w-5xl px-6", pinned ? "pb-5" : "pb-6", fit && "short:pb-4")}>
        {!pinned && first}
        {header && <div className={cn("animate-appear", pinned ? "pt-1" : "pt-2", fit && "short:pt-0")}>{header}</div>}
      </header>
      <main className="flex-1 rounded-t-[28px] bg-white">
        <div className={cn("mx-auto w-full max-w-5xl animate-appear px-6 pt-3", bar ? "pb-[calc(6.5rem+env(safe-area-inset-bottom))]" : fit ? "pb-[max(0.5rem,env(safe-area-inset-bottom))]" : "pb-12")}>{children}</div>
      </main>
      {bar}
    </div>
  );
}

/** The ink bar at the bottom of the screen. */
export function Bar({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <div className={cn("pointer-events-auto mx-auto w-full max-w-md rounded-3xl bg-ink text-white shadow-[0_10px_28px_-10px_rgb(0_0_0/0.45)]", className)}>{children}</div>
    </div>
  );
}

export const Wordmark = () => <span className="text-lg font-semibold">Gully Club</span>;

const Bone = ({ className }: { className: string }) => <div className={cn("animate-pulse rounded-2xl bg-mist", className)} />;

export const RowSkeletons = ({ rows = 5 }: { rows?: number }) => (
  <div aria-hidden="true">
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className="flex h-19 items-center justify-between">
        <div className="space-y-2"><Bone className="h-4 w-36" /><Bone className="h-3 w-48" /></div>
        <Bone className="h-13 w-19" />
      </div>
    ))}
  </div>
);

/** Where the players of a roll are about to be. */
export const TileSkeletons = () => (
  <div aria-hidden="true">
    <div className="flex gap-1.5 overflow-hidden py-2">
      {["w-14", "w-24", "w-24", "w-28"].map((w, i) => <Bone key={i} className={cn("h-11 shrink-0 rounded-full", w)} />)}
    </div>
    <div className="grid grid-cols-2 gap-1.5 pt-2 sm:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: 10 }, (_, i) => <Bone key={i} className="h-19" />)}
    </div>
  </div>
);

/** While a page finds out what to show. */
export const Skeleton = () => (
  <Screen top={<Wordmark />} header={<div className="h-19 w-56 max-w-full animate-pulse rounded-2xl bg-white/50" />}>
    <p role="status" className="sr-only">Loading</p>
    <RowSkeletons />
  </Screen>
);
