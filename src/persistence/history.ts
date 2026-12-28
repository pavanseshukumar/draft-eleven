"use client";

import { useEffect, useState } from "react";
import type { HistoryEntry } from "@/domain/match/match";
import { firebaseDatabase } from "@/lib/firebase";
import { savesFor } from "./saves";

const SHOWN = 100;

/** Sends finished matches that have not reached the account yet. Sending one twice does no harm. */
export async function sendHistory(uid: string): Promise<void> {
  const { outbox } = savesFor(uid);
  const waiting = outbox.get() ?? [];
  if (waiting.length === 0) return;
  const { db, ref, set } = await firebaseDatabase();
  for (const entry of waiting) {
    await set(ref(db, `users/${uid}/history/${entry.id}`), JSON.stringify(entry));
    outbox.set((outbox.get() ?? []).filter((e) => e.id !== entry.id));
  }
}

/** Keeps a finished match on this device until the account has it, so losing the connection doesn't lose the match. */
export function saveToHistory(uid: string, entry: HistoryEntry) {
  const { outbox } = savesFor(uid);
  outbox.set([...(outbox.get() ?? []).filter((e) => e.id !== entry.id), entry]);
  sendHistory(uid).catch((e: Error) => console.warn("This match will be saved to your history later:", e.message));
}

export async function deleteAccountData(uid: string): Promise<void> {
  const { db, ref, remove } = await firebaseDatabase();
  await remove(ref(db, `users/${uid}`));
  const { match, room, rooms, outbox } = savesFor(uid);
  for (const store of [...Object.values(match), room, rooms, outbox]) store.set(null);
}

/** The account's latest matches, newest first. Null while loading. */
export function useHistory(uid: string) {
  const [state, setState] = useState<{ entries: HistoryEntry[] | null; failed: boolean }>({ entries: null, failed: false });
  useEffect(() => {
    let stopped = false;
    let stop: (() => void) | null = null;
    const fail = () => !stopped && setState((s) => ({ ...s, failed: true }));
    firebaseDatabase()
      .then(({ db, ref, query, limitToLast, onValue }) => {
        if (stopped) return;
        stop = onValue(
          query(ref(db, `users/${uid}/history`), limitToLast(SHOWN)),
          (snapshot) => {
            const saved = Object.values((snapshot.val() ?? {}) as Record<string, string>);
            const entries = saved.map((text) => JSON.parse(text) as HistoryEntry).sort((a, b) => b.at.localeCompare(a.at));
            setState({ entries, failed: false });
          },
          fail,
        );
      })
      .catch(fail);
    return () => {
      stopped = true;
      stop?.();
    };
  }, [uid]);
  return state;
}
