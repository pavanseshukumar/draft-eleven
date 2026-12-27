import fs from "node:fs";
import path from "node:path";
import { indexDataset, type DatasetIndex } from "@/data/dataset-index";
import type { Format } from "@/domain/config/formats";
import type { Dataset, SeasonPlayer } from "@/domain/types";

const cache = new Map<string, DatasetIndex>();

/** "historical" is the IPL dataset. */
export function loadIndex(kind: "historical" | "demo" | Exclude<Format, "ipl">): DatasetIndex {
  if (!cache.has(kind)) {
    const file =
      kind === "demo"
        ? path.join(__dirname, "..", "data", "demo", "demo_dataset.json")
        : path.join(__dirname, "..", "data", "processed", `${kind === "historical" ? "ipl" : kind}_dataset.json`);
    cache.set(kind, indexDataset(JSON.parse(fs.readFileSync(file, "utf-8")) as Dataset));
  }
  return cache.get(kind)!;
}

export function findSeasonPlayer(idx: DatasetIndex, name: string, franchiseId: string, season: number): SeasonPlayer {
  const pool = idx.playerPool(franchiseId, season);
  const sp = pool?.find((p) => p.player.name === name || p.player.fullName === name);
  if (!sp) throw new Error(`${name} not found in ${franchiseId} ${season}`);
  return sp;
}

export const NOW = "2026-01-01T00:00:00.000Z";
