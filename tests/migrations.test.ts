import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { loadIndex } from "./helpers";

/**
 * Applies the Supabase migrations to an in-process Postgres (PGlite) and
 * checks that the database itself rejects rule-breaking game data.
 */
const MIGRATIONS = path.join(import.meta.dirname, "..", "supabase", "migrations");
const idx = loadIndex("historical");
let db: PGlite;

const USER = "00000000-0000-0000-0000-000000000001";
const DRAFT = "00000000-0000-0000-0000-0000000000d1";

beforeAll(async () => {
  db = new PGlite();
  // Minimal stand-in for Supabase's auth schema.
  await db.exec(`
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
  `);
  for (const f of fs.readdirSync(MIGRATIONS).sort()) {
    await db.exec(fs.readFileSync(path.join(MIGRATIONS, f), "utf-8"));
  }
  // Reference rows for the team-seasons used below.
  const wanted = [
    ["rcb", 2016], ["mi", 2020], ["srh", 2016], ["csk", 2011], ["kkr", 2019], ["mi", 2024], ["rr", 2008],
  ] as const;
  for (const f of idx.dataset.franchises) {
    await db.query("insert into teams values ($1,$2,$3,$4)", [f.id, f.short, f.primary, f.secondary]);
  }
  for (const s of idx.dataset.meta.seasons) await db.query("insert into seasons values ($1)", [s]);
  for (const ts of idx.dataset.teamSeasons) {
    await db.query("insert into team_seasons values ($1,$2,$3,$4,$5,$6,$7)", [
      ts.franchiseId, ts.season, ts.name, ts.matches, ts.wins, ts.losses, ts.noResult,
    ]);
  }
  const playerIds = new Set<string>();
  for (const [fid, season] of wanted) {
    for (const sp of idx.playerPool(fid, season)!) {
      if (!playerIds.has(sp.player.id)) {
        playerIds.add(sp.player.id);
        const p = sp.player;
        await db.query("insert into players values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)", [
          p.id, p.name, p.fullName, p.country, p.overseas, p.bowlingType, p.bowlingStyle, p.wicketkeeper, p.bowlingTypeSource, p.nationalitySource,
        ]);
      }
      await db.query("insert into player_seasons values ($1,$2,$3,$4)", [sp.player.id, fid, season, sp.season.matches]);
    }
  }
  await db.exec(`insert into auth.users values ('${USER}'); insert into profiles (id) values ('${USER}');`);
  await db.exec(`insert into draft_sessions values ('${DRAFT}', '${USER}', 1, 'in-progress', now(), now());`);
});

const pid = (name: string, fid: string, season: number) =>
  idx.playerPool(fid, season)!.find((p) => p.player.name === name)!.player.id;

let rollIndex = 0;
async function roll(fid: string, season: number) {
  const i = rollIndex++;
  await db.query(
    "insert into draft_rolls (draft_id, roll_index, team_id, season, team_name, rolled_at, resolution) values ($1,$2,$3,$4,'x',now(),'pending')",
    [DRAFT, i, fid, season],
  );
  return i;
}
async function resolve(i: number, positionId: string) {
  await db.query("update draft_rolls set resolution='selected', position_id=$3, resolved_at=now() where draft_id=$1 and roll_index=$2", [DRAFT, i, positionId]);
}
async function select(i: number, positionId: string, playerId: string, fid: string, season: number) {
  await db.query(
    "insert into draft_selections values ($1,$2,$3,$4,$5,$6,now(),'{}')",
    [DRAFT, positionId, playerId, fid, season, i],
  );
}

