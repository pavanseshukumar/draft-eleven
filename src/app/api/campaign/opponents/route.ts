import { NextResponse } from "next/server";
import { generateOpponents } from "@/domain/campaign/campaign";
import { getDataset } from "@/server/dataset";

/** Deterministic 14-match fixture list for a campaign seed. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { seed?: unknown } | null;
  const seed = Number(body?.seed);
  if (!Number.isInteger(seed) || seed < 0) {
    return NextResponse.json({ error: "A non-negative integer seed is required" }, { status: 400 });
  }
  const ds = getDataset();
  return NextResponse.json({ opponents: generateOpponents(ds.allOpponents(), seed), reference: ds.reference });
}
