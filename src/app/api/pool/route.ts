import { NextResponse } from "next/server";
import { getDataset } from "@/server/dataset";

/** Players who actually played for `franchise` in `season`. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const franchise = url.searchParams.get("franchise");
  const season = Number(url.searchParams.get("season"));
  if (!franchise || !Number.isInteger(season)) {
    return NextResponse.json({ error: "franchise and season are required" }, { status: 400 });
  }
  const pool = getDataset().playerPool(franchise, season);
  if (!pool) return NextResponse.json({ error: "Unknown team-season" }, { status: 404 });
  return NextResponse.json({ players: pool });
}
