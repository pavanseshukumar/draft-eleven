import { NOUGHTS, PARTY, RULES } from "@/domain/config/game-config";
import type { GameId } from "@/domain/match/match";
import { pluralize } from "@/lib/format";

const RULES_OF: Record<GameId, string[]> = {
  draft: [
    "On your turn, roll. In the IPL you get a team and a season; in ODIs, Tests and T20s you get a country.",
    "Pick one player from it for an open place in your XI. They have to have done that job in real matches.",
    "The order snakes: whoever picks last in one round picks first in the next.",
    "Once someone is picked, nobody else can have them.",
    `You get ${RULES.maxRerolls} rerolls and ${RULES.maxRolls} rolls. You can skip only when nobody fits.`,
    "An IPL XI can have 4 overseas players. The other formats allow 3 players from one country.",
    "When every XI is full, the best team rating wins.",
  ],
  trumps: [
    "Each round, everyone is dealt a player with their career numbers.",
    "Whoever is calling names a number from their own card. Then all the cards are turned over.",
    "The best number takes the point: the highest, or the lowest for bowling average and economy.",
    "You take turns to call, and can call each number only once. Save your good ones.",
    "If the best number is shared, nobody gets the point.",
    "Level at the end? Each leader gets one more call in a Super Over.",
    "A dash means there is no fair number for that player. It can't be called and never wins.",
  ],
  noughts: [
    "Pick a square, then name a player who fits both its row and its column.",
    "Right, and the square is yours. Wrong, and the turn passes.",
    "Feats count a whole career in the format, for any team.",
    `You each have ${pluralize(NOUGHTS.steals, "steal")}: name someone else for a square the other player holds.`,
    "A player can be used once in a match. Most who retired before about 2003 aren't in the game.",
    `Three in a row wins. If the grid fills up, or ${NOUGHTS.maxBlankTurns} turns in a row go unanswered, whoever holds more squares wins.`,
  ],
};

const TIMEOUT: Record<GameId, string> = {
  draft: "the best player who fits is picked for you",
  trumps: "your card's strongest number is called for you",
  noughts: "you pass",
};

export function Rules({ game, party = true }: { game: GameId; party?: boolean }) {
  return (
    <ul className="max-w-prose space-y-2.5">
      {RULES_OF[game].map((r) => <li key={r}>{r}</li>)}
      {party && <li>In a party, if your time runs out, {TIMEOUT[game]}. After that your turns take {PARTY.awaySeconds} seconds until you&apos;re back.</li>}
    </ul>
  );
}
