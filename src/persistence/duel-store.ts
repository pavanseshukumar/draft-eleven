"use client";

/**
 * Versus drafts are pass-and-play on one device, so they are kept in this browser's
 * localStorage whatever backend the single-player game uses.
 * Exposed as an external store for useSyncExternalStore.
 */
import type { DuelSession } from "@/domain/duel/duel";

const KEY = "draft-xi:duels:v1";
const KEEP = 20;

let cache: DuelSession[] | null = null;
const listeners = new Set<() => void>();

function read(): DuelSession[] {
  if (cache) return cache;
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    cache = Array.isArray(parsed) ? (parsed as DuelSession[]) : [];
  } catch {
    cache = [];
  }
  return cache;
}

function emit() {
  for (const l of listeners) l();
}

export function subscribeDuels(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = null;
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export const getDuels = (): DuelSession[] => read();
/** Nothing is known on the server; the UI shows a skeleton until the client store is read. */
export const getServerDuels = (): DuelSession[] | null => null;

export function saveDuel(duel: DuelSession) {
  const all = read();
  const next = all.some((d) => d.id === duel.id) ? all.map((d) => (d.id === duel.id ? duel : d)) : [...all, duel];
  const trimmed = next.slice(-KEEP);
  window.localStorage.setItem(KEY, JSON.stringify(trimmed));
  cache = trimmed;
  emit();
}

/** The duel to show: the latest one unless it was abandoned. */
export const currentDuel = (duels: DuelSession[]) => {
  const last = duels.at(-1);
  return last && last.status !== "abandoned" ? last : null;
};
