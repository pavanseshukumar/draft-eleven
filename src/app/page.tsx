import { Dashboard } from "@/components/dashboard/dashboard";
import { getDataset } from "@/server/dataset";

export default function HomePage() {
  const { meta } = getDataset().dataset;
  const line =
    meta.kind === "demo"
      ? "Running on the fictional DEMO dataset."
      : `Historical data: ${meta.counts.players.toLocaleString()} players, ${meta.counts.playerSeasons.toLocaleString()} player-seasons and ${meta.counts.matches.toLocaleString()} matches from IPL ${meta.seasons[0]}–${meta.seasons[meta.seasons.length - 1]}, derived from Cricsheet ball-by-ball records.`;
  return <Dashboard datasetLine={line} />;
}
