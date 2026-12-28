import "server-only";

import { OAuth2Client } from "google-auth-library";

export class NotSignedInError extends Error {}

const CERTS_URL = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
const verifier = new OAuth2Client();
let certs: { keys: Record<string, string>; until: number } | null = null;

/** Google rotates these keys and says how long each set is good for. */
async function publicKeys(): Promise<Record<string, string>> {
  if (certs && certs.until > Date.now()) return certs.keys;
  const res = await fetch(CERTS_URL, { cache: "no-store", signal: AbortSignal.timeout(8_000) });
  if (!res.ok) throw new Error(`Could not fetch the sign-in keys (status ${res.status}).`);
  const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get("cache-control") ?? "")?.[1] ?? 0);
  certs = { keys: (await res.json()) as Record<string, string>, until: Date.now() + maxAge * 1000 };
  return certs.keys;
}

/**
 * The local emulator issues unsigned tokens. They are accepted only when this variable is set, as in
 * the Firebase Admin SDK, and only for an emulator on this computer.
 */
const emulated = () => /^(127\.0\.0\.1|localhost):\d+$/.test(process.env.FIREBASE_AUTH_EMULATOR_HOST ?? "");

/** The user id of the signed-in person making a request, from their Firebase ID token. */
export async function userIdFrom(request: Request): Promise<string> {
  const token = /^Bearer (.+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
  const project = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!token || !project) throw new NotSignedInError("Sign in to play.");
  let claims: { sub?: string; aud?: unknown } | undefined;
  if (emulated()) {
    claims = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString() || "{}") as typeof claims;
    if (claims?.aud !== project) claims = undefined;
  } else {
    const keys = await publicKeys();
    const ticket = await verifier
      .verifySignedJwtWithCertsAsync(token, keys, project, [`https://securetoken.google.com/${project}`])
      .catch(() => null);
    claims = ticket?.getPayload();
  }
  if (!claims?.sub) throw new NotSignedInError("Your sign-in has expired. Sign in again.");
  return claims.sub;
}
