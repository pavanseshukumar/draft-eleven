import "server-only";

import { NextResponse } from "next/server";
import { NotSignedInError, userIdFrom } from "./auth";
import { isRuleError, partyServer, RoomNotFoundError } from "./party";

export const badRequest = () => NextResponse.json({ error: "That request could not be understood." }, { status: 400 });

/** The request body as an object, or null. */
export async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  const body: unknown = await request.json().catch(() => null);
  return typeof body === "object" && body !== null ? (body as Record<string, unknown>) : null;
}

/** Runs a party request for the signed-in person, and turns errors into messages they can read. */
export async function partyResponse(
  request: Request,
  run: (server: NonNullable<ReturnType<typeof partyServer>>, uid: string) => Promise<unknown>,
) {
  try {
    const server = partyServer();
    if (!server) return NextResponse.json({ error: "Party mode isn't set up on this server." }, { status: 503 });
    return NextResponse.json(await run(server, await userIdFrom(request)));
  } catch (e) {
    if (e instanceof NotSignedInError) return NextResponse.json({ error: e.message }, { status: 401 });
    if (e instanceof RoomNotFoundError) return NextResponse.json({ error: e.message }, { status: 404 });
    if (isRuleError(e)) return NextResponse.json({ error: e.message }, { status: 409 });
    console.error("Party request failed:", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Something went wrong. Try again." }, { status: 500 });
  }
}
