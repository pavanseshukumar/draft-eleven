import { after } from "next/server";
import { parseSettings } from "@/domain/party/party";
import { availableFormats } from "@/server/dataset";
import { deleteOldRooms } from "@/server/party";
import { badRequest, partyResponse, readBody } from "@/server/party-response";

/** Open a party room with `{ settings, name }`. The caller becomes its host. */
export async function POST(request: Request) {
  const body = await readBody(request);
  const settings = parseSettings(body?.settings);
  const name = body?.name;
  if (!settings || !availableFormats().includes(settings.format) || typeof name !== "string") return badRequest();
  return partyResponse(request, async (server, uid) => {
    const code = await server.open(settings, uid, name);
    after(() => deleteOldRooms().catch((e: Error) => console.error("Could not delete old party rooms:", e.message)));
    return { code };
  });
}
