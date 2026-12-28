import "server-only";

import fs from "node:fs";
import { JWT } from "google-auth-library";

/**
 * Server access to the Firebase Realtime Database over its REST API. Plain HTTPS requests suit
 * short-lived serverless functions, where the Admin SDK would open a socket on every cold start.
 * The service account bypasses the database rules, so browsers must never get these credentials.
 */
interface Credentials {
  email: string;
  key: string;
}

const SCOPES = ["https://www.googleapis.com/auth/userinfo.email", "https://www.googleapis.com/auth/firebase.database"];
const TIMEOUT_MS = 8_000;

const databaseUrl = () => process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL?.replace(/\/+$/, "") ?? "";

let credentials: Credentials | null | undefined;

/** From the two variables on a host, or from a key file kept outside the project on a developer's computer. */
function firebaseCredentials(): Credentials | null {
  if (credentials !== undefined) return credentials;
  const { FIREBASE_CLIENT_EMAIL: email, FIREBASE_PRIVATE_KEY: key, FIREBASE_KEY_FILE: file } = process.env;
  if (email && key) {
    // Hosting dashboards often keep the line breaks of the key as a literal \n.
    credentials = { email, key: key.replace(/\\n/g, "\n") };
  } else if (file) {
    const json = JSON.parse(fs.readFileSync(/* turbopackIgnore: true */ file, "utf-8")) as { client_email: string; private_key: string };
    credentials = { email: json.client_email, key: json.private_key };
  } else {
    credentials = null;
  }
  return credentials;
}

/** The local database emulator, which takes a fixed token instead of a service account. */
const emulated = () => /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(databaseUrl());

export const firebaseConfigured = () => databaseUrl() !== "" && (emulated() || firebaseCredentials() !== null);

/** Something only this server knows, the same on every copy of it. Null when there is no service account. */
export const serverSecret = () => (emulated() ? "emulator" : (firebaseCredentials()?.key ?? null));

let client: JWT | null = null;

async function accessToken() {
  if (emulated()) return "owner";
  const account = firebaseCredentials();
  if (!account) throw new Error("Firebase is not configured.");
  client ??= new JWT({ email: account.email, key: account.key, scopes: SCOPES });
  return (await client.getAccessToken()).token;
}

async function request(path: string, init: { method?: string; body?: unknown; ifMatch?: string; query?: Record<string, string> } = {}) {
  const query = init.query ? `?${new URLSearchParams(init.query)}` : "";
  return fetch(`${databaseUrl()}/${path}.json${query}`, {
    method: init.method ?? "GET",
    headers: { authorization: `Bearer ${await accessToken()}`, ...(init.ifMatch ? { "if-match": init.ifMatch } : {}) },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

async function requireOk(res: Response, what: string) {
  if (!res.ok) throw new Error(`Realtime Database ${what} failed with status ${res.status}.`);
  return res;
}

export async function dbGet<T>(path: string, query?: Record<string, string>): Promise<T | null> {
  return (await requireOk(await request(path, { query }), "read")).json() as Promise<T | null>;
}

/** Writes only if nothing is there yet. False when someone else got there first. */
export async function dbCreate(path: string, value: unknown): Promise<boolean> {
  const res = await request(path, { method: "PUT", body: value, ifMatch: "null_etag" });
  if (res.status === 412) return false;
  await requireOk(res, "write");
  return true;
}

/** Writes several places at once; null deletes. Keys are paths from the root. */
export async function dbUpdate(values: Record<string, unknown>): Promise<void> {
  await requireOk(await request("", { method: "PATCH", body: values }), "update");
}
