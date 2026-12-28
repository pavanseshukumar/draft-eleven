import { cn } from "cn";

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
}) {
  return (
    <div data-side={side} className="flex min-h-dvh flex-col bg-tint pt-[env(safe-area-inset-top)] text-ink">
      <header className={cn("mx-auto w-full max-w-5xl px-6 pb-7", fit && "short:pb-4")}>
        {top && <div className="flex min-h-16 items-center justify-between gap-3">{top}</div>}
        {header && <div className={cn("pt-3", fit && "short:pt-0")}>{header}</div>}
      </header>
      <main className="flex-1 rounded-t-[28px] bg-white">
        <div className={cn("mx-auto w-full max-w-5xl px-6 pt-3", bar ? "pb-[calc(8rem+env(safe-area-inset-bottom))]" : fit ? "pb-[max(0.5rem,env(safe-area-inset-bottom))]" : "pb-12")}>{children}</div>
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

/** While a page finds out what to show. */
export const Skeleton = () => (
  <Screen top={<Wordmark />} header={<div className="h-19 w-56 max-w-full animate-pulse rounded-2xl bg-white/50" />}>
    <p role="status" className="sr-only">Loading</p>
    <RowSkeletons />
  </Screen>
);
