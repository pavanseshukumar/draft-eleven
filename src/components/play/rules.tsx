import { AUCTION, CLASH, NOUGHTS, PARTY, RULES, WHOAMI } from "@/domain/config/game-config";
import { GAMES, list, type GameId } from "@/domain/match/match";
import { pluralize } from "@/lib/format";

const TOSS = "A toss decides who starts, and nobody starts twice in a row.";

export const RULES_OF: Record<GameId, string[]> = {
  draft: [
    TOSS,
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
    TOSS,
    "Each round, everyone is dealt a player with their career numbers.",
    "Whoever is calling names a number from their own card. Then all the cards are turned over.",
    "The best number takes the point: the highest, or the lowest for bowling average and economy.",
    "You take turns to call. Once you've called a number, you can't call it again until you've used all the others on your card. Save your good ones.",
    "If the best number is shared, nobody gets the point.",
    "Level at the end? Each leader gets one more call in a Super Over.",
    "A dash means there is no fair number for that player. It can't be called and never wins.",
  ],
  noughts: [
    TOSS,
    "Pick a square, then name a player who fits both its row and its column.",
    "Right, and the square is yours. Wrong, and the turn passes.",
    "Feats count a whole career in the format, for any team.",
    `You each have ${pluralize(NOUGHTS.steals, "steal")}: name someone else for a square the other player holds.`,
    "A player can be used once in a match. Most who retired before about 2003 aren't in the game.",
    `Three in a row wins. If the grid fills up, or ${NOUGHTS.maxBlankTurns} turns in a row go unanswered, whoever holds more squares wins.`,
  ],
  clash: [
    `Everyone is dealt the same number of players as cards: ${CLASH.handOptions.join(", ").replace(/, (\d+)$/, " or $1")}, or any number from ${CLASH.minHand} to ${CLASH.maxHand}.`,
    "Each round, everyone picks a card at the same time and plays it face down. On one phone, you pass it round.",
    "Whoever leads also names a number on their card. It stays secret, so the others choose without knowing it.",
    "When every card is down, the cards and the number are shown, and the best number wins the round: the highest, or the lowest for bowling average and economy.",
    "A toss decides who leads first. Then the lead moves on one player each round. A number can be named as often as you like, but each card is played only once.",
    "If the best number is shared, nobody wins the round. A dash never wins.",
    "Most rounds won wins the match. It ends early when nobody can catch the leader.",
    "Level at the end? The leaders get new cards and lead once each in a Super Over.",
  ],
  jersey: [
    "You see a country and the number on a shirt. Who wore it?",
    "Know it? Buzz. The clues stop, and nobody else can buzz.",
    `You have ${WHOAMI.answerSeconds} seconds to name the player. Anyone in the game who wore that number for that country is right.`,
    `Right, and you score: ${WHOAMI.clues} points from the shirt alone, one fewer with each clue after that.`,
    "Wrong or too slow, and you're out until the next shirt. The clues carry on for the others.",
    `The shirts belong to the ${WHOAMI.poolSize} players with the most ODIs or T20Is whose number is listed on Wikipedia. It can miss a number, above all one worn only for a while.`,
    "Most points at the end wins.",
  ],
  ring: [
    `Everyone is dealt the same number of wrestlers as cards: ${CLASH.handOptions.join(", ").replace(/, (\d+)$/, " or $1")}, or any number from ${CLASH.minHand} to ${CLASH.maxRingHand}. All eras are mixed.`,
    "Each round, everyone picks a card at the same time and plays it face down. On one phone, you pass it round.",
    "Whoever leads also names a number on their card. It stays secret, so the others choose without knowing it.",
    "When every card is down, the cards and the number are shown, and the best number wins the round: the highest, or the earliest for the year of their debut.",
    "World titles are the WWE and World Heavyweight, Universal, and women's world titles. WCW and ECW world titles don't count.",
    "A toss decides who leads first. Then the lead moves on one player each round. A number can be named as often as you like, but each card is played only once.",
    "If the best number is shared, nobody wins the round. A dash never wins.",
    "Most rounds won wins the match. It ends early when nobody can catch the leader.",
    "Level at the end? The leaders get new cards and lead once each in sudden death.",
    "Heights and weights are the billed ones. This is a fan game, with no connection to WWE.",
  ],
};

const TIMEOUT: Partial<Record<GameId, string>> = {
  draft: "the best player who fits is picked for you",
  trumps: "your card's strongest number is called for you",
  noughts: "you pass",
  clash: "the card you picked is played, or a strong one if you hadn't picked",
  ring: "the card you picked is played, or a strong one if you hadn't picked",
};

/** What is different when everyone has a phone, for games that can also share one. */
export const partyRules = (game: GameId): string[] => [
  ...(game === "draft" ? ["In a party, anyone can pause the draft and anyone can resume it. The clock stops, and the players on offer are hidden."] : []),
  ...(game === "clash" || game === "ring" ? [`In a party, one clock runs for the whole round: ${list(CLASH.roundSeconds.map(String))} seconds. The cards turn over as soon as everyone has played.`] : []),
  ...(GAMES[game].partyOnly ? [] : [`In a party, if your time runs out, ${TIMEOUT[game]}. ${game === "clash" || game === "ring" ? "After that the others don't wait for you until you're back." : `After that your turns take ${PARTY.awaySeconds} seconds until you're back.`}`]),
];

/** For the menu of a match. Before one, the rules have a page of their own. */
export const Rules = ({ game }: { game: GameId }) => (
  <ul className="max-w-prose space-y-2.5">{[...RULES_OF[game], ...partyRules(game)].map((r) => <li key={r}>{r}</li>)}</ul>
);
