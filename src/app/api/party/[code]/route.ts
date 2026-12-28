import { parseAction, parseCode } from "@/domain/party/party";
import { badRequest, partyResponse, readBody } from "@/server/party-response";

/** Join a room, or act in it, with `{ action }`. */
export async function POST(request: Request, { params }: RouteContext<"/api/party/[code]">) {
  const code = parseCode((await params).code);
  const action = parseAction((await readBody(request))?.action);
  if (!code || !action) return badRequest();
  return partyResponse(request, async (server, uid) => ({ entries: await server.act(code, uid, action) }));
}
