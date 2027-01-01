import { AUCTION, CLASH, NOUGHTS, PARTY, RULES, WHOAMI } from "@/domain/config/game-config";
import { GAMES, type GameId } from "@/domain/match/match";
import { pluralize } from "@/lib/format";

export const RULES_OF: Record<GameId, string[]> = {
  draft: [
    "On your turn, roll. In the IPL you get a team and a season; in ODIs, Tests and T20s you get a country.",
    "Pick one player from it for an open place in your XI. They have to have done that job in real matches.",
    "The order turns around each round: whoever picks last in one round picks first in the next.",
    "Once someone is picked, nobody else can have them.",
    `You get ${RULES.maxRerolls} rerolls and ${RULES.maxRolls} rolls. You can skip only when nobody fits.`,
    "An IPL XI can have 4 overseas players. The other formats allow 3 players from one country.",
    "When every XI is full, the best team rating wins.",
  ],
  auction: [
    `You each have ${AUCTION.purse} crore to buy a squad of ${AUCTION.squadSize}. Players come up one at a time, and everyone bids at once.`,
    `The highest bid when the time runs out wins. Every bid leaves at least ${AUCTION.answerSeconds} seconds to answer it.`,
    "Amounts are in crores. Bids start at 0.25 (25 lakh) and go up by at least that much.",
    "Not interested? Pass. When everyone else has passed, the hammer falls at once.",
    "New players go into your XI or onto your bench by themselves. Drag them to change that, or tap one and then a place. After that, nobody moves unless you move them. Each can only do jobs they did in real matches.",
    "You always keep enough to fill your squad, so there's a limit to what you can bid.",
    "An IPL XI can have 4 overseas players, and in other formats 3 from one country. Your bench can have any number.",
    "If nobody bids for a player, they go unsold and don't come up again.",
    `When the buying ends, you have ${AUCTION.chooseSeconds} seconds to pick your final XI from your squad.`,
    "Ratings stay hidden until then. The best team rating wins, and an XI with gaps can't win.",
  ],
  whoami: [
    `Clues about a mystery player appear one by one, up to ${WHOAMI.clues}.`,
    "Know who it is? Buzz. The clues stop, and nobody else can buzz.",
    `You have ${WHOAMI.answerSeconds} seconds to name them.`,
    `Right, and you score: ${WHOAMI.clues} points on the first clue, one fewer on each after that.`,
    "Wrong or too slow, and you're out until the next player. The clues carry on for the others.",
    `Mystery players are the ${WHOAMI.poolSize} with the most matches in the format.`,
    "Most points at the end wins.",
  ],
  trumps: [
    "Each round, everyone is dealt a player with their career numbers.",
    "Whoever is calling names a number from their own card. Then all the cards are turned over.",
    "The best number takes the point: the highest, or the lowest for bowling average and economy.",
    "You take turns to call. Once you've called a number, you can't call it again until you've used all the others on your card. Save your good ones.",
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
  clash: [
    `Everyone is dealt the same number of players as cards: ${CLASH.handOptions.join(", ").replace(/, (\d+)$/, " or $1")}, or any number from ${CLASH.minHand} to ${CLASH.maxHand}.`,
    "Whoever leads plays any card from their hand and names one of its numbers. Both stay secret.",
    "Then the others take turns to play a card of their own face down, without knowing the number.",
    "When every card is down, the cards and the number are shown, and the best number wins the round: the highest, or the lowest for bowling average and economy.",
    "The lead moves on one player each round. A number can be named as often as you like, but each card is played only once.",
    "If the best number is shared, nobody wins the round. A dash never wins.",
    "Most rounds won wins the match. It ends early when nobody can catch the leader.",
    "Level at the end? The leaders get new cards and lead once each in a Super Over.",
  ],
};

const TIMEOUT: Partial<Record<GameId, string>> = {
  draft: "the best player who fits is picked for you",
  trumps: "your card's strongest number is called for you",
  noughts: "you pass",
  clash: "the card you picked is played, or a strong one if you hadn't picked",
};

/** What is different when everyone has a phone, for games that can also share one. */
export const partyRules = (game: GameId): string[] => [
  ...(game === "draft" ? ["In a party, anyone can pause the draft and anyone can resume it. The clock stops, and the players on offer are hidden."] : []),
  ...(GAMES[game].partyOnly ? [] : [`In a party, if your time runs out, ${TIMEOUT[game]}. After that your turns take ${PARTY.awaySeconds} seconds until you're back.`]),
];

/** For the menu of a match. Before one, the rules have a page of their own. */
export const Rules = ({ game }: { game: GameId }) => (
  <ul className="max-w-prose space-y-2.5">{[...RULES_OF[game], ...partyRules(game)].map((r) => <li key={r}>{r}</li>)}</ul>
);
