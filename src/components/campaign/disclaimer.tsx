import { Info } from "lucide-react";
import Link from "next/link";

export function Disclaimer({ compact = false }: { compact?: boolean }) {
  return (
    <aside className="surface p-4 text-xs text-muted-foreground" aria-label="Simulation disclaimer">
      <p className="mb-1.5 flex items-center gap-1.5 font-semibold text-foreground">
        <Info className="size-3.5 text-gold" aria-hidden="true" /> Game simulation
      </p>
      <p>
        Results are hypothetical, generated ball by ball from era-adjusted historical statistics. They are not real IPL results
        and not predictions of real-world matches.
      </p>
      {!compact && (
        <p className="mt-2">
          Every match uses a stored seed, so the same teams and seed always reproduce the same scorecard.{" "}
          <Link href="/data" className="text-gold underline-offset-4 hover:underline">How the model works</Link>
        </p>
      )}
    </aside>
  );
}
