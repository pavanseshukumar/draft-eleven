"use client";

import { useSyncExternalStore } from "react";

/** One value kept in this browser. Shared between tabs. */
export interface DeviceStore<T> {
  get(): T | null;
  set(value: T | null): void;
  subscribe(listener: () => void): () => void;
}

export function deviceStore<T>(key: string): DeviceStore<T> {
  let cache: { value: T | null } | null = null;
  const listeners = new Set<() => void>();
  const tell = () => listeners.forEach((l) => l());

  return {
    get() {
      if (!cache) {
        try {
          cache = { value: JSON.parse(window.localStorage.getItem(key) ?? "null") as T | null };
        } catch {
          cache = { value: null };
        }
      }
      return cache.value;
    },
    set(value) {
      cache = { value };
      try {
        if (value === null) window.localStorage.removeItem(key);
        else window.localStorage.setItem(key, JSON.stringify(value));
      } catch {
        // Storage is full or blocked. The match carries on in memory.
      }
      tell();
    },
    subscribe(listener) {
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
  };
}

/** Undefined until the browser's storage can be read. */
export const useDeviceStore = <T,>(store: DeviceStore<T>): T | null | undefined =>
  useSyncExternalStore<T | null | undefined>(store.subscribe, store.get, () => undefined);
