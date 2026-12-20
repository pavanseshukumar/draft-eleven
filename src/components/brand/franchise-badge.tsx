import { cn } from "@/lib/utils";

/**
 * Neutral franchise placeholder: a monogram on the franchise's identity
 * colours. No official logos or trademarked artwork are used.
 */
export function FranchiseBadge({
  short,
  primary,
  secondary,
  size = "md",
  className,
}: {
  short: string;
  primary: string;
  secondary?: string;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}) {
  const sizes = {
    sm: "size-7 text-[0.55rem]",
    md: "size-10 text-[0.7rem]",
    lg: "size-14 text-sm",
    xl: "size-24 text-xl",
  };
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center rounded-md font-heading font-extrabold tracking-wider text-ivory",
        sizes[size],
        className,
      )}
      style={{
        background: `linear-gradient(140deg, ${primary} 0%, color-mix(in oklab, ${primary} 55%, var(--background)) 100%)`,
        boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${secondary ?? primary} 45%, transparent)`,
      }}
    >
      <span className="drop-shadow-[0_1px_1px_rgb(0_0_0/0.45)]">{short}</span>
    </span>
  );
}
