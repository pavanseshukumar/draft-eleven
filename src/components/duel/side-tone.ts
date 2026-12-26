import type { SideIndex } from "@/domain/duel/duel";

export interface SideTone {
  text: string;
  dot: string;
  ring: string;
  soft: string;
  solid: string;
  /** The accent as a CSS value, to recolour primary buttons through `--primary`. */
  color: string;
}

/** Each side keeps one accent everywhere in the match, in first-round pick order. */
const TONES: readonly SideTone[] = [
  { text: "text-gold", dot: "bg-gold", ring: "border-gold/60", soft: "bg-gold/[0.08]", solid: "bg-gold text-primary-foreground", color: "var(--gold)" },
  { text: "text-cool", dot: "bg-cool", ring: "border-cool/60", soft: "bg-cool/[0.08]", solid: "bg-cool text-navy", color: "var(--cool)" },
  { text: "text-team-3", dot: "bg-team-3", ring: "border-team-3/60", soft: "bg-team-3/[0.08]", solid: "bg-team-3 text-navy", color: "var(--team-3)" },
  { text: "text-team-4", dot: "bg-team-4", ring: "border-team-4/60", soft: "bg-team-4/[0.08]", solid: "bg-team-4 text-navy", color: "var(--team-4)" },
  { text: "text-team-5", dot: "bg-team-5", ring: "border-team-5/60", soft: "bg-team-5/[0.08]", solid: "bg-team-5 text-navy", color: "var(--team-5)" },
  { text: "text-team-6", dot: "bg-team-6", ring: "border-team-6/60", soft: "bg-team-6/[0.08]", solid: "bg-team-6 text-navy", color: "var(--team-6)" },
];

export const sideTone = (side: SideIndex): SideTone => TONES[side % TONES.length];
