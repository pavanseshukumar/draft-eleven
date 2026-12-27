import type { Metadata } from "next";
import { DraftSetup } from "@/components/draft/draft-setup";
import { availableFormats } from "@/server/dataset";

export const metadata: Metadata = { title: "New draft" };

export default function NewDraftPage() {
  return <DraftSetup formats={availableFormats()} />;
}
