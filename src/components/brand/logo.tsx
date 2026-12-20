import { cn } from "@/lib/utils";

/** Draft XI monogram: a gold ring (the boundary) around an "XI". Original artwork. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" className={cn("size-8", className)}>
      <circle cx="20" cy="20" r="18.5" fill="none" stroke="currentColor" strokeOpacity="0.9" strokeWidth="1.5" />
      <circle cx="20" cy="20" r="14.5" fill="none" stroke="currentColor" strokeOpacity="0.35" strokeWidth="0.75" strokeDasharray="1.5 2.5" />
      <path d="M12.5 13 L19 27 M19 13 L12.5 27" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M24 13 V27 M27.5 13 V27" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5 text-gold", className)}>
      <LogoMark />
      <span className="font-heading text-[1.05rem] font-extrabold tracking-[0.14em] text-ivory">
        DRAFT <span className="text-gold">XI</span>
      </span>
    </span>
  );
}
