import type { Shirt as WornShirt } from "@/domain/whoami/whoami";
import { cn } from "@/lib/utils";

/** The back of a shirt, the same for every country. The first clue says what is on it. */
export const Shirt = ({ shirt, className }: { shirt: WornShirt; className?: string }) => (
  <svg viewBox="0 0 120 112" aria-hidden="true" className={cn("animate-roll-in", className)}>
    <path d="M42 4 6 22l12 30 14-6v62h56V46l14 6 12-30L78 4c-4 7-10 10-18 10S46 11 42 4z" className="fill-white" />
    {/* Long names are squeezed to fit between the sleeves. */}
    <text x="60" y="36" textAnchor="middle" fontSize="11" fontWeight="600" textLength={shirt.team.length > 9 ? 52 : undefined} lengthAdjust="spacingAndGlyphs" className="fill-ink">{shirt.team}</text>
    <text x="60" y="84" textAnchor="middle" fontSize={shirt.number > 99 ? 32 : 46} fontWeight="700" className="fill-ink">{shirt.number}</text>
  </svg>
);
