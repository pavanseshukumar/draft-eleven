"use client";

/**
 * Versus games are pass-and-play on one device, so they are kept in this browser's
 * localStorage whatever backend the single-player game uses.
 * Each store is an external store for useSyncExternalStore.
 */
export interface StoredMatch {
  id: string;
  status: "in-progress" | "finished" | "abandoned";
}

export function createMatchStore<T extends StoredMatch>(key: string, keep = 20) {
  let cache: T[] | null = null;
  const listeners = new Set<() => void>();

  const getAll = (): T[] => {
    if (cache) return cache;
    try {
      const parsed: unknown = JSON.parse(window.localStorage.getItem(key) ?? "[]");
      cache = Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      cache = [];
    }
    return cache;
  };

  return {
    getAll,
    /** Nothing is known on the server; the UI shows a skeleton until the client store is read. */
    getServer: (): T[] | null => null,
    subscribe(listener: () => void) {
      listeners.add(listener);
      const onStorage = (e: StorageEvent) => {
        if (e.key === key) {
          cache = null;
          listener();
        }
      };
      window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(listener);
        window.removeEventListener("storage", onStorage);
      };
    },
    save(match: T) {
      const all = getAll();
      const next = all.some((m) => m.id === match.id) ? all.map((m) => (m.id === match.id ? match : m)) : [...all, match];
      const trimmed = next.slice(-keep);
      window.localStorage.setItem(key, JSON.stringify(trimmed));
      cache = trimmed;
      for (const l of listeners) l();
    },
  };
}

export type MatchStore<T extends StoredMatch> = ReturnType<typeof createMatchStore<T>>;

/** The match to show: the latest one unless it was abandoned. */
export const currentMatch = <T extends StoredMatch>(matches: T[]): T | null => {
  const last = matches.at(-1);
  return last && last.status !== "abandoned" ? last : null;
};
