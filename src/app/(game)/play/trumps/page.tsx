import type { Metadata } from "next";
import { PlayGame } from "@/components/play/play-game";
import { rollOptions } from "@/server/dataset";

export const metadata: Metadata = { title: "Trump Cards" };

export default function Page() {
  return <PlayGame game="trumps" options={rollOptions()} />;
}
