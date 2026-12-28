"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAccount } from "@/components/auth/auth-provider";
import { AppScreen } from "@/components/layout/app-screen";
import { Button } from "@/components/ui/button";
import { FormError, Input } from "@/components/ui/field";
import { Chip, RowText, TAP_ROW } from "@/components/ui/row";
import { FORMATS } from "@/domain/config/formats";
import { PARTY } from "@/domain/config/game-config";
import { GAME_IDS, GAMES, sideNames, type Match } from "@/domain/match/match";
import { parseCode } from "@/domain/party/party";
import { useDeviceStore } from "@/persistence/device-store";
import { savesFor } from "@/persistence/saves";

export function Home() {
  const { account } = useAccount();
  const { match, room } = savesFor(account.uid);
  const saved = [useDeviceStore(match.draft), useDeviceStore(match.trumps), useDeviceStore(match.noughts)];
  const unfinished = saved.filter((m): m is Match => m?.session.status === "in-progress");
  const lastRoom = useDeviceStore(room);

  return (
    <AppScreen header={<><h1 className="text-3xl">What are we playing, {account.name}?</h1><JoinRoom /></>}>
      {(lastRoom || unfinished.length > 0) && (
        <section className="mb-8">
          <h2 className="mt-4 mb-1 text-xl">Carry on</h2>
          <ul>
            {lastRoom && (
              <li>
                <Link href={`/party/${lastRoom}`} className={TAP_ROW}>
                  <RowText name={`Room ${lastRoom}`} note="Party" />
                  <ChevronRight className="size-6 shrink-0" aria-hidden="true" />
                </Link>
              </li>
            )}
            {unfinished.map((m) => (
              <li key={m.game}>
                <Link href={`/play/${m.game}`} className={TAP_ROW}>
                  <RowText name={GAMES[m.game].name} note={`${sideNames(m).join(", ")}. ${FORMATS[m.session.format ?? "ipl"].label}, on this phone.`} />
                  <ChevronRight className="size-6 shrink-0" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h2 className="mt-4 mb-1 text-xl">New match</h2>
        <ul>
          {GAME_IDS.map((id, i) => {
            const { name, pitch, minPlayers, maxPlayers } = GAMES[id];
            return (
              <li key={id}>
                <Link href={`/play/${id}`} className={TAP_ROW}>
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
      className="mt-6 max-w-md"
      onSubmit={(e) => {
        e.preventDefault();
        const parsed = parseCode(code);
        if (parsed) router.push(`/party/${parsed}`);
        else setError(true);
      }}
    >
      <label htmlFor="code" className="mb-1.5 block font-medium">Got a room code?</label>
      <div className="flex gap-2">
        <Input
          id="code"
          value={code}
          onChange={(e) => {
            setCode(e.target.value.toUpperCase());
            setError(false);
          }}
          placeholder="BCDFG"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          aria-invalid={error || undefined}
          aria-describedby={error ? "code-error" : undefined}
          className="bg-white font-semibold tracking-[0.12em] placeholder:font-normal"
        />
        <Button type="submit" className="h-13">Join</Button>
      </div>
      {error && <FormError id="code-error">A room code is {PARTY.codeLength} letters, with no vowels. Check it and try again.</FormError>}
    </form>
  );
}
