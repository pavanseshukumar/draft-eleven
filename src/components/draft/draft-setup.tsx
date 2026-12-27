"use client";

import { Dices } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useGame } from "@/components/game/game-provider";
import { PageSkeleton } from "@/components/shared/loading";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/stat";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatOf, type Format } from "@/domain/config/formats";
import { POSITIONS } from "@/domain/config/game-config";
import type { DraftSession } from "@/domain/draft/draft";
import { MAX_NAME_LENGTH } from "@/domain/duel/duel";
import { FormatPicker } from "./format-picker";

/** Choose a format and a team name, then go to the draft room. */
export function DraftSetup({ formats }: { formats: Format[] }) {
  const game = useGame();
  if (!game.ready) return game.error ? <EmptyState title="Could not load your game">{game.error}</EmptyState> : <PageSkeleton />;
  const last = game.state?.drafts.at(-1) ?? null;
  return (
    <>
      <PageHeader eyebrow="New draft" title="Set up your draft" description="Pick a format, name your team and start rolling." />
      <SetupForm formats={formats} last={last} current={game.draft?.status === "in-progress" ? game.draft : null} />
    </>
  );
}

function SetupForm({ formats, last, current }: { formats: Format[]; last: DraftSession | null; current: DraftSession | null }) {
  const game = useGame();
  const router = useRouter();
  const lastFormat = formatOf(last).id;
  const [format, setFormat] = useState<Format>(formats.includes(lastFormat) ? lastFormat : formats[0]);
  const [name, setName] = useState(last?.name ?? "");
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setBusy(true);
    try {
      await game.startDraft({ format, name });
      router.push("/draft");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not start the draft");
      setBusy(false);
    }
  };

  return (
    <form
      className="surface max-w-2xl space-y-6 p-5 sm:p-6"
      onSubmit={(e) => {
        e.preventDefault();
        void start();
      }}
    >
      <FormatPicker value={format} options={formats} onChange={setFormat} />
      <label className="block max-w-sm space-y-1.5">
        <span className="text-sm font-medium">Team name</span>
        <Input value={name} maxLength={MAX_NAME_LENGTH} placeholder="My XI" autoComplete="off" onChange={(e) => setName(e.target.value)} />
      </label>
      {current && (
        <p role="note" className="rounded-lg border border-gold/40 p-4 text-sm text-muted-foreground">
          You have a draft in progress ({current.selections.length} of {POSITIONS.length} picked). Starting a new one abandons it, and
          it can&apos;t be resumed.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="lg" disabled={busy}>
          <Dices /> Start the draft
        </Button>
        {current && (
          <Button asChild variant="ghost" size="lg">
            <Link href="/draft">Keep current draft</Link>
          </Button>
        )}
      </div>
    </form>
  );
}
