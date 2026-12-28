"use client";

import { useEffect, useState } from "react";
import type { CardSet } from "@/domain/cards/cards";
import type { Format } from "@/domain/config/formats";

const cache = new Map<Format, Promise<CardSet>>();

/** Career cards for a format. Each format is downloaded once per visit; a failure can be retried. */
export function loadCardSet(format: Format): Promise<CardSet> {
  let request = cache.get(format);
  if (!request) {
    request = fetch(`/api/cards?format=${format}`).then((res) => {
      if (!res.ok) throw new Error("Could not load the players.");
      return res.json() as Promise<CardSet>;
    });
    request.catch(() => cache.delete(format));
    cache.set(format, request);
  }
  return request;
}

/** Pass null while there is nothing to load. */
export function useCardSet(format: Format | null) {
  const [state, setState] = useState<{ format: Format; set?: CardSet; error?: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!format) return;
    let cancelled = false;
    loadCardSet(format)
      .then((set) => !cancelled && setState({ format, set }))
      .catch(() => !cancelled && setState({ format, error: true }));
    return () => {
      cancelled = true;
    };
  }, [format, attempt]);
  const current = state?.format === format ? state : null;
  return {
    set: current?.set ?? null,
    failed: current?.error ?? false,
    retry: () => {
      setState(null);
      setAttempt((n) => n + 1);
    },
  };
}

/** Card sets for several formats at once. Loaded ones stay while others are on their way. */
export function useCardSets(formats: Format[]) {
  const [sets, setSets] = useState<Partial<Record<Format, CardSet>>>({});
  const [failed, setFailed] = useState(false);
  const key = formats.join();
  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    for (const format of key.split(",") as Format[])
      loadCardSet(format)
        .then((set) => !cancelled && setSets((old) => (old[format] === set ? old : { ...old, [format]: set })))
        .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [key]);
  return { sets, failed };
}
