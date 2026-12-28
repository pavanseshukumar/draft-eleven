"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useCardSets } from "@/components/play/use-card-set";
import { cardFormats, replay, type CardSource, type PartyEntry, type PartyRoom } from "@/domain/party/party";
import { firebaseDatabase } from "@/lib/firebase";

interface Feed {
  /** Null until the first answer from the database. */
  entries: PartyEntry[] | null;
  /** How many entries there were when this page connected. Later ones happened live. */
  seen: number;
  online: boolean;
  /** Add to this device's clock to get server time, in milliseconds. */
  clockOffset: number;
  failed: boolean;
}

const START: Feed = { entries: null, seen: 0, online: true, clockOffset: 0, failed: false };
const OFFLINE_NOTICE_MS = 2_000;
/** A phone that was locked or in another app this long may have lost its connection without noticing. */
const STALE_AFTER_MS = 5_000;

async function listen(code: string, update: (change: (feed: Feed) => Feed) => void): Promise<() => void> {
  const { db, ref, onValue, goOffline, goOnline } = await firebaseDatabase();
  const parsed = new Map<string, PartyEntry>();
  let offlineTimer: ReturnType<typeof setTimeout> | undefined;
  // Connect afresh on return, rather than wait for the old connection to be found dead.
  let hiddenAt: number | null = null;
  const onVisibility = () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (hiddenAt !== null) {
      if (Date.now() - hiddenAt >= STALE_AFTER_MS) {
        goOffline(db);
        goOnline(db);
      }
      hiddenAt = null;
    }
  };
  document.addEventListener("visibilitychange", onVisibility);
  const stops = [
    onValue(
      ref(db, `rooms/${code}/log`),
      (snapshot) => {
        const log = (snapshot.val() ?? {}) as Record<string, string>;
        // Entries never change, so each is read once. That also lets the room carry on from the last one.
        const entries = Object.keys(log).sort().map((k) => {
          const entry = parsed.get(k) ?? (JSON.parse(log[k]) as PartyEntry);
          parsed.set(k, entry);
          return entry;
        });
        update((feed) => ({ ...feed, entries, seen: feed.entries === null ? entries.length : feed.seen }));
      },
      () => update((feed) => ({ ...feed, failed: true })),
    ),
    onValue(ref(db, ".info/connected"), (snapshot) => {
      clearTimeout(offlineTimer);
      if (snapshot.val() === true) update((feed) => ({ ...feed, online: true }));
      // Connecting takes a moment, and short drops don't matter.
      else offlineTimer = setTimeout(() => update((feed) => ({ ...feed, online: false })), OFFLINE_NOTICE_MS);
    }),
    onValue(ref(db, ".info/serverTimeOffset"), (snapshot) => update((feed) => ({ ...feed, clockOffset: Number(snapshot.val()) || 0 }))),
  ];
  return () => {
    clearTimeout(offlineTimer);
    document.removeEventListener("visibilitychange", onVisibility);
    for (const stop of stops) stop();
  };
}

type RoomState =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "failed"; message: string }
  | { status: "open"; room: PartyRoom; entries: PartyEntry[] };

/** The live state of one room. Mount with `key={code}`. */
export function usePartyRoom(code: string) {
  const [feed, setFeed] = useState(START);

  useEffect(() => {
    let stopped = false;
    let stop: (() => void) | null = null;
    listen(code, (change) => !stopped && setFeed(change))
      .then((s) => (stopped ? s() : (stop = s)))
      .catch(() => !stopped && setFeed((feed) => ({ ...feed, failed: true })));
    return () => {
      stopped = true;
      stop?.();
    };
  }, [code]);

  const { entries, failed } = feed;
  const { played, next } = useMemo(() => cardFormats(entries ?? []), [entries]);
  // The next match's cards load while everyone is still in the lobby.
  const { sets, failed: cardsFailed } = useCardSets([...new Set(next ? [...played, next] : played)]);
  const cards = useCallback<CardSource>((format) => sets[format] ?? null, [sets]);

  const state = useMemo((): RoomState => {
    if (failed) return { status: "failed", message: "The room didn't open. Check your connection and reload the page." };
    if (cardsFailed) return { status: "failed", message: "The players didn't load. Check your connection and reload the page." };
    if (!entries) return { status: "loading" };
    if (entries.length === 0) return { status: "missing" };
    if (played.some((format) => !cards(format))) return { status: "loading" };
    try {
      return { status: "open", room: replay(code, entries, cards), entries };
    } catch {
      return { status: "failed", message: "This room was opened with an older version of the game. Open a new one." };
    }
  }, [code, entries, failed, played, cards, cardsFailed]);

  return { state, cards, seen: feed.seen, online: feed.online, clockOffset: feed.clockOffset };
}
