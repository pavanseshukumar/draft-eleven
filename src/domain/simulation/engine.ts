import { createRng, weightedIndex, type Rng } from "../rng";
import type { SeasonContext } from "../types";
import type {
  BatterCard,
  BowlerCard,
  DismissalKind,
  InningsResult,
  MatchResult,
  MatchSetup,
  Pitch,
  SimPlayer,
  SimTeam,
  SuperOverResult,
} from "./types";

/**
 * Ball-by-ball T20 simulation.
 *
 * Each delivery's outcome probabilities come from the batter's and bowler's
 * era-adjusted indices (see rating.ts) combined multiplicatively against a
 * neutral reference league, then adjusted for match phase, pitch, venue and
 * chase pressure. Every random draw uses a seeded generator, so the same setup
 * always produces the same scorecard.
 *
 * The engine is a pure function of `MatchSetup` — replace this module to
 * introduce a different model.
 */
export const ENGINE_VERSION = "ball-by-ball/1.0";

export const ENGINE_PARAMS = {
  overs: 20,
  /**
   * Global calibration so that simulated totals match the reference league
   * (≈8.4 runs per over, ≈6.5 first-innings wickets). Measured by
   * tests/simulation.test.ts over 400 historical-XI matchups.
   */
  calibration: { runs: 1.07, wkts: 1.06 },
  maxOversPerBowler: 4,
  phase: {
    pp: { runs: 0.98, wkts: 0.8 },
    mid: { runs: 0.9, wkts: 0.95 },
    death: { runs: 1.22, wkts: 1.45 },
  },
  pitch: {
    balanced: { runs: 1, wkts: 1, spinWkts: 1, paceWkts: 1 },
    flat: { runs: 1.08, wkts: 0.92, spinWkts: 1, paceWkts: 1 },
    slow: { runs: 0.93, wkts: 1.02, spinWkts: 1.18, paceWkts: 0.95 },
    green: { runs: 0.95, wkts: 1.02, spinWkts: 0.92, paceWkts: 1.15 },
  } satisfies Record<Pitch, { runs: number; wkts: number; spinWkts: number; paceWkts: number }>,
  homeAdvantage: 0.03,
  wideRate: 0.032,
  noBallRate: 0.004,
  byeRate: 0.022,
  runOutRate: 0.0035,
  /** Fraction of non-boundary runs from 1s, 2s and 3s. */
  runSplit: { one: 0.8, two: 0.18, three: 0.02 },
} as const;

const PHASE_OF = (over: number) => (over < 6 ? "pp" : over < 15 ? "mid" : "death") as "pp" | "mid" | "death";
const oversText = (balls: number) => `${Math.floor(balls / 6)}.${balls % 6}`;

interface BallProbabilities {
  wicket: number;
  one: number;
  two: number;
  three: number;
  four: number;
  six: number;
  dot: number;
}

export function ballProbabilities(
  batter: SimPlayer,
  bowler: SimPlayer,
  ref: SeasonContext,
  mods: { runs: number; wkts: number },
): BallProbabilities {
  const baseRpb = ref.batStrikeRate / 100;
  const baseWpb = 1 / ref.bowlStrikeRate;
  // Expected runs off the bat per legal ball.
  const runs = baseRpb * batter.bat.srIdx * bowler.bowl.runIdx * mods.runs;
  // Batter's vulnerability: dismissals per ball relative to league = srIdx / avgIdx.
  const vulnerability = batter.bat.srIdx / Math.max(0.2, batter.bat.avgIdx);
  const wicket = Math.min(0.2, Math.max(0.008, baseWpb * vulnerability * bowler.bowl.wktIdx * mods.wkts));

  const meanIfNotOut = runs / (1 - wicket);
  // Boundaries respond more strongly than singles to bowler quality and conditions.
  const scale = Math.pow(runs / (baseRpb * batter.bat.srIdx), 1.3);
  let four = ref.fourPerBall * batter.bat.fourIdx * scale;
  let six = ref.sixPerBall * batter.bat.sixIdx * scale;
  let rest = meanIfNotOut - 4 * four - 6 * six;
  const minRest = 0.22 * meanIfNotOut;
  if (rest < minRest) {
    const k = (meanIfNotOut - minRest) / (4 * four + 6 * six);
    four *= k;
    six *= k;
    rest = minRest;
  }
  const S = ENGINE_PARAMS.runSplit;
  let one = rest * S.one;
  let two = (rest * S.two) / 2;
  let three = (rest * S.three) / 3;
  // Scale (1 - wicket) to probabilities of a scoring shot.
  const nw = 1 - wicket;
  four *= nw;
  six *= nw;
  one *= nw;
  two *= nw;
  three *= nw;
  let dot = 1 - wicket - one - two - three - four - six;
  if (dot < 0.12) {
    const k = (1 - wicket - 0.12) / (one + two + three + four + six);
    one *= k;
    two *= k;
    three *= k;
    four *= k;
    six *= k;
    dot = 0.12;
  }
  return { wicket, one, two, three, four, six, dot };
}

