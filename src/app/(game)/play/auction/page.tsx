import type { Metadata } from "next";
import { PlayGame } from "@/components/play/play-game";
import { rollOptions } from "@/server/dataset";

export const metadata: Metadata = { title: "Auction Room" };

/** Waits behind the sign-in check in the layout, so Next.js cannot check that it opens instantly. */
export const instant = false;

export default function Page() {
  return <PlayGame game="auction" options={rollOptions()} />;
}