describe("Supabase migrations (PGlite)", () => {
  it("accepts a valid selection", async () => {
    const i = await roll("rcb", 2016);
    await select(i, "top-order", pid("V Kohli", "rcb", 2016), "rcb", 2016);
    await resolve(i, "top-order");
  });

  it("allows only one pending roll per draft", async () => {
    await roll("mi", 2020);
    await expect(roll("srh", 2016)).rejects.toThrow();
    rollIndex--;
  });

  it("rejects a player who did not play for the rolled team-season", async () => {
    const i = rollIndex - 1; // pending mi 2020 roll
    await expect(select(i, "opener-1", pid("V Kohli", "rcb", 2016), "mi", 2020)).rejects.toThrow();
  });

  it("rejects a selection from a different team-season than its roll", async () => {
    const i = rollIndex - 1;
    await expect(select(i, "opener-1", pid("DA Warner", "srh", 2016), "srh", 2016)).rejects.toThrow(/rolled team and season/);
  });

  it("rejects a second player in a filled position", async () => {
    const i = rollIndex - 1;
    await expect(select(i, "top-order", pid("RG Sharma", "mi", 2020), "mi", 2020)).rejects.toThrow();
  });

  it("rejects the same player twice", async () => {
    await db.query("update draft_rolls set resolution='skipped', skip_reason='t', resolved_at=now() where draft_id=$1 and roll_index=$2", [DRAFT, rollIndex - 1]);
    const i = await roll("rcb", 2016);
    await expect(select(i, "opener-1", pid("V Kohli", "rcb", 2016), "rcb", 2016)).rejects.toThrow();
    await db.query("update draft_rolls set resolution='skipped', skip_reason='t', resolved_at=now() where draft_id=$1 and roll_index=$2", [DRAFT, i]);
  });

  it("rejects a fifth overseas player", async () => {
    const overseas = [
      ["srh", 2016, "opener-1"], ["kkr", 2019, "finisher"], ["mi", 2020, "fast-1"], ["csk", 2011, "middle-order"], ["rr", 2008, "all-rounder"],
    ] as const;
    let added = 0;
    for (const [fid, season, pos] of overseas) {
      const p = idx.playerPool(fid, season)!.find((x) => x.player.overseas === "overseas")!;
      const i = await roll(fid, season);
      if (added < 4) {
        await select(i, pos, p.player.id, fid, season);
        await resolve(i, pos);
        added++;
      } else {
        await expect(select(i, pos, p.player.id, fid, season)).rejects.toThrow(/four overseas/);
      }
    }
  });

  it("allows two rerolls per draft, 25 counted rolls, and no more", async () => {
    const id = "00000000-0000-0000-0000-0000000000d2";
    await db.exec(`insert into draft_sessions values ('${id}', '${USER}', 2, 'in-progress', now(), now());`);
    // The same upsert shape the repository sends: every roll of the draft in one statement.
    const save = (resolutions: string[]) =>
      db.query(
        `insert into draft_rolls (draft_id, roll_index, team_id, season, team_name, rolled_at, resolution, skip_reason)
         select $1, o - 1, 'mi', 2020, 'x', now(), r, case when r = 'skipped' then 't' end
           from unnest($2::text[]) with ordinality as t(r, o) order by o
         on conflict (draft_id, roll_index) do update set resolution = excluded.resolution, skip_reason = excluded.skip_reason`,
        [id, resolutions],
      );
    await save(["pending"]);
    await save(["rerolled", "pending"]);
    await save(["rerolled", "rerolled", "pending"]);
    await expect(save(["rerolled", "rerolled", "rerolled", "pending"])).rejects.toThrow(/two rerolls/);
    const skipped = (n: number) => Array.from({ length: n }, () => "skipped");
    await save(["rerolled", "rerolled", ...skipped(24), "pending"]);

    const noRerolls = "00000000-0000-0000-0000-0000000000d3";
    await db.exec(`insert into draft_sessions values ('${noRerolls}', '${USER}', 3, 'in-progress', now(), now());`);
    const add = (i: number) =>
      db.query("insert into draft_rolls (draft_id, roll_index, team_id, season, team_name, rolled_at, resolution, skip_reason) values ($1,$2,'mi',2020,'x',now(),'skipped','t')", [noRerolls, i]);
    for (let i = 0; i < 25; i++) await add(i);
    await expect(add(25)).rejects.toThrow(/25 rolls/);
  });

  it("limits an international XI to three players from one country, and keeps formats apart", async () => {
    const odi = loadIndex("odi");
    const pool = odi.playerPool("odi-aus", 0)!.slice(0, 4);
    await db.exec("insert into seasons values (0)");
    for (const id of ["odi-aus", "t20-aus"]) {
      await db.query("insert into teams values ($1,'AUS','#000','#fff')", [id]);
      await db.query("insert into team_seasons values ($1,0,'Australia',1,1,0,0)", [id]);
    }
    for (const { player: p, season } of pool) {
      await db.query("insert into players (id, name, overseas_status) values ($1,$2,$3) on conflict do nothing", [p.id, p.name, p.overseas]);
      for (const id of ["odi-aus", "t20-aus"]) await db.query("insert into player_seasons values ($1,$2,0,$3)", [p.id, id, season.matches]);
    }
    const id = "00000000-0000-0000-0000-0000000000d4";
    await db.exec(`insert into draft_sessions (id, profile_id, seed, status, created_at, updated_at, format, name)
      values ('${id}', '${USER}', 4, 'in-progress', now(), now(), 'odi', 'Thunder');`);
    const add = async (i: number, team: string, position: string) => {
      await db.query(
        "insert into draft_rolls (draft_id, roll_index, team_id, season, team_name, rolled_at, resolution, skip_reason) values ($1,$2,$3,0,'Australia',now(),'skipped','t')",
        [id, i, team],
      );
      await db.query("insert into draft_selections values ($1,$2,$3,$4,0,$5,now(),'{}')", [id, position, pool[i].player.id, team, i]);
    };
    await add(0, "odi-aus", "opener-1");
    await add(1, "odi-aus", "opener-2");
    await expect(add(2, "t20-aus", "top-order")).rejects.toThrow(/does not belong to a odi draft/);
    await db.query("delete from draft_rolls where draft_id=$1 and roll_index=2", [id]);
    await add(2, "odi-aus", "top-order");
    await expect(add(3, "odi-aus", "finisher")).rejects.toThrow(/three players from one country/);
  });

  it("forbids replacing or removing a selection", async () => {
    await expect(db.query("delete from draft_selections where draft_id=$1 and position_id='top-order'", [DRAFT])).rejects.toThrow(/cannot be replaced/);
  });
});
