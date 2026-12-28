import { createSign, generateKeyPairSync } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NotSignedInError, userIdFrom } from "@/server/auth";

const PROJECT = "test-project";
const pair = () => generateKeyPairSync("rsa", { modulusLength: 2048, publicKeyEncoding: { type: "spki", format: "pem" }, privateKeyEncoding: { type: "pkcs8", format: "pem" } });
const google = pair();
const stranger = pair();
const encode = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
const nowSeconds = () => Math.floor(Date.now() / 1000);

function token(claims: Record<string, unknown> = {}, { key = google.privateKey, alg = "RS256" } = {}) {
  const head = encode({ alg, kid: "k1", typ: "JWT" });
  const body = encode({ iss: `https://securetoken.google.com/${PROJECT}`, aud: PROJECT, sub: "ann", iat: nowSeconds() - 10, exp: nowSeconds() + 3600, ...claims });
  const signature = alg === "none" ? "" : createSign("RSA-SHA256").update(`${head}.${body}`).sign(key, "base64url");
  return `${head}.${body}.${signature}`;
}
const ask = (t?: string) => userIdFrom(new Request("http://localhost/api/party", { headers: t ? { authorization: `Bearer ${t}` } : {} }));

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID", PROJECT);
  vi.stubEnv("FIREBASE_AUTH_EMULATOR_HOST", "");
  vi.stubGlobal("fetch", async () => Response.json({ k1: google.publicKey }, { headers: { "cache-control": "public, max-age=3600" } }));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("sign-in tokens", () => {
  it("accepts a token Google signed for this project", async () => {
    expect(await ask(token())).toBe("ann");
  });

  it.each([
    ["nothing", undefined],
    ["something that isn't a token", "hello"],
    ["a token somebody else signed", token({}, { key: stranger.privateKey })],
    ["an unsigned token", token({}, { alg: "none" })],
    ["a token for another project", token({ aud: "other" })],
    ["a token from another issuer", token({ iss: "https://example.test" })],
    ["an expired token", token({ iat: nowSeconds() - 7200, exp: nowSeconds() - 3600 })],
    ["a token without a user", token({ sub: "" })],
  ])("refuses %s", async (_, t) => {
    await expect(ask(t)).rejects.toThrow(NotSignedInError);
  });

  it("takes unsigned tokens only from an emulator on this computer", async () => {
    vi.stubEnv("FIREBASE_AUTH_EMULATOR_HOST", "auth.example.test:9099");
    await expect(ask(token({}, { alg: "none" }))).rejects.toThrow(NotSignedInError);
    vi.stubEnv("FIREBASE_AUTH_EMULATOR_HOST", "127.0.0.1:9099");
    expect(await ask(token({}, { alg: "none" }))).toBe("ann");
  });
});