/** Plan which bowler bowls each over: quotas, no consecutive overs, phase suitability. */
export function planBowling(team: SimTeam, rng: Rng): SimPlayer[] {
  const P = ENGINE_PARAMS;
  const candidates = team.players
    .filter((p) => p.bowling !== null)
    .sort((a, b) => (b.bowling ?? 0) - (a.bowling ?? 0));
  // Ensure enough quota for 20 overs even with weak sides.
  const pool = [...candidates];
  for (const p of [...team.players].sort((a, b) => a.batting - b.batting)) {
    if (pool.length * P.maxOversPerBowler >= P.overs + 4) break;
    if (!pool.includes(p)) pool.push(p);
  }
  const front = pool.slice(0, 5);
  const suitability = (p: SimPlayer, over: number) => {
    const phase = PHASE_OF(over);
    const base = p.bowling ?? 15;
    const typeBonus =
      p.bowlingType === "spin" ? (phase === "mid" ? 8 : phase === "pp" ? -4 : -6) : p.bowlingType === "pace" ? (phase === "mid" ? -2 : 4) : 0;
    const usage = 30 * (p.bowl.phaseShare[phase] - 0.33);
    const partTimePenalty = front.includes(p) ? 0 : -25;
    return base + typeBonus + usage + partTimePenalty + rng.next() * 6;
  };

  const quota = new Map<string, number>(pool.map((p) => [p.id, P.maxOversPerBowler]));
  const plan: SimPlayer[] = [];
  const feasible = (remaining: number, last: string | null) => {
    const qs = pool.map((p) => quota.get(p.id)!);
    const total = qs.reduce((s, q) => s + q, 0);
    if (total < remaining) return false;
    // Non-consecutive scheduling: any one bowler can fill at most every other over.
    for (const p of pool) {
      const q = Math.min(quota.get(p.id)!, remaining);
      const cap = p.id === last ? Math.floor(remaining / 2) : Math.ceil(remaining / 2);
      if (q > cap && quota.get(p.id)! > cap && total - quota.get(p.id)! < remaining - cap) return false;
    }
    return true;
  };
  for (let over = 0; over < P.overs; over++) {
    const last = plan[over - 1]?.id ?? null;
    const options = pool
      .filter((p) => p.id !== last && quota.get(p.id)! > 0)
      .sort((a, b) => suitability(b, over) - suitability(a, over));
    let chosen = options[0];
    for (const o of options) {
      quota.set(o.id, quota.get(o.id)! - 1);
      const ok = feasible(P.overs - over - 1, o.id);
      quota.set(o.id, quota.get(o.id)! + 1);
      if (ok) {
        chosen = o;
        break;
      }
    }
    quota.set(chosen.id, quota.get(chosen.id)! - 1);
    plan.push(chosen);
  }
  return plan;
}

function pickFielder(team: SimTeam, bowler: SimPlayer, kind: DismissalKind, rng: Rng): SimPlayer | null {
  const keeper = team.players.find((p) => p.wicketkeeper) ?? null;
  if (kind === "stumped") return keeper;
  if (kind === "caught") {
    if (keeper && rng.chance(bowler.bowlingType === "spin" ? 0.12 : 0.24)) return keeper;
    const others = team.players.filter((p) => p.id !== bowler.id && p !== keeper);
    return others[weightedIndex(rng, others.map((p) => 0.2 + p.catchRate))];
  }
  if (kind === "run out") return team.players[rng.int(team.players.length)];
  return null;
}

function dismissalText(kind: DismissalKind, bowler: SimPlayer | null, fielder: SimPlayer | null): string {
  const b = bowler?.shortName ?? "";
  const f = fielder?.shortName ?? "";
  switch (kind) {
    case "caught":
      return fielder?.id === bowler?.id ? `c & b ${b}` : `c ${f} b ${b}`;
    case "caught and bowled":
      return `c & b ${b}`;
    case "bowled":
      return `b ${b}`;
    case "lbw":
      return `lbw b ${b}`;
    case "stumped":
      return `st ${f} b ${b}`;
    case "run out":
      return `run out (${f})`;
  }
}

