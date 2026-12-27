import type { Metadata } from "next";
import { DraftRoom } from "@/components/draft/draft-room";
import { rollOptions } from "@/server/dataset";

export const metadata: Metadata = { title: "Draft Room" };

export default function DraftPage() {
  return <DraftRoom options={rollOptions()} />;
}
