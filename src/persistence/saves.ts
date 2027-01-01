"use client";

import type { Format } from "@/domain/config/formats";
import { PARTY } from "@/domain/config/game-config";
import type { GameId, HistoryEntry, Match } from "@/domain/match/match";
import { deviceStore, type DeviceStore } from "./device-store";

/** A party room this account has been in. Only the code is known for one saved before rooms were listed. */
export interface SavedRoom {
  code: string;
  game?: GameId;
  format?: Format;
  /** When it was opened. */
  at?: string;
}

/** What this browser keeps for one account. */
export interface Saves {
  /** The Pass & Play match on the table in each game. */
  match: Record<GameId, DeviceStore<Match>>;
  /** The code of the last party room. */
  room: DeviceStore<string>;
  /** Every party room lately, newest first. */
  rooms: DeviceStore<SavedRoom[]>;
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
      match: { draft: store("draft"), auction: store("auction"), whoami: store("whoami"), trumps: store("trumps"), noughts: store("noughts"), clash: store("clash"), jersey: store("jersey"), ring: store("ring") },
      room: store("room"),
      rooms: store("rooms"),
      outbox: store("outbox"),
    };
    byAccount.set(uid, saves);
  }
  return saves;
}

/** Adds a room to the list, and drops the ones that have been deleted by now. */
export function rememberRoom(uid: string, room: Required<SavedRoom>) {
  const { rooms } = savesFor(uid);
  const oldest = Date.now() - (PARTY.keepDays + 1) * 86_400_000;
  const others = (rooms.get() ?? []).filter((r) => r.code !== room.code && Date.parse(r.at ?? "") > oldest);
  rooms.set([room, ...others].sort((a, b) => b.at!.localeCompare(a.at!)));
}

export function forgetRoom(uid: string, code: string) {
  const { room, rooms } = savesFor(uid);
  if (room.get() === code) room.set(null);
  rooms.set((rooms.get() ?? []).filter((r) => r.code !== code));
}
