import { NextResponse } from "next/server";
import { isFormat } from "@/domain/config/formats";
import { availableFormats, getCardSet } from "@/server/dataset";

/** Every player's career card in one format, for the versus games. */
export async function GET(request: Request) {
  const format = new URL(request.url).searchParams.get("format");
  if (!isFormat(format) || !availableFormats().includes(format))
    return NextResponse.json({ error: "Unknown format" }, { status: 404 });
  return NextResponse.json(getCardSet(format));
}
