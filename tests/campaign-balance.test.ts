import { expect, it } from "vitest";
import { createCampaign, generateOpponents, playNextMatch, campaignRecord } from "@/domain/campaign/campaign";
import { applyRoll, canRoll, createDraft, evaluatePool, pendingRoll, selectPlayer, skipRoll } from "@/domain/draft/draft";
import { rateSeasonPlayer } from "@/domain/rating/rating";
import { loadIndex, NOW } from "./helpers";
const idx = loadIndex("historical");
it("a well-drafted XI can reach the Perfect 14, but rarely (deterministic seeds)", () => {
  const ops = idx.allOpponents(); let perfect=0, n=0, winsTot=0, matches=0;
  for (let seed=1; seed<=60; seed++){
    let d = createDraft("d", seed, NOW);
    while (canRoll(d).ok) { d = applyRoll(d, idx.dataset.franchises, idx.dataset.teamSeasons, NOW);
      const r = pendingRoll(d)!; const e = evaluatePool(d, idx.playerPool(r.franchiseId, r.season)!);
      const pick = e.filter(x=>x.available).sort((a,b)=>rateSeasonPlayer(b.sp).overall-rateSeasonPlayer(a.sp).overall)[0];
      d = pick ? selectPlayer(d, pick.sp, pick.openEligible[0].id, NOW) : skipRoll(d, e, NOW); }
    if (d.status!=="complete") continue;
    let c = createCampaign({id:"c",draft:d,teamName:"XI",opponents:generateOpponents(ops,seed),reference:idx.reference,seed,now:NOW});
    while (c.status==="in-progress") c = playNextMatch(c, NOW);
    n++; if (c.status==="perfect") perfect++; const rec=campaignRecord(c); winsTot+=rec.wins; matches+=rec.played;
  }
  expect(n).toBeGreaterThan(40);
  expect(perfect).toBeGreaterThanOrEqual(1);
  expect(perfect / n).toBeLessThan(0.25);
  expect(winsTot / matches).toBeGreaterThan(0.6);
  expect(winsTot / matches).toBeLessThan(0.95);
});
