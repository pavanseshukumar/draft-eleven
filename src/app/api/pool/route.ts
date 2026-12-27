import { NextResponse } from "next/server";
import { isFormat } from "@/domain/config/formats";
import { availableFormats, getDataset } from "@/server/dataset";

/** Players who actually played for `franchise` in `season` (0 for a country, which has no season). */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const format = url.searchParams.get("format") ?? "ipl";
  const franchise = url.searchParams.get("franchise");
  const seasonParam = url.searchParams.get("season");
  const season = Number(seasonParam);
  if (!isFormat(format) || !franchise || !seasonParam || !Number.isInteger(season)) {
    return NextResponse.json({ error: "format, franchise and season are required" }, { status: 400 });
  }
  const pool = availableFormats().includes(format) ? getDataset(format).playerPool(franchise, season) : null;
  if (!pool) return NextResponse.json({ error: "Unknown team-season" }, { status: 404 });
  return NextResponse.json({ players: pool });
}
