"use client";

import type { GameId, HistoryEntry, Match } from "@/domain/match/match";
import { deviceStore, type DeviceStore } from "./device-store";

/** What this browser keeps for one account. */
export interface Saves {
  /** The Pass & Play match on the table in each game. */
  match: Record<GameId, DeviceStore<Match>>;
  /** The code of the last party room. */
  room: DeviceStore<string>;
  /** Finished matches that have not reached the account's history yet. */
  outbox: DeviceStore<HistoryEntry[]>;
}

const byAccount = new Map<string, Saves>();

export function savesFor(uid: string): Saves {
  let saves = byAccount.get(uid);
  if (!saves) {
    // The app's first name. Changing it would lose the matches people have in progress.
    const store = <T,>(name: string) => deviceStore<T>(`draft-xi:${uid}:${name}`);
    saves = {
      match: { draft: store("draft"), trumps: store("trumps"), noughts: store("noughts") },
      room: store("room"),
      outbox: store("outbox"),
    };
    byAccount.set(uid, saves);
  }
  return saves;
}
