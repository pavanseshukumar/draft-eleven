"use client";

import { ChevronRight, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PartySheet } from "./party-sheet";
import { RoomsSheet } from "./rooms-sheet";
import { useAccount } from "@/components/auth/auth-provider";
import { AppScreen } from "@/components/layout/app-screen";
import { Button } from "@/components/ui/button";
import { CodeInput, FormError } from "@/components/ui/field";
import { Chip, RowText, TAP_ROW } from "@/components/ui/row";
import type { Format } from "@/domain/config/formats";
import { PARTY } from "@/domain/config/game-config";
import { GAME_IDS, GAMES, sideNames, type Match } from "@/domain/match/match";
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
        <h2 className="text-lg">New match</h2>
        <ul>
          {GAME_IDS.map((id, i) => {
            const { name, pitch, minPlayers, maxPlayers } = GAMES[id];
            return (
              <li key={id}>
                <Link href={`/play/${id}`} className={cn(TAP_ROW, "min-h-17 py-1.5 short:min-h-0 short:py-0.5")}>
                  <RowText name={name} note={pitch} className="max-w-prose" />
                  <Chip value={minPlayers === maxPlayers ? minPlayers : `${minPlayers} to ${maxPlayers}`} unit="players" side={i} />
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    </AppScreen>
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
