import type { SideIndex } from "@/domain/duel/duel";

/** Each side keeps one accent everywhere in the duel: gold for the first pick, blue for the second. */
export const SIDE_TONE: Record<SideIndex, { text: string; dot: string; ring: string; soft: string; bar: "gold" | "blue" }> = {
  0: { text: "text-gold", dot: "bg-gold", ring: "border-gold/60", soft: "bg-gold/[0.08]", bar: "gold" },
  1: { text: "text-[#6fa8c9]", dot: "bg-[#6fa8c9]", ring: "border-[#6fa8c9]/60", soft: "bg-[#6fa8c9]/[0.08]", bar: "blue" },
};
