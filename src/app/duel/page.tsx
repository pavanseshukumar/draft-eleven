import type { Metadata } from "next";
import { DuelRoom } from "@/components/duel/duel-room";
import { rollOptions } from "@/server/dataset";

export const metadata: Metadata = { title: "1v1 Snake Draft" };

export default function DuelPage() {
  const { franchises, teamSeasons } = rollOptions();
  return <DuelRoom franchises={franchises} teamSeasons={teamSeasons} />;
}
