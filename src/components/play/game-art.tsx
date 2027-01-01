import { cn } from "cn";
import { GAME_IDS, type GameId } from "@/domain/match/match";

/** The colour a game is shown in, here and on its own page. */
export const gameSide = (game: GameId) => GAME_IDS.indexOf(game);

const X = ({ x, y }: { x: number; y: number }) => <path d={`M${x - 5} ${y - 5}l10 10m0-10l-10 10`} className="stroke-ink" strokeWidth="4.5" strokeLinecap="round" />;
const O = ({ x, y }: { x: number; y: number }) => <circle cx={x} cy={y} r="5.5" className="stroke-mark" strokeWidth="4.5" />;

const PICTURES: Record<GameId, React.ReactNode> = {
  // The order of picks, doubling back at the end of each round.
  draft: (
    <>
      <path d="M10 12H46a10 10 0 0 1 0 20H18a10 10 0 0 0 0 20H54" className="stroke-mark" strokeWidth="4.5" strokeLinecap="round" />
      {[[10, 12], [32, 12], [56, 22], [32, 32]].map(([x, y]) => <circle key={`${x} ${y}`} cx={x} cy={y} r="6.5" className="fill-ink" />)}
      {[[8, 42], [32, 52], [54, 52]].map(([x, y]) => <circle key={`${x} ${y}`} cx={x} cy={y} r="5.5" className="fill-white stroke-ink" strokeWidth="2.5" />)}
    </>
  ),
  // A gavel.
  auction: (
    <>
      <g transform="rotate(-42 26 22)">
        <rect x="23" y="26" width="6.5" height="38" rx="3.25" className="fill-ink" />
        <rect x="13" y="12" width="26" height="19" className="fill-ink" />
        <rect x="8" y="9" width="7" height="25" rx="3" className="fill-mark" />
        <rect x="37" y="9" width="7" height="25" rx="3" className="fill-mark" />
      </g>
      <rect x="4" y="53" width="30" height="7" rx="3.5" className="fill-mark" />
    </>
  ),
  // Somebody, but who?
  whoami: (
    <>
      <path d="M7 60c0-14 10-21 25-21s25 7 25 21z" className="fill-mark" />
      <circle cx="32" cy="23" r="18" className="fill-ink" />
      <path d="M26.5 18.5a5.7 5.7 0 1 1 8.4 5c-2 1.1-2.9 2.1-2.9 4" className="stroke-white" strokeWidth="3.6" strokeLinecap="round" />
      <circle cx="32" cy="33.3" r="2.3" className="fill-white" />
    </>
  ),
  // Two cards, with one number called.
  trumps: (
    <>
      <rect x="9" y="10" width="30" height="42" rx="5" transform="rotate(-13 24 31)" className="fill-white stroke-mark" strokeWidth="2.5" />
      <g transform="rotate(9 40 34)">
        <rect x="24" y="12" width="32" height="45" rx="5" className="fill-ink" />
        <rect x="29" y="18" width="13" height="4" rx="2" className="fill-white" />
        <rect x="28" y="28" width="24" height="9" rx="3" className="fill-bright" />
        <path d="M31 43.5H49M31 50H49" className="stroke-white/50" strokeWidth="3" strokeLinecap="round" />
      </g>
    </>
  ),
  noughts: (
    <>
      <path d="M22 5V59M42 5V59M5 22H59M5 42H59" className="stroke-white" strokeWidth="4" strokeLinecap="round" />
      <X x={12} y={12} /><X x={32} y={32} /><X x={52} y={52} />
      <O x={52} y={12} /><O x={12} y={32} /><O x={32} y={52} />
    </>
  ),
  // A hand of cards, fanned out.
  clash: (
    <>
      <rect x="18" y="10" width="28" height="42" rx="5" transform="rotate(-22 32 62)" className="fill-mark" />
      <rect x="18" y="10" width="28" height="42" rx="5" transform="rotate(22 32 62)" className="fill-mark" />
      <rect x="18" y="9" width="28" height="42" rx="5" transform="rotate(-11 32 62)" className="fill-bright" />
      <rect x="18" y="9" width="28" height="42" rx="5" transform="rotate(11 32 62)" className="fill-bright" />
      <rect x="17" y="10" width="30" height="46" rx="5" className="fill-ink" />
      <rect x="22" y="16" width="13" height="4" rx="2" className="fill-white" />
      <path d="M23 29H41M23 37H41M23 45H34" className="stroke-white/50" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  // The back of a shirt.
  jersey: (
    <>
      <path d="M22 7 5 16l6 15 8-3v30h26V28l8 3 6-15-17-9c-2 4-5.500 6-10 6s-8-2-10-6z" className="fill-ink" strokeLinejoin="round" />
      <path d="M8.200 24.500l8.800-3.800M55.800 24.500l-8.800-3.800" className="stroke-mark" strokeWidth="4" />
      <path d="M26 24H38L30.500 46" className="stroke-white" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  // A wrestling ring, from above one side.
  ring: (
    <>
      <path d="M14 34H50L60 50H4z" className="fill-bright" />
      <path d="M4 50H60V58H4z" className="fill-ink" />
      <path d="M14 14H50M14 21H50M14 28H50" className="stroke-mark" strokeWidth="2.5" />
      <path d="M14 11V35M50 11V35" className="stroke-ink" strokeWidth="4" strokeLinecap="round" />
      <path d="M14 14 5 24M14 21 5 32M14 28 5 40M50 14l9 10M50 21l9 11M50 28l9 12" className="stroke-mark" strokeWidth="2.5" />
      <path d="M5 21V50M59 21V50" className="stroke-ink" strokeWidth="5" strokeLinecap="round" />
    </>
  ),
};

/** What a game looks like, drawn in the colours around it. Its name always stands beside it. */
export const GameArt = ({ game, className }: { game: GameId; className?: string }) => (
  <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={cn("shrink-0", className)}>{PICTURES[game]}</svg>
);

/** The picture on its colour, for the start of a row. */
export const GameBadge = ({ game }: { game: GameId }) => (
  <span data-side={gameSide(game)} className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-tint"><GameArt game={game} className="size-9" /></span>
);
