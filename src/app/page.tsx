import { Dashboard } from "@/components/dashboard/dashboard";
import { availableFormats, getDataset } from "@/server/dataset";

export default function HomePage() {
  const { meta } = getDataset().dataset;
  const matches = availableFormats().reduce((sum, f) => sum + getDataset(f).dataset.meta.counts.matches, 0);
  const line =
    meta.kind === "demo"
      ? "Running on the fictional DEMO dataset."
      : `Historical data from ${matches.toLocaleString()} IPL, ODI, Test and T20 international matches, derived from Cricsheet ball-by-ball records.`;
  return <Dashboard datasetLine={line} />;
}