interface InningsInput {
  rng: Rng;
  batting: SimTeam;
  bowling: SimTeam;
  battingSide: "A" | "B";
  setup: MatchSetup;
  target: number | null;
  battingHome: boolean;
}

function simulateInnings({ rng, batting, bowling, battingSide, setup, target, battingHome }: InningsInput): InningsResult {
  const P = ENGINE_PARAMS;
  const pitch = P.pitch[setup.pitch];
  const ref = setup.reference;
  const plan = planBowling(bowling, rng);

  const batCards: BatterCard[] = batting.players.map((p) => ({
    playerId: p.id, name: p.name, runs: 0, balls: 0, fours: 0, sixes: 0, dismissal: null, batted: false,
  }));
  const bowlCards = new Map<string, BowlerCard>();
  const bowlCard = (p: SimPlayer) => {
    let c = bowlCards.get(p.id);
    if (!c) {
      c = { playerId: p.id, name: p.name, balls: 0, runs: 0, wickets: 0, maidens: 0, dots: 0, wides: 0, noballs: 0 };
      bowlCards.set(p.id, c);
    }
    return c;
  };

  let striker = 0;
  let nonStriker = 1;
  let nextIn = 2;
  batCards[0].batted = batCards[1].batted = true;
  let runs = 0;
  let wickets = 0;
  let balls = 0;
  const extras = { wides: 0, noballs: 0, byes: 0, legbyes: 0 };
  const fow: InningsResult["fallOfWickets"] = [];
  const overRuns: number[] = [];
  const overWickets: number[] = [];
  const home = battingHome ? 1 + P.homeAdvantage : 1 - P.homeAdvantage;

  const done = () => wickets >= 10 || (target !== null && runs >= target);

  for (let over = 0; over < P.overs && !done(); over++) {
    const bowler = plan[over];
    const card = bowlCard(bowler);
    const phase = PHASE_OF(over);
    let overRunsConceded = 0;
    let overTotal = 0;
    let overW = 0;
    let legal = 0;
    while (legal < 6 && !done()) {
      // Extras that do not count as a legal delivery.
      if (rng.chance(P.wideRate)) {
        runs += 1; extras.wides += 1; card.wides += 1; card.runs += 1; overRunsConceded += 1; overTotal += 1;
        continue;
      }
      if (rng.chance(P.noBallRate)) {
        runs += 1; extras.noballs += 1; card.noballs += 1; card.runs += 1; overRunsConceded += 1; overTotal += 1;
        continue;
      }
      legal++;
      balls++;
      card.balls++;
      const bat = batting.players[striker];
      const bc = batCards[striker];
      bc.balls++;

      // Situation modifiers.
      let runMod = P.calibration.runs * P.phase[phase].runs * pitch.runs * home;
      let wktMod =
        P.calibration.wkts * P.phase[phase].wkts * pitch.wkts * (2 - home) *
        (bowler.bowlingType === "spin" ? pitch.spinWkts : bowler.bowlingType === "pace" ? pitch.paceWkts : 1);
      if (target !== null) {
        const ballsLeft = P.overs * 6 - balls + 1;
        const required = ((target - runs) * 6) / Math.max(1, ballsLeft);
        const par = ref.runsPerOver * P.phase[phase].runs;
        if (required > par * 1.35) { runMod *= 1.1; wktMod *= 1.3; }
        else if (required < par * 0.75) { runMod *= 0.95; wktMod *= 0.8; }
      }
      if (wickets >= 7 && phase !== "death") { runMod *= 0.92; wktMod *= 0.9; }

      if (rng.chance(P.byeRate)) {
        const leg = rng.chance(0.6);
        runs += 1; overTotal += 1;
        if (leg) extras.legbyes += 1; else extras.byes += 1;
        [striker, nonStriker] = [nonStriker, striker];
        continue;
      }

      if (rng.chance(P.runOutRate)) {
        const outIdx = rng.chance(0.5) ? striker : nonStriker;
        const fielder = pickFielder(bowling, bowler, "run out", rng);
        const scored = rng.chance(0.6) ? 1 : 0;
        runs += scored; overTotal += scored; bc.runs += scored; card.runs += scored; overRunsConceded += scored;
        wickets++; overW++;
        batCards[outIdx].dismissal = { kind: "run out", bowlerId: null, fielderId: fielder?.id ?? null, text: dismissalText("run out", null, fielder) };
        fow.push({ wicket: wickets, runs, over: oversText(balls), playerId: batCards[outIdx].playerId, name: batCards[outIdx].name });
        if (wickets < 10 && nextIn < 11) {
          batCards[nextIn].batted = true;
          if (outIdx === striker) striker = nextIn; else nonStriker = nextIn;
          nextIn++;
        }
        if (scored % 2 === 1) [striker, nonStriker] = [nonStriker, striker];
        continue;
      }

      const p = ballProbabilities(bat, bowler, ref, { runs: runMod, wkts: wktMod });
      const outcome = weightedIndex(rng, [p.wicket, p.dot, p.one, p.two, p.three, p.four, p.six]);
      if (outcome === 0) {
        const kinds: DismissalKind[] = ["caught", "bowled", "lbw", "stumped", "caught and bowled"];
        const w = bowler.bowlingType === "spin" ? [0.55, 0.16, 0.15, 0.1, 0.04] : [0.64, 0.19, 0.13, 0.01, 0.03];
        let kind = kinds[weightedIndex(rng, w)];
        if (kind === "stumped" && !bowling.players.some((x) => x.wicketkeeper)) kind = "caught";
        const fielder = kind === "caught and bowled" ? bowler : pickFielder(bowling, bowler, kind, rng);
        wickets++; overW++;
        card.wickets++; card.dots++;
        bc.dismissal = { kind, bowlerId: bowler.id, fielderId: fielder?.id ?? null, text: dismissalText(kind, bowler, fielder) };
        fow.push({ wicket: wickets, runs, over: oversText(balls), playerId: bc.playerId, name: bc.name });
        if (wickets < 10 && nextIn < 11) {
          batCards[nextIn].batted = true;
          striker = nextIn++;
        }
      } else {
        const r = [0, 0, 1, 2, 3, 4, 6][outcome];
        runs += r; overTotal += r; overRunsConceded += r;
        bc.runs += r; card.runs += r;
        if (r === 0) card.dots++;
        if (r === 4) bc.fours++;
        if (r === 6) bc.sixes++;
        if (r % 2 === 1) [striker, nonStriker] = [nonStriker, striker];
      }
    }
    if (legal === 6 && overRunsConceded === 0) card.maidens++;
    overRuns.push(overTotal);
    overWickets.push(overW);
    [striker, nonStriker] = [nonStriker, striker];
  }

  return {
    battingSide,
    team: batting.name,
    runs,
    wickets,
    balls,
    extras,
    batting: batCards,
    bowling: [...bowlCards.values()],
    fallOfWickets: fow,
    overRuns,
    overWickets,
    target,
  };
}

