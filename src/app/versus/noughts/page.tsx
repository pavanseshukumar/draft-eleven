import type { Metadata } from "next";
import { NoughtsRoom } from "@/components/noughts/noughts-room";
import { availableFormats } from "@/server/dataset";

export const metadata: Metadata = { title: "Noughts & Crosses" };

export default function NoughtsPage() {
  return <NoughtsRoom formats={availableFormats()} />;
}
