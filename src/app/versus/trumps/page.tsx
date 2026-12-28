import type { Metadata } from "next";
import { TrumpRoom } from "@/components/trumps/trump-room";
import { availableFormats } from "@/server/dataset";

export const metadata: Metadata = { title: "Trump Cards" };

export default function TrumpsPage() {
  return <TrumpRoom formats={availableFormats()} />;
}