function superOver(rng: Rng, a: SimTeam, b: SimTeam, setup: MatchSetup): SuperOverResult {
  const ref = setup.reference;
  const play = (bat: SimTeam, bowl: SimTeam) => {
    const batters = [...bat.players].sort((x, y) => y.batting - x.batting).slice(0, 3);
    const bowler = [...bowl.players].filter((p) => p.bowling !== null).sort(
      (x, y) => (y.bowling ?? 0) + 20 * y.bowl.phaseShare.death - ((x.bowling ?? 0) + 20 * x.bowl.phaseShare.death),
    )[0] ?? bowl.players[10];
    let runs = 0, wkts = 0, s = 0, n = 1, boundaries = 0;
    for (let ball = 0; ball < 6 && wkts < 2; ball++) {
      const p = ballProbabilities(batters[s], bowler, ref, { runs: 1.3 * ENGINE_PARAMS.calibration.runs, wkts: 1.5 });
      const o = weightedIndex(rng, [p.wicket, p.dot, p.one, p.two, p.three, p.four, p.six]);
      if (o === 0) { wkts++; s = Math.max(s, n) + 1; if (s > 2) break; continue; }
      const r = [0, 0, 1, 2, 3, 4, 6][o];
      runs += r;
      if (r >= 4) boundaries++;
      if (r % 2 === 1) [s, n] = [n, s];
    }
    return { runs, wkts, boundaries };
  };
  const first = play(a, b);
  const second = play(b, a);
  return {
    aRuns: first.runs,
    aWickets: first.wkts,
    bRuns: second.runs,
    bWickets: second.wkts,
    decidedBy: first.runs !== second.runs ? "runs" : "boundaries",
  };
}

