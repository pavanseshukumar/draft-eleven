import type { SideIndex } from "@/domain/duel/duel";

/** Each side keeps one accent everywhere in the duel: lime for the first pick, sky blue for the second. */
export const SIDE_TONE: Record<SideIndex, { text: string; dot: string; ring: string; soft: string; solid: string; bar: "gold" | "blue" }> = {
  0: { text: "text-gold", dot: "bg-gold", ring: "border-gold/60", soft: "bg-gold/[0.08]", solid: "bg-gold text-primary-foreground", bar: "gold" },
  1: { text: "text-cool", dot: "bg-cool", ring: "border-cool/60", soft: "bg-cool/[0.08]", solid: "bg-cool text-navy", bar: "blue" },
};
