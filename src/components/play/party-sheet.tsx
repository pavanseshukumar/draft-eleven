"use client";

import { ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { startTransition, useState } from "react";
import { GameBadge } from "./game-art";
import { useAccount } from "@/components/auth/auth-provider";
import { Ball } from "@/components/ui/ball";
import { Choice, FormError } from "@/components/ui/field";
import { RowText, TAP_ROW } from "@/components/ui/row";
import { Sheet } from "@/components/ui/sheet";
import { FORMATS, type Format } from "@/domain/config/formats";
import { CLASH, PARTY, TRUMPS, WHOAMI } from "@/domain/config/game-config";
import { formatFor, GAME_IDS, GAMES, playersLabel, type GameId } from "@/domain/match/match";
import { openRoom } from "@/persistence/party-api";
import { savesFor } from "@/persistence/saves";

/** The short way to a room: tap a game and it opens. The game's own page has every setting. */
export function PartySheet({ formats, onClose }: { formats: Format[]; onClose: () => void }) {
  const router = useRouter();
  const { account } = useAccount();
  const [format, setFormat] = useState(formats[0]);
  const [turnSeconds, setTurnSeconds] = useState<number>(PARTY.defaultTurnSeconds);
  const [opening, setOpening] = useState<GameId | null>(null);
  const [error, setError] = useState<string | null>(null);

  const open = async (game: GameId) => {
    setOpening(game);
    setError(null);
    try {
      // Games where everyone plays at once have a pace of their own.
      const { time } = GAMES[game];
      const code = await openRoom({ game, format, turnSeconds: time.options === PARTY.turnSeconds ? turnSeconds : time.default, hideRatings: false, callsEach: TRUMPS.defaultCalls, rounds: WHOAMI.defaultRounds, handSize: CLASH.defaultHand }, account.name);
      savesFor(account.uid).room.set(code);
      // The sheet stays up until the room is there, and is closed for coming back.
      startTransition(() => {
        router.push(`/party/${code}`);
        onClose();
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "The room didn't open. Try again.");
      setOpening(null);
    }
  };

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} title="Start a party" description="Everyone plays on their own phone. Tap a game to open a room, then send friends the link.">
      <div className="space-y-5">
        <Choice label="Format" value={format} options={formats.map((f) => ({ value: f, label: FORMATS[f].label }))} onChange={setFormat} />
        <Choice
          label="Time for each turn"
          value={turnSeconds}
          options={PARTY.turnSeconds.map((s) => ({ value: s as number, label: s < 60 ? `${s} sec` : `${s / 60} min` }))}
          onChange={setTurnSeconds}
          hint="Games where everyone plays at once set their own pace. You can change it in the room."
        />
      </div>
      <ul className="mt-4">
        {GAME_IDS.map((id) => (
          <li key={id}>
            <button type="button" disabled={opening !== null} className={TAP_ROW} onClick={() => open(id)}>
              <GameBadge game={id} />
              <RowText name={GAMES[id].name} note={opening === id ? "Opening the room…" : `For ${playersLabel(GAMES[id])}${formatFor(id, format) === format ? "" : `, with ${FORMATS[formatFor(id, format)].plural}`}`} />
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-ink text-white">{opening === id ? <Ball className="size-11" /> : <ChevronRight className="size-5" aria-hidden="true" />}</span>
            </button>
          </li>
        ))}
      </ul>
      {error && <FormError>{error}</FormError>}
    </Sheet>
  );
}
