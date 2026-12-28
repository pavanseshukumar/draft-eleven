import { describe, expect, it } from "vitest";
import { createAuction, openLot, placeBid, hammer } from "@/domain/auction/auction";
import { createDuel } from "@/domain/duel/duel";
import { soundBetween } from "@/domain/match/sounds";
import type { Match } from "@/domain/match/match";
import { addClue, buzz, createWho, guess, openRound, reveal } from "@/domain/whoami/whoami";
import { getDataset } from "@/server/dataset";

const at = "2026-01-01T00:00:00.000Z";
const answer = { playerId: "x", name: "X", line: "India" };

/** What is heard as a match goes through these states. */
const heard = (states: (Match | null)[]) => states.slice(1).map((now, i) => soundBetween(states[i], now));

describe("the sound of a move", () => {
  it("follows a round of Who Am I?", () => {
    const start = createWho("m", ["A", "B"], at, { format: "ipl", rounds: 5, clueSeconds: 8 });
    const one = openRound(start, "sealed", "I bat.", at);
    const two = addClue(one, "I bowl.", at);
    const buzzed = buzz(two, 0, at);
    const missed = guess(buzzed, "Y", null, at);
    const again = buzz(missed, 1, at);
    const right = guess(again, "X", answer, at);
    const m = (session: typeof start): Match => ({ game: "whoami", session });
    expect(heard([null, m(start), m(one), m(two), m(buzzed), m(missed), m(again), m(right), m(openRound(right, "s", "c", at))])).toEqual(["start", "clue", "clue", "buzz", "wrong", "buzz", "right", "clue"]);
    expect(soundBetween(m(missed), m(reveal(missed, answer, at)))).toBe("wrong");
    // A buzz the server refused is taken back in silence, and one that replaces it is not heard twice.
    expect(soundBetween(m(buzzed), m(two))).toBeNull();
    expect(soundBetween(m(buzzed), m(buzz(two, 1, at)))).toBeNull();
  });

  it("follows an auction, and only what is new", () => {
    const { dataset, playerPool } = getDataset("ipl");
    const { franchiseId, season } = dataset.teamSeasons[0];
    const [player, next] = playerPool(franchiseId, season)!;
    const start = createAuction("m", ["A", "B"], at, { format: "ipl", hideRatings: false });
    const lot = openLot(start, player, 10, at);
    const bid = placeBid(lot, 0, 2, at);
    const sold = openLot(hammer(bid, at), next, 10, at);
    const m = (session: typeof start): Match => ({ game: "auction", session });
    expect(heard([m(start), m(lot), m(bid), m(bid), m(sold)])).toEqual([null, "bid", null, "hammer"]);
    expect(soundBetween(m(bid), m({ ...bid, status: "finished" }))).toBe("finish");
  });

  it("says nothing when going back to the lobby or opening an old result", () => {
    const draft: Match = { game: "draft", session: createDuel("d", 0, ["A", "B"], at, { format: "ipl", hideRatings: false }) };
    const over: Match = { game: "draft", session: { ...draft.session, status: "finished" } };
    expect(heard([draft, null])).toEqual([null]);
    expect(heard([null, over])).toEqual([null]);
    expect(soundBetween(draft, draft)).toBeNull();
  });
});
