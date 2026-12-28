import { parseAction, parseCode } from "@/domain/party/party";
import { isEmoji } from "@/domain/party/reactions";
import { badRequest, partyResponse, readBody } from "@/server/party-response";

/** Join a room, or act in it, with `{ action, seen }`, where `seen` is how many entries the phone has. Or send the room an emoji, with `{ reaction }`. */
export async function POST(request: Request, { params }: RouteContext<"/api/party/[code]">) {
  const code = parseCode((await params).code);
  const body = await readBody(request);
  const reaction = body?.reaction;
  if (code && isEmoji(reaction))
    return partyResponse(request, async (server, uid) => {
      await server.react(code, uid, reaction);
      return {};
    });
  const action = parseAction(body?.action);
  const seen = typeof body?.seen === "number" ? body.seen : 0;
  if (!code || !action) return badRequest();
  return partyResponse(request, async (server, uid) => ({ entries: await server.act(code, uid, action, seen) }));
}

/** Delete a room. Only its host can; for anyone else nothing happens. */
export async function DELETE(request: Request, { params }: RouteContext<"/api/party/[code]">) {
  const code = parseCode((await params).code);
  if (!code) return badRequest();
  return partyResponse(request, async (server, uid) => ({ deleted: await server.remove(code, uid) }));
}