function playerOfMatch(result: Omit<MatchResult, "playerOfMatch">, setup: MatchSetup): MatchResult["playerOfMatch"] {
  const ref = setup.reference;
  const names = new Map([...setup.teamA.players, ...setup.teamB.players].map((p) => [p.id, p.name]));
  const scores = new Map<string, { score: number; side: "A" | "B"; name: string; parts: string[] }>();
  const entry = (id: string, side: "A" | "B") => {
    let e = scores.get(id);
    if (!e) scores.set(id, (e = { score: 0, side, name: names.get(id) ?? id, parts: [] }));
    return e;
  };
  for (const inn of result.innings) {
    const batSide = inn.battingSide;
    const bowlSide = batSide === "A" ? "B" : "A";
    for (const b of inn.batting) {
      if (!b.batted || b.balls === 0) continue;
      const e = entry(b.playerId, batSide);
      e.score += b.runs + 0.6 * (b.runs - (b.balls * ref.batStrikeRate) / 100);
      if (b.runs >= 10) e.parts.push(`${b.runs}${b.dismissal ? "" : "*"} (${b.balls})`);
    }
    for (const bw of inn.bowling) {
      const e = entry(bw.playerId, bowlSide);
      const expected = (bw.balls * ref.economy) / 6;
      e.score += 25 * bw.wickets + 0.8 * (expected - bw.runs);
      if (bw.wickets > 0 || bw.balls >= 12) e.parts.push(`${bw.wickets}/${bw.runs}`);
    }
    for (const b of inn.batting) {
      const d = b.dismissal;
      if (!d?.fielderId || d.kind === "caught and bowled") continue;
      const e = entry(d.fielderId, bowlSide);
      e.score += d.kind === "stumped" ? 10 : 8;
    }
  }
  for (const e of scores.values()) if (e.side === result.winner) e.score *= 1.15;
  const [id, best] = [...scores.entries()].sort((x, y) => y[1].score - x[1].score)[0];
  return { playerId: id, name: best.name, side: best.side, summary: best.parts.join(" & ") || "Key contribution" };
}

export function simulateMatch(setup: MatchSetup): MatchResult {
  const rng = createRng(setup.seed);
  const tossWinner: "A" | "B" = rng.chance(0.5) ? "A" : "B";
  const chasePreference = setup.pitch === "flat" ? 0.7 : setup.pitch === "slow" ? 0.35 : 0.58;
  const decision: "bat" | "bowl" = rng.chance(chasePreference) ? "bowl" : "bat";
  const firstSide: "A" | "B" = (tossWinner === "A") === (decision === "bat") ? "A" : "B";
  const team = (s: "A" | "B") => (s === "A" ? setup.teamA : setup.teamB);
  const isHome = (s: "A" | "B") => (s === "A" ? setup.venue === "home" : setup.venue === "away");
  const secondSide = firstSide === "A" ? "B" : "A";

  const first = simulateInnings({
    rng, batting: team(firstSide), bowling: team(secondSide), battingSide: firstSide, setup, target: null, battingHome: isHome(firstSide),
  });
  const second = simulateInnings({
    rng, batting: team(secondSide), bowling: team(firstSide), battingSide: secondSide, setup, target: first.runs + 1, battingHome: isHome(secondSide),
  });

  let winner: "A" | "B";
  let margin: string;
  let so: SuperOverResult | null = null;
  if (second.runs > first.runs) {
    winner = secondSide;
    const wl = 10 - second.wickets;
    const bl = ENGINE_PARAMS.overs * 6 - second.balls;
    margin = `by ${wl} wicket${wl === 1 ? "" : "s"}${bl > 0 ? ` (${bl} ball${bl === 1 ? "" : "s"} left)` : ""}`;
  } else if (second.runs < first.runs) {
    winner = firstSide;
    const d = first.runs - second.runs;
    margin = `by ${d} run${d === 1 ? "" : "s"}`;
  } else {
    so = superOver(rng, setup.teamA, setup.teamB, setup);
    if (so.aRuns !== so.bRuns) winner = so.aRuns > so.bRuns ? "A" : "B";
    else {
      const boundaries = (inn: InningsResult) => inn.batting.reduce((s, b) => s + b.fours + b.sixes, 0);
      const aB = boundaries(firstSide === "A" ? first : second);
      const bB = boundaries(firstSide === "A" ? second : first);
      winner = aB >= bB ? "A" : "B";
      so.decidedBy = "boundaries";
    }
    margin = so.decidedBy === "runs" ? "in the Super Over" : "on boundary count after a tied Super Over";
  }

  const partial = {
    seed: setup.seed,
    engineVersion: ENGINE_VERSION,
    toss: { winner: tossWinner, decision },
    innings: [first, second] as [InningsResult, InningsResult],
    winner,
    margin,
    superOver: so,
  };
  return { ...partial, playerOfMatch: playerOfMatch(partial, setup) };
}
