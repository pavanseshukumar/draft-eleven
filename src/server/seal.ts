import "server-only";

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { serverSecret } from "./firebase";

/**
 * Everyone in a room can read its log, so what they must not know yet is written there encrypted.
 * Every copy of the server derives the same key from the service account.
 */
let key: Buffer | null = null;
const sealKey = () => (key ??= createHash("sha256").update("gully-club seal v1\n").update(serverSecret() ?? randomBytes(32)).digest());

/** Padded, so that its length says nothing. */
const LENGTH = 64;

export function seal(text: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", sealKey(), iv);
  const body = Buffer.concat([cipher.update(text.padEnd(LENGTH), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

/** Null when it was sealed with another key, which happens if the service account was replaced. */
export function unseal(sealed: string): string | null {
  try {
    const raw = Buffer.from(sealed, "base64");
    const decipher = createDecipheriv("aes-256-gcm", sealKey(), raw.subarray(0, 12), { authTagLength: 16 });
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8").trimEnd();
  } catch {
    return null;
  }
}
