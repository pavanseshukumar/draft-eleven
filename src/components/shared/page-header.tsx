import { cn } from "@/lib/utils";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
}: {
  eyebrow?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-4 flex items-start justify-between gap-3 sm:mb-6 sm:items-end sm:gap-4", className)}>
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-1 text-gold/90 sm:mb-2">{eyebrow}</p>}
        <h1 className="text-xl font-bold sm:text-3xl">{title}</h1>
        {description && <p className="mt-2 hidden max-w-2xl text-sm text-muted-foreground sm:block">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">{actions}</div>}
    </div>
  );
}
