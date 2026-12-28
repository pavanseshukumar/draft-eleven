"use client";

import { ChevronRight, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { GameArt, gameSide } from "./game-art";
import { PartySheet } from "./party-sheet";
import { RoomsSheet } from "./rooms-sheet";
import { useAccount } from "@/components/auth/auth-provider";
import { AppScreen } from "@/components/layout/app-screen";
import { Button } from "@/components/ui/button";
import { CodeInput, FormError } from "@/components/ui/field";
import type { Format } from "@/domain/config/formats";
import { PARTY } from "@/domain/config/game-config";
import { GAME_IDS, GAMES, playersLabel, sideNames, type GameId, type Match } from "@/domain/match/match";
import { parseCode } from "@/domain/party/party";
import { cn } from "@/lib/utils";
import { useDeviceStore } from "@/persistence/device-store";
import { savesFor } from "@/persistence/saves";

/** One tap back into something unfinished. */
const RESUME = "flex min-h-11 items-center gap-1 rounded-full bg-tint pr-3 pl-4 text-sm font-medium transition-colors hover:bg-bright [&_svg]:size-4";

export function Home({ formats }: { formats: Format[] }) {
  const { account } = useAccount();
  const { match, room, rooms } = savesFor(account.uid);
  const saved = [useDeviceStore(match.draft), useDeviceStore(match.trumps), useDeviceStore(match.noughts)];
  const unfinished = saved.filter((m): m is Match => m?.session.status === "in-progress");
  const lastRoom = useDeviceStore(room);
  const listed = useDeviceStore(rooms) ?? [];
  const myRooms = lastRoom && !listed.some((r) => r.code === lastRoom) ? [{ code: lastRoom }, ...listed] : listed;
  const [managing, setManaging] = useState(false);
  const [opening, setOpening] = useState(false);

  return (
    <AppScreen
      header={
        <>
          <h1 className="text-2xl md:text-3xl">What are we playing, {account.name}?</h1>
          <div className="mt-4 flex flex-col gap-3 short:mt-3 short:gap-2 md:mt-6 md:flex-row md:items-end md:gap-8">
            <Button size="lg" onClick={() => setOpening(true)}><Users aria-hidden="true" /> Start a party</Button>
            <JoinRoom />
          </div>
        </>
      }
    >
      {opening && <PartySheet formats={formats} onClose={() => setOpening(false)} />}
      {managing && <RoomsSheet uid={account.uid} rooms={myRooms} onClose={() => setManaging(false)} />}
      {(myRooms.length > 0 || unfinished.length > 0) && (
        <section className="mb-2 flex flex-wrap items-center gap-1.5">
          <h2 className="mr-1.5 text-lg">Carry on</h2>
          {lastRoom && <Link href={`/party/${lastRoom}`} className={RESUME}>Room {lastRoom}<ChevronRight aria-hidden="true" /></Link>}
          {unfinished.map((m) => (
            <Link key={m.game} href={`/play/${m.game}`} className={RESUME} aria-label={`${GAMES[m.game].name}, ${sideNames(m).join(", ")}, on this phone`}>
              {GAMES[m.game].name}<ChevronRight aria-hidden="true" />
            </Link>
          ))}
          {myRooms.length > 0 && <button type="button" className={cn(RESUME, "bg-mist pr-4")} onClick={() => setManaging(true)}>My rooms</button>}
        </section>
      )}
      <section>
        <h2 className="mb-2 text-lg">New match</h2>
        {/* One wide and four small on a phone, then two over three. */}
        <ul className="grid grid-cols-2 gap-2 md:grid-cols-6 md:gap-3">
          {GAME_IDS.map((id, i) => <GameTile key={id} game={id} size={i === 0 ? "wide" : i === 1 ? "wide on large screens" : "small"} />)}
        </ul>
      </section>
    </AppScreen>
  );
}

function GameTile({ game, size }: { game: GameId; size: "wide" | "wide on large screens" | "small" }) {
  const { name, short } = GAMES[game];
  return (
    <li data-side={gameSide(game)} className={cn("min-w-0 text-ink", size === "wide" && "col-span-2", size === "small" ? "md:col-span-2" : "md:col-span-3")}>
      <Link
        href={`/play/${game}`}
        className={cn(
          "relative flex h-full gap-2.5 rounded-3xl bg-tint p-4 transition duration-150 hover:bg-bright active:scale-[0.98] md:p-5",
          size === "wide" ? "flex-row-reverse items-center" : "flex-col",
          size === "wide on large screens" && "md:flex-row-reverse md:items-center",
        )}
      >
        <GameArt game={game} className={cn(size === "wide" ? "size-22" : "size-14 md:size-16", size !== "small" && "md:size-28")} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-lg leading-tight font-semibold">{name}</span>
          <span className="mt-1 text-sm leading-snug">{short}</span>
          {/* Beside the picture on a small tile, where it saves a line. */}
          <span className={cn("text-xs font-medium", size === "wide" ? "mt-2" : "absolute top-4 right-4 w-12 text-right md:top-5 md:right-5", size === "wide on large screens" && "md:static md:mt-2 md:w-auto md:text-left")}>{playersLabel(GAMES[game])}</span>
        </span>
      </Link>
    </li>
  );
}

function JoinRoom() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState(false);
  return (
    <form
      className="w-full max-w-md"
      onSubmit={(e) => {
        e.preventDefault();
        const parsed = parseCode(code);
        if (parsed) router.push(`/party/${parsed}`);
        else setError(true);
      }}
    >
      <label htmlFor="code" className="mb-1.5 block text-sm font-medium">Got a room code?</label>
      <div className="flex gap-2">
        <CodeInput
          id="code"
          length={PARTY.codeLength}
          value={code}
          onChange={(next) => {
            setCode(next);
            setError(false);
          }}
          aria-invalid={error || undefined}
          aria-describedby={error ? "code-error" : undefined}
        />
        <Button type="submit" className="h-13">Join</Button>
      </div>
      {error && <FormError id="code-error">A room code is {PARTY.codeLength} letters, with no vowels. Check it and try again.</FormError>}
    </form>
  );
}
