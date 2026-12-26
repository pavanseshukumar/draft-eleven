import { cn } from "@/lib/utils";

export function Stat({
  label,
  value,
  hint,
  tone = "default",
  className,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: "default" | "gold" | "good" | "bad";
  className?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="eyebrow truncate">{label}</dt>
      <dd
        className={cn(
          "tnum mt-1 font-heading text-2xl font-bold",
          tone === "gold" && "text-gold",
          tone === "good" && "text-victory",
          tone === "bad" && "text-error",
        )}
      >
        {value}
      </dd>
      {hint && <dd className="mt-0.5 text-xs text-muted-foreground">{hint}</dd>}
    </div>
  );
}

export function MiniStat({ label, value, className }: { label: string; value: React.ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <div className="text-[0.65rem] font-medium tracking-wider text-muted-foreground uppercase">{label}</div>
      <div className="tnum text-sm font-semibold">{value}</div>
    </div>
  );
}

export function RatingBar({
  label,
  value,
  max = 99,
  tone = "gold",
  fill,
}: {
  label: string;
  value: number | null;
  max?: number;
  tone?: "gold" | "blue" | "green" | "red";
  /** Background class for the bar, instead of a tone (used for team accents). */
  fill?: string;
}) {
  const color = fill ?? { gold: "bg-gold", blue: "bg-cool", green: "bg-victory", red: "bg-error" }[tone];
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-12 shrink-0 text-muted-foreground">{label}</span>
      <div
        className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary"
        role="meter"
        aria-label={`${label} rating`}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value ?? 0}
      >
        {value !== null && <div className={cn("h-full rounded-full", color)} style={{ width: `${(value / max) * 100}%` }} />}
      </div>
      <span className="tnum w-7 text-right font-semibold">{value ?? "—"}</span>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  children,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="surface flex flex-col items-center px-6 py-14 text-center">
      {icon && <div className="mb-4 text-gold">{icon}</div>}
      <h2 className="text-lg font-semibold">{title}</h2>
      {children && <div className="mt-2 max-w-md text-sm text-muted-foreground">{children}</div>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

/** A change in team rating: green ▲ when the team got better, red ▼ when it got worse. */
export function RatingDelta({ delta, className }: { delta: number | null; className?: string }) {
  if (delta === null) return null;
  const label = delta > 0 ? `up ${delta}` : delta < 0 ? `down ${-delta}` : "no change";
  return (
    <span
      className={cn(
        "tnum inline-flex items-center gap-0.5 text-xs font-semibold",
        delta > 0 ? "text-victory" : delta < 0 ? "text-error" : "text-muted-foreground",
        className,
      )}
      aria-label={`Team rating ${label}`}
      title={`Team rating ${label}`}
    >
      <span aria-hidden="true">{delta > 0 ? `▲${delta}` : delta < 0 ? `▼${-delta}` : "±0"}</span>
    </span>
  );
}
