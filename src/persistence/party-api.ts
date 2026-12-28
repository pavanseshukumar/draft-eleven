"use client";

import type { PartyAction, PartySettings } from "@/domain/party/party";
import { firebaseAuth } from "@/lib/firebase";

async function send<T>(method: "POST" | "DELETE", path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    const token = await firebaseAuth().currentUser?.getIdToken();
    res = await fetch(path, {
      method,
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error("No connection. Check your internet and try again.");
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? "Something went wrong. Try again.");
  return data;
}

/** Returns the new room's code. */
export const openRoom = async (settings: PartySettings, name: string) =>
  (await send<{ code: string }>("POST", "/api/party", { settings, name })).code;

/** Returns how many entries the room has once the action is in. */
export const actInRoom = async (code: string, action: PartyAction) =>
  (await send<{ entries: number }>("POST", `/api/party/${code}`, { action })).entries;

/** Closes the room for everyone if this account hosts it. Otherwise it changes nothing. */
export const deleteRoom = (code: string) => send<{ deleted: boolean }>("DELETE", `/api/party/${code}`);
