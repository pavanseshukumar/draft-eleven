"use client";

import { cn } from "cn";
import { useSideColor } from "@/components/ui/side-colors";

/**
 * Every page: a soft colour with the one thing to know on it, and a white sheet with the details.
 * `side` is the player whose colours fill the top section. The rest takes them too, unless `base` says otherwise.
 */
export function Screen({
  side = null,
  base = side,
  top,
  header,
  children,
  dock,
  fit = false,
  pinned = false,
}: {
  side?: number | null;
  /** Whose colours the sheet and the dock have. In a match they stay the same while `side` changes. */
  base?: number | null;
  /** The slim first row: whose turn it is, or the app's name. */
  top?: React.ReactNode;
  header?: React.ReactNode;
  children: React.ReactNode;
  /** A `Dock`. Leave it out when there is nothing to do. */
  dock?: React.ReactNode;
  /** Leaves little space at the end, for a page meant to be seen without scrolling. */
  fit?: boolean;
  /** Keeps the first row on screen while the rest scrolls. It is 4rem high. */
  pinned?: boolean;
}) {
  const color = useSideColor(side);
  const first = top && <div className="flex min-h-16 items-center justify-between gap-3">{top}</div>;
  return (
    <div data-side={useSideColor(base)} className="flex min-h-dvh flex-col bg-white text-ink">
      <div data-side={color} className={cn("bg-tint pt-[env(safe-area-inset-top)] text-ink", pinned && "sticky top-0 z-20")}>
        {pinned && <div className="mx-auto w-full max-w-5xl px-6">{first}</div>}
      </div>
      {/* Runs on under the sheet's rounded corners. */}
      <header data-side={color} className="bg-tint pb-7 text-ink">
        <div className={cn("mx-auto w-full max-w-5xl px-6", pinned ? "pb-4" : "pb-6", fit && "short:pb-4")}>
          {!pinned && first}
          {header && <div className={cn("animate-appear", pinned ? "pt-1" : "pt-2", fit && "short:pt-0")}>{header}</div>}
        </div>
      </header>
      <main className="relative -mt-7 flex-1 rounded-t-[28px] bg-white">
        <div className={cn("mx-auto w-full max-w-5xl animate-appear px-6 pt-3", dock ? "pb-6" : fit ? "pb-[max(0.5rem,env(safe-area-inset-bottom))]" : "pb-[max(2.5rem,env(safe-area-inset-bottom))]")}>{children}</div>
      </main>
      {dock}
    </div>
  );
}

/**
 * What there is to do now, within reach of a thumb. It has a place of its own at the end of the page, and stays
 * at the edge of the screen while the page scrolls. Nothing shows around it, and nothing is left under it.
 */
export function Dock({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div data-dock className="sticky bottom-0 z-30 border-t border-line bg-white pb-[env(safe-area-inset-bottom)]">
      <div className={cn("mx-auto flex min-h-16 w-full max-w-md items-center gap-1.5 px-4 py-2", className)}>{children}</div>
    </div>
  );
}

/** Stands in the dock while there is nothing to tap. */
export const DockNote = ({ children }: { children: React.ReactNode }) => (
  <p role="status" className="flex min-h-12 flex-1 items-center justify-center px-3 text-center leading-tight font-medium">{children}</p>
);

export const Wordmark = () => <span className="shrink-0 text-lg font-semibold whitespace-nowrap">Gully Club</span>;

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
