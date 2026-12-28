import { cn } from "cn";

/** A cricket ball. It spins while something is on its way. */
export const Ball = ({ className, light = false }: { className?: string; /** For a dark surface. */ light?: boolean }) => (
  <svg viewBox="0 0 48 48" aria-hidden="true" className={cn("size-14 shrink-0 animate-[spin_0.7s_linear_infinite]", className)}>
    <circle cx="24" cy="24" r="23" className={light ? "fill-white" : "fill-ink"} />
    <g fill="none" strokeLinecap="round" className={light ? "stroke-ink" : "stroke-bright"}>
      <path d="M17 3.5c6 13 6 28 0 41M31 3.5c-6 13-6 28 0 41" strokeWidth="1.75" />
      <path d="M13.5 10l3.4-1M15.6 17l3.6-.6M16.4 24h3.6M15.6 31l3.6.6M13.5 38l3.4 1M34.5 10l-3.4-1M32.4 17l-3.6-.6M31.6 24H28M32.4 31l-3.6.6M34.5 38l-3.4 1" strokeWidth="1.5" />
    </g>
  </svg>
);
