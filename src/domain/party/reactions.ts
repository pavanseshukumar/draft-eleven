/** What people in a room can send each other with one tap. Six, so that they fit one row on any phone. */
export const REACTIONS = [
  { emoji: "👏", label: "Well played" },
  { emoji: "😂", label: "Laughing" },
  { emoji: "🔥", label: "On fire" },
  { emoji: "😱", label: "Shocked" },
  { emoji: "😭", label: "Crying" },
  { emoji: "💸", label: "Too expensive" },
] as const;

export type Emoji = (typeof REACTIONS)[number]["emoji"];
export const isEmoji = (x: unknown): x is Emoji => REACTIONS.some((r) => r.emoji === x);

/** The last one each person sent, by seat. A new one replaces it, so they never pile up. */
export interface Reaction {
  emoji: Emoji;
  /** Server time in milliseconds. */
  at: number;
}
