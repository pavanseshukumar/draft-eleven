"""Build the Draft XI historical IPL dataset from raw sources.

Every player-team-season association and every statistic is derived from
Cricsheet ball-by-ball data. Nothing is estimated or filled in. Fields that the
sources cannot provide are emitted as null and listed in the validation report.

Usage:
    python -I scripts/data/build_dataset.py [--raw-dir data/raw] [--out-dir data/processed]

Outputs:
    <out>/ipl_dataset.json        dataset consumed by the app (committed)
    <out>/validation_report.md    import validation report (committed)
    <out>/seed/*.csv              normalized tables for seeding Supabase (git-ignored)
"""

from __future__ import annotations

import argparse
import collections
import csv
import datetime as dt
import json
import pathlib
import re
import sys
import zipfile
from dataclasses import dataclass, field

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from franchises import FRANCHISES, HOME_COUNTRY, NAME_TO_FRANCHISE, NON_NATIONAL_TEAMS  # noqa: E402
from wikipedia_infobox import article_for, article_name, load_infoboxes  # noqa: E402

BOWLER_WICKET_KINDS = {"bowled", "caught", "lbw", "stumped", "caught and bowled", "hit wicket"}
NOT_A_DISMISSAL = {"retired hurt", "retired not out"}
PHASES = (("pp", range(0, 6)), ("mid", range(6, 15)), ("death", range(15, 20)))
ODI_PHASES = (("pp", range(0, 10)), ("mid", range(10, 40)), ("death", range(40, 50)))

PACE_STYLES = {"fast bowling", "seam bowling", "medium pace", "fast-medium", "medium-fast", "swing bowling"}
SPIN_STYLES = {
    "left-arm orthodox spin", "leg break", "leg spin", "off spin", "off break",
    "spin bowling", "left-arm unorthodox spin", "finger spin", "wrist spin",
}


def phase_of(over: int, phases=PHASES) -> str:
    for name, rng in phases:
        if over in rng:
            return name
    return "death"


# --------------------------------------------------------------------------- accumulators


@dataclass
class Batting:
    innings: int = 0
    runs: int = 0
    balls: int = 0
    not_outs: int = 0
    fours: int = 0
    sixes: int = 0
    fifties: int = 0
    hundreds: int = 0
    ducks: int = 0
    high: int = 0
    high_not_out: bool = False
    positions: list[int] = field(default_factory=lambda: [0] * 11)
    phase_runs: dict[str, int] = field(default_factory=lambda: {"pp": 0, "mid": 0, "death": 0})
    phase_balls: dict[str, int] = field(default_factory=lambda: {"pp": 0, "mid": 0, "death": 0})


@dataclass
class Bowling:
    innings: int = 0
    balls: int = 0
    runs: int = 0
    wickets: int = 0
    maidens: int = 0
    dots: int = 0
    four_wkts: int = 0
    five_wkts: int = 0
    best_w: int = -1
    best_r: int = 0
    phase_runs: dict[str, int] = field(default_factory=lambda: {"pp": 0, "mid": 0, "death": 0})
    phase_balls: dict[str, int] = field(default_factory=lambda: {"pp": 0, "mid": 0, "death": 0})


@dataclass
class Fielding:
    catches: int = 0
    stumpings: int = 0
    run_outs: int = 0


@dataclass
class SeasonLine:
    player_id: str
    season: int
    franchise: str
    team_name: str
    matches: int = 0
    match_ids: list[str] = field(default_factory=list)
    bat: Batting = field(default_factory=Batting)
    bowl: Bowling = field(default_factory=Bowling)
    fld: Fielding = field(default_factory=Fielding)


def fold_batting(acc: Batting, m: dict) -> None:
    if not m["batted"]:
        return
    acc.innings += 1
    acc.runs += m["runs"]
    acc.balls += m["balls"]
    acc.fours += m["fours"]
    acc.sixes += m["sixes"]
    if not m["out"]:
        acc.not_outs += 1
    if m["out"] and m["runs"] == 0:
        acc.ducks += 1
    if m["runs"] >= 100:
        acc.hundreds += 1
    elif m["runs"] >= 50:
        acc.fifties += 1
    if m["runs"] > acc.high or (m["runs"] == acc.high and not m["out"]):
        acc.high, acc.high_not_out = m["runs"], not m["out"]
    if m["position"]:
        acc.positions[min(m["position"], 11) - 1] += 1
    for ph in ("pp", "mid", "death"):
        acc.phase_runs[ph] += m["phase_runs"][ph]
        acc.phase_balls[ph] += m["phase_balls"][ph]


def fold_bowling(acc: Bowling, m: dict) -> None:
    if m["bowl_balls"] == 0 and m["bowl_runs"] == 0:
        return
    acc.innings += 1
    acc.balls += m["bowl_balls"]
    acc.runs += m["bowl_runs"]
    acc.wickets += m["wickets"]
    acc.maidens += m["maidens"]
    acc.dots += m["dots"]
    if m["wickets"] >= 5:
        acc.five_wkts += 1
    elif m["wickets"] >= 4:
        acc.four_wkts += 1
    if m["wickets"] > acc.best_w or (m["wickets"] == acc.best_w and m["bowl_runs"] < acc.best_r):
        acc.best_w, acc.best_r = m["wickets"], m["bowl_runs"]
    for ph in ("pp", "mid", "death"):
        acc.phase_runs[ph] += m["bphase_runs"][ph]
        acc.phase_balls[ph] += m["bphase_balls"][ph]


def r2(x: float | None) -> float | None:
    return None if x is None else round(x, 2)


def batting_json(b: Batting) -> dict:
    dismissals = b.innings - b.not_outs
    return {
        "inns": b.innings,
        "runs": b.runs,
        "balls": b.balls,
        "no": b.not_outs,
        "avg": r2(b.runs / dismissals) if dismissals else None,
        "sr": r2(b.runs * 100 / b.balls) if b.balls else None,
        "hs": b.high if b.innings else None,
        "hsNo": b.high_not_out if b.innings else None,
        "fours": b.fours,
        "sixes": b.sixes,
        "fifties": b.fifties,
        "hundreds": b.hundreds,
        "ducks": b.ducks,
        "pos": b.positions,
        "phase": {ph: [b.phase_runs[ph], b.phase_balls[ph]] for ph in ("pp", "mid", "death")},
    }


def bowling_json(b: Bowling) -> dict:
    return {
        "inns": b.innings,
        "balls": b.balls,
        "overs": f"{b.balls // 6}.{b.balls % 6}" if b.balls % 6 else str(b.balls // 6),
        "runs": b.runs,
        "wkts": b.wickets,
        "avg": r2(b.runs / b.wickets) if b.wickets else None,
        "econ": r2(b.runs * 6 / b.balls) if b.balls else None,
        "sr": r2(b.balls / b.wickets) if b.wickets else None,
        "best": f"{b.best_w}/{b.best_r}" if b.innings else None,
        "maidens": b.maidens,
        "dots": b.dots,
        "fourW": b.four_wkts,
        "fiveW": b.five_wkts,
        "phase": {ph: [b.phase_runs[ph], b.phase_balls[ph]] for ph in ("pp", "mid", "death")},
    }


# --------------------------------------------------------------------------- match parsing


def parse_match(match_id: str, data: dict, phases=PHASES) -> tuple[dict, dict[str, dict], list[str]]:
    """Return (match summary, per-player match lines keyed by player id, warnings)."""
    info = data["info"]
    people = info["registry"]["people"]
    warnings: list[str] = []
    season = int(info["dates"][0][:4])
    lines: dict[str, dict] = {}

    def line(name: str, team: str) -> dict:
        pid = people[name]
        if pid not in lines:
            lines[pid] = {
                "player_id": pid, "name": name, "team": team,
                "batted": False, "runs": 0, "balls": 0, "fours": 0, "sixes": 0, "out": False,
                "dismissal": None, "position": None,
                "phase_runs": {"pp": 0, "mid": 0, "death": 0},
                "phase_balls": {"pp": 0, "mid": 0, "death": 0},
                "bowl_balls": 0, "bowl_runs": 0, "wickets": 0, "maidens": 0, "dots": 0,
                "bphase_runs": {"pp": 0, "mid": 0, "death": 0},
                "bphase_balls": {"pp": 0, "mid": 0, "death": 0},
                "catches": 0, "stumpings": 0, "run_outs": 0,
            }
        return lines[pid]

    team_of: dict[str, str] = {}
    for team, players in info["players"].items():
        for p in players:
            team_of[p] = team
            line(p, team)

    innings_summary = []
    for inn in data.get("innings", []):
        if inn.get("super_over"):
            continue
        bat_team = inn["team"]
        order: list[str] = []
        total = wkts = legal = 0
        for over in inn.get("overs", []):
            ov = over["over"]
            ph = phase_of(ov, phases)
            over_bowler_runs: dict[str, int] = collections.defaultdict(int)
            over_bowler_legal: dict[str, int] = collections.defaultdict(int)
            over_bowlers: set[str] = set()
            for d in over["deliveries"]:
                batter, non_striker, bowler = d["batter"], d["non_striker"], d["bowler"]
                for who in (batter, non_striker):
                    if who not in order:
                        order.append(who)
                extras = d.get("extras", {})
                is_wide = "wides" in extras
                is_nb = "noballs" in extras
                bat_runs = d["runs"]["batter"]
                total += d["runs"]["total"]
                b = line(batter, bat_team)
                b["batted"] = True
                b["runs"] += bat_runs
                b["phase_runs"][ph] += bat_runs
                if not is_wide:
                    b["balls"] += 1
                    b["phase_balls"][ph] += 1
                if not d["runs"].get("non_boundary"):
                    if bat_runs == 4:
                        b["fours"] += 1
                    elif bat_runs == 6:
                        b["sixes"] += 1
                line(non_striker, bat_team)["batted"] = True

                bw = line(bowler, team_of.get(bowler, "?"))
                conceded = d["runs"]["total"] - extras.get("byes", 0) - extras.get("legbyes", 0) - extras.get("penalty", 0)
                bw["bowl_runs"] += conceded
                bw["bphase_runs"][ph] += conceded
                over_bowlers.add(bowler)
                over_bowler_runs[bowler] += conceded
                if not is_wide and not is_nb:
                    legal += 1
                    bw["bowl_balls"] += 1
                    bw["bphase_balls"][ph] += 1
                    over_bowler_legal[bowler] += 1
                    if d["runs"]["total"] == 0:
                        bw["dots"] += 1

                for w in d.get("wickets", []):
                    kind = w["kind"]
                    out = w["player_out"]
                    if out not in order:
                        order.append(out)
                    if kind not in NOT_A_DISMISSAL:
                        o = line(out, bat_team)
                        o["batted"] = True
                        o["out"] = True
                        o["dismissal"] = kind
                        wkts += 1
                    if kind in BOWLER_WICKET_KINDS:
                        bw["wickets"] += 1
                    if kind == "caught and bowled":
                        bw["catches"] += 1
                    for f in w.get("fielders", []):
                        if f.get("substitute") or "name" not in f:
                            continue
                        if f["name"] not in people:
                            warnings.append(f"{match_id}: fielder {f['name']} not in registry")
                            continue
                        fl = line(f["name"], team_of.get(f["name"], "?"))
                        if kind == "caught":
                            fl["catches"] += 1
                        elif kind == "stumped":
                            fl["stumpings"] += 1
                        elif kind == "run out":
                            fl["run_outs"] += 1
            if len(over_bowlers) == 1:
                (bowler,) = over_bowlers
                if over_bowler_legal[bowler] == 6 and over_bowler_runs[bowler] == 0:
                    line(bowler, team_of.get(bowler, "?"))["maidens"] += 1
        for pos, name in enumerate(order, start=1):
            ln = line(name, bat_team)
            if ln["position"] is None:
                ln["position"] = pos
        innings_summary.append({"team": bat_team, "runs": total, "wickets": wkts, "balls": legal})

    for ln in lines.values():
        if ln["team"] == "?":
            warnings.append(f"{match_id}: {ln['name']} not found in playing lists")

    outcome = info.get("outcome", {})
    summary = {
        "id": match_id,
        "season": season,
        "date": info["dates"][0],
        "venue": info.get("venue"),
        "city": info.get("city"),
        "stage": info.get("event", {}).get("stage", "League"),
        "team1": info["teams"][0],
        "team2": info["teams"][1],
        "winner": outcome.get("winner"),
        "result": outcome.get("result"),
        "innings": innings_summary,
        "played": bool(innings_summary),
    }
    return summary, lines, warnings


# --------------------------------------------------------------------------- enrichment


def load_people(raw: pathlib.Path) -> dict[str, dict]:
    with open(raw / "people.csv", encoding="utf-8") as fh:
        return {r["identifier"]: r for r in csv.DictReader(fh)}


def load_wikidata(raw: pathlib.Path, filename: str = "cricketers.csv") -> dict[str, dict]:
    path = raw / "wikidata" / filename
    out: dict[str, dict] = {}
    if not path.exists():
        return out
    with open(path, encoding="utf-8") as fh:
        for r in csv.DictReader(fh):
            entry = out.setdefault(r["ci"], {"label": None, "styles": set(), "positions": set()})
            if r["pLabel"] and not re.fullmatch(r"Q\d+", r["pLabel"]):  # an unlabelled item shows its id
                entry["label"] = r["pLabel"]
            if r["styleLabel"]:
                entry["styles"].add(r["styleLabel"].lower())
            if r["posLabel"]:
                entry["positions"].add(r["posLabel"].lower())
    return out


def load_nationality(raw: pathlib.Path) -> dict[str, collections.Counter]:
    """Map player id -> Counter of national teams represented in men's internationals."""
    teams: dict[str, collections.Counter] = collections.defaultdict(collections.Counter)
    for zname in ("t20s_male_json.zip", "odis_male_json.zip", "tests_male_json.zip"):
        path = raw / "intl" / zname
        if not path.exists():
            continue
        with zipfile.ZipFile(path) as z:
            for name in z.namelist():
                if not name.endswith(".json"):
                    continue
                info = json.loads(z.read(name))["info"]
                if info.get("gender") != "male" or info.get("team_type", "international") != "international":
                    continue
                people = info.get("registry", {}).get("people", {})
                for team, players in info.get("players", {}).items():
                    if team in NON_NATIONAL_TEAMS:
                        continue
                    for p in players:
                        if p in people:
                            teams[people[p]][team] += 1
    return teams


def load_enrichment_csv(path: pathlib.Path) -> dict[str, dict]:
    if not path.exists():
        return {}
    with open(path, encoding="utf-8") as fh:
        rows = [r for r in csv.DictReader(fh) if r.get("cricsheet_id") and not r["cricsheet_id"].startswith("#")]
    return {r["cricsheet_id"]: r for r in rows}


def classify_style(styles: set[str]) -> str | None:
    if styles & SPIN_STYLES:
        return "spin"
    if styles & PACE_STYLES:
        return "pace"
    return None


def build_season_context(matches: list[dict], match_lines: list[dict]) -> dict[str, dict]:
    """League-wide rates per season, used to compare players across eras."""
    acc: dict[int, collections.Counter] = collections.defaultdict(collections.Counter)
    for m in matches:
        for inn in m["innings"]:
            a = acc[m["season"]]
            a["team_runs"] += inn["runs"]
            a["team_balls"] += inn["balls"]
    for ln in match_lines:
        a = acc[ln["season"]]
        a["bat_runs"] += ln["runs"]
        a["bat_balls"] += ln["balls"]
        a["fours"] += ln["fours"]
        a["sixes"] += ln["sixes"]
        a["dismissals"] += 1 if ln["out"] else 0
        a["bowl_runs"] += ln["bowl_runs"]
        a["bowl_balls"] += ln["bowl_balls"]
        a["bowl_wkts"] += ln["wickets"]
    out = {}
    for season, a in sorted(acc.items()):
        out[str(season)] = {
            "runsPerOver": round(a["team_runs"] * 6 / a["team_balls"], 4),
            "batStrikeRate": round(a["bat_runs"] * 100 / a["bat_balls"], 4),
            "batAverage": round(a["bat_runs"] / a["dismissals"], 4),
            "fourPerBall": round(a["fours"] / a["bat_balls"], 5),
            "sixPerBall": round(a["sixes"] / a["bat_balls"], 5),
            "economy": round(a["bowl_runs"] * 6 / a["bowl_balls"], 4),
            "bowlStrikeRate": round(a["bowl_balls"] / a["bowl_wkts"], 4),
            "extrasPerBall": round((a["team_runs"] - a["bat_runs"]) / a["team_balls"], 5),
        }
    return out


# --------------------------------------------------------------------------- main


def build(raw: pathlib.Path, out: pathlib.Path, enrichment_dir: pathlib.Path) -> None:
    warnings: list[str] = []
    matches: list[dict] = []
    match_lines: list[dict] = []
    seasons: dict[tuple[str, int, str], SeasonLine] = {}
    names: dict[str, collections.Counter] = collections.defaultdict(collections.Counter)
    unknown_teams: set[str] = set()

    with zipfile.ZipFile(raw / "ipl" / "ipl_json.zip") as z:
        readme = z.read("README.txt").decode("utf-8", "replace") if "README.txt" in z.namelist() else ""
        for name in sorted(z.namelist()):
            if not name.endswith(".json"):
                continue
            mid = name.removesuffix(".json")
            summary, lines, warn = parse_match(mid, json.loads(z.read(name)))
            warnings.extend(warn)
            matches.append(summary)
            if not summary["played"]:
                warnings.append(f"{mid}: no deliveries recorded; appearances not counted")
                continue
            for ln in lines.values():
                team = ln["team"]
                fid = NAME_TO_FRANCHISE.get(team)
                if fid is None:
                    unknown_teams.add(team)
                    continue
                names[ln["player_id"]][ln["name"]] += 1
                key = (ln["player_id"], summary["season"], fid)
                sl = seasons.get(key)
                if sl is None:
                    sl = seasons[key] = SeasonLine(ln["player_id"], summary["season"], fid, team)
                sl.team_name = team
                sl.matches += 1
                sl.match_ids.append(mid)
                fold_batting(sl.bat, ln)
                fold_bowling(sl.bowl, ln)
                sl.fld.catches += ln["catches"]
                sl.fld.stumpings += ln["stumpings"]
                sl.fld.run_outs += ln["run_outs"]
                match_lines.append({**ln, "match_id": mid, "season": summary["season"], "franchise": fid})

    if unknown_teams:
        raise SystemExit(f"Unmapped team names (update scripts/data/franchises.py): {sorted(unknown_teams)}")

    # Career accumulators
    career: dict[str, dict] = {}
    for sl in seasons.values():
        c = career.setdefault(sl.player_id, {"matches": 0, "bat": Batting(), "bowl": Bowling(), "fld": Fielding()})
        c["matches"] += sl.matches
    for ln in match_lines:
        c = career[ln["player_id"]]
        fold_batting(c["bat"], ln)
        fold_bowling(c["bowl"], ln)
        c["fld"].catches += ln["catches"]
        c["fld"].stumpings += ln["stumpings"]
        c["fld"].run_outs += ln["run_outs"]

    people = load_people(raw)
    wikidata = load_wikidata(raw)
    print("Deriving nationality from Cricsheet internationals ...")
    nationality = load_nationality(raw)
    bowling_enrich = load_enrichment_csv(enrichment_dir / "bowling_types.csv")
    overseas_enrich = load_enrichment_csv(enrichment_dir / "overseas_overrides.csv")
    keeper_enrich = load_enrichment_csv(enrichment_dir / "keeper_overrides.csv")
    infoboxes = load_infoboxes(raw)

    players_json = []
    missing = collections.defaultdict(list)
    for pid, c in sorted(career.items(), key=lambda kv: names[kv[0]].most_common(1)[0][0]):
        short_name = names[pid].most_common(1)[0][0]
        prow = people.get(pid, {})
        wd = None
        for key in ("key_cricinfo", "key_cricinfo_2", "key_cricinfo_3"):
            if prow.get(key) and prow[key] in wikidata:
                wd = wikidata[prow[key]]
                break

        # Nationality / overseas status
        intl = nationality.get(pid)
        if pid in overseas_enrich:
            row = overseas_enrich[pid]
            country = row["country"] or None
            overseas_status = "overseas" if country and country != HOME_COUNTRY else "domestic"
            nat_source = f"enrichment:{row.get('source', '')}".rstrip(":")
            nat_verified = row.get("verification") == "verified"
        elif intl:
            country = intl.most_common(1)[0][0]
            overseas_status = "domestic" if country == HOME_COUNTRY else "overseas"
            nat_source = "cricsheet-internationals"
            nat_verified = True
        else:
            country = None
            overseas_status = "uncapped"
            nat_source = None
            nat_verified = False
            missing["nationality"].append(short_name)

        # Bowling type (pace/spin)
        btype, bstyle, bsource, bverified = None, None, None, False
        if pid in bowling_enrich:
            row = bowling_enrich[pid]
            btype = row["bowling_type"] or None
            bstyle = row.get("bowling_style") or None
            bsource = f"enrichment:{row.get('source', '')}".rstrip(":")
            bverified = row.get("verification") == "verified"
        elif wd and classify_style(wd["styles"]):
            btype = classify_style(wd["styles"])
            bstyle = sorted(wd["styles"])[0]
            bsource = "wikidata"
            bverified = True
        if btype is None and c["bowl"].balls >= 60:
            missing["bowling_type"].append(f"{short_name} ({c['bowl'].balls} balls)")

        # Wicketkeeper
        keeper, keeper_source = False, None
        if c["fld"].stumpings > 0:
            keeper, keeper_source = True, "cricsheet-stumpings"
        elif pid in keeper_enrich:
            keeper = keeper_enrich[pid].get("wicketkeeper", "").lower() == "true"
            keeper_source = f"enrichment:{keeper_enrich[pid].get('source', '')}".rstrip(":")
        elif wd and any("wicket" in p for p in wd["positions"]):
            keeper, keeper_source = True, "wikidata"

        full_name = (wd and wd["label"]) or article_name(article_for(prow, infoboxes))
        if not full_name:
            missing["full_name"].append(short_name)

        players_json.append({
            "id": pid,
            "name": short_name,
            "fullName": full_name,
            "cricinfoId": prow.get("key_cricinfo") or None,
            "country": country,
            "overseas": overseas_status,
            "nationalitySource": nat_source,
            "nationalityVerified": nat_verified,
            "bowlingType": btype,
            "bowlingStyle": bstyle,
            "bowlingTypeSource": bsource,
            "bowlingTypeVerified": bverified,
            "wicketkeeper": keeper,
            "wicketkeeperSource": keeper_source,
            "career": {
                "matches": c["matches"],
                "bat": batting_json(c["bat"]),
                "bowl": bowling_json(c["bowl"]),
                "fld": {"ct": c["fld"].catches, "st": c["fld"].stumpings, "ro": c["fld"].run_outs},
            },
        })

    player_seasons_json = []
    for sl in sorted(seasons.values(), key=lambda s: (s.season, s.franchise, s.player_id)):
        player_seasons_json.append({
            "playerId": sl.player_id,
            "season": sl.season,
            "franchiseId": sl.franchise,
            "teamName": sl.team_name,
            "matches": sl.matches,
            "bat": batting_json(sl.bat),
            "bowl": bowling_json(sl.bowl),
            "fld": {"ct": sl.fld.catches, "st": sl.fld.stumpings, "ro": sl.fld.run_outs},
        })

    # Team seasons
    team_seasons: dict[tuple[str, int], dict] = {}
    for m in matches:
        if not m["played"]:
            continue
        for t in (m["team1"], m["team2"]):
            fid = NAME_TO_FRANCHISE[t]
            ts = team_seasons.setdefault((fid, m["season"]), {
                "franchiseId": fid, "season": m["season"], "name": t,
                "matches": 0, "wins": 0, "losses": 0, "noResult": 0, "players": 0,
            })
            ts["name"] = t
            ts["matches"] += 1
            if m["winner"] == t:
                ts["wins"] += 1
            elif m["winner"]:
                ts["losses"] += 1
            else:
                ts["noResult"] += 1
    for ps in player_seasons_json:
        team_seasons[(ps["franchiseId"], ps["season"])]["players"] += 1

    franchise_names: dict[str, list[dict]] = collections.defaultdict(list)
    for (fid, season), ts in sorted(team_seasons.items(), key=lambda kv: kv[0][1]):
        names_list = franchise_names[fid]
        if not names_list or names_list[-1]["name"] != ts["name"]:
            names_list.append({"from": season, "name": ts["name"]})

    franchises_json = [
        {"id": fid, **meta, "names": franchise_names[fid],
         "seasons": sorted(s for (f, s) in team_seasons if f == fid)}
        for fid, meta in FRANCHISES.items() if fid in franchise_names
    ]

    season_list = sorted({m["season"] for m in matches if m["played"]})
    season_context = build_season_context(matches, match_lines)
    dataset = {
        "meta": {
            "kind": "historical",
            "generatedAt": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
            "seasons": season_list,
            "seasonContext": season_context,
            "counts": {
                "matches": sum(1 for m in matches if m["played"]),
                "players": len(players_json),
                "playerSeasons": len(player_seasons_json),
                "teamSeasons": len(team_seasons),
            },
            "sources": [
                {"name": "Cricsheet IPL ball-by-ball data", "url": "https://cricsheet.org/downloads/",
                 "license": "Open Data Commons Attribution License v1.0 (ODC-BY)",
                 "use": "Player-team-season associations, all batting, bowling and fielding statistics, matches"},
                {"name": "Cricsheet men's Test, ODI and T20I data", "url": "https://cricsheet.org/downloads/",
                 "license": "ODC-BY 1.0", "use": "Nationality (team represented in internationals)"},
                {"name": "Cricsheet people register", "url": "https://cricsheet.org/register/",
                 "license": "ODC-BY 1.0", "use": "Identifier cross-references"},
                {"name": "Wikidata", "url": "https://www.wikidata.org/", "license": "CC0 1.0",
                 "use": "Full names, bowling style, playing position where available"},
                {"name": "Draft XI enrichment files", "url": "data/enrichment/",
                 "license": "Project licence", "use": "Curated bowling type / overseas / keeper overrides; each row carries its own source and verification status"},
            ],
        },
        "franchises": franchises_json,
        "teamSeasons": sorted(team_seasons.values(), key=lambda t: (t["season"], t["franchiseId"])),
        "players": players_json,
        "playerSeasons": player_seasons_json,
    }

    out.mkdir(parents=True, exist_ok=True)
    with open(out / "ipl_dataset.json", "w", encoding="utf-8") as fh:
        json.dump(dataset, fh, separators=(",", ":"), ensure_ascii=False)

    write_seed(out / "seed", dataset, matches, match_lines)
    write_report(out / "validation_report.md", dataset, matches, team_seasons, missing, warnings, readme)
    print(f"Wrote {out / 'ipl_dataset.json'}: {dataset['meta']['counts']}")


def write_seed(seed: pathlib.Path, dataset: dict, matches: list[dict], match_lines: list[dict]) -> None:
    seed.mkdir(parents=True, exist_ok=True)

    def dump(name: str, header: list[str], rows) -> None:
        with open(seed / name, "w", newline="", encoding="utf-8") as fh:
            w = csv.writer(fh)
            w.writerow(header)
            w.writerows(rows)

    dump("teams.csv", ["id", "short_name", "primary_color", "secondary_color"],
         [(f["id"], f["short"], f["primary"], f["secondary"]) for f in dataset["franchises"]])
    dump("seasons.csv", ["year"], [(s,) for s in dataset["meta"]["seasons"]])
    dump("team_seasons.csv", ["team_id", "season", "name", "matches", "wins", "losses", "no_result"],
         [(t["franchiseId"], t["season"], t["name"], t["matches"], t["wins"], t["losses"], t["noResult"])
          for t in dataset["teamSeasons"]])
    dump("players.csv", ["id", "name", "full_name", "country", "overseas_status", "bowling_type", "bowling_style",
                         "is_wicketkeeper", "bowling_type_source", "nationality_source"],
         [(p["id"], p["name"], p["fullName"], p["country"], p["overseas"], p["bowlingType"], p["bowlingStyle"],
           p["wicketkeeper"], p["bowlingTypeSource"], p["nationalitySource"]) for p in dataset["players"]])
    dump("matches.csv", ["id", "season", "match_date", "venue", "city", "stage", "team1", "team2", "winner", "result"],
         [(m["id"], m["season"], m["date"], m["venue"], m["city"], m["stage"],
           NAME_TO_FRANCHISE[m["team1"]], NAME_TO_FRANCHISE[m["team2"]],
           NAME_TO_FRANCHISE.get(m["winner"]) if m["winner"] else None, m["result"]) for m in matches])
    dump("player_seasons.csv", ["player_id", "team_id", "season", "matches"],
         [(p["playerId"], p["franchiseId"], p["season"], p["matches"]) for p in dataset["playerSeasons"]])
    dump("player_season_stats.csv",
         ["player_id", "team_id", "season", "innings", "runs", "balls_faced", "not_outs", "batting_average",
          "strike_rate", "highest_score", "fours", "sixes", "hundreds", "fifties", "balls_bowled", "runs_conceded",
          "wickets", "bowling_average", "economy", "bowling_strike_rate", "best_bowling", "maidens", "catches",
          "stumpings"],
         [(p["playerId"], p["franchiseId"], p["season"], p["bat"]["inns"], p["bat"]["runs"], p["bat"]["balls"],
           p["bat"]["no"], p["bat"]["avg"], p["bat"]["sr"], p["bat"]["hs"], p["bat"]["fours"], p["bat"]["sixes"],
           p["bat"]["hundreds"], p["bat"]["fifties"], p["bowl"]["balls"], p["bowl"]["runs"], p["bowl"]["wkts"],
           p["bowl"]["avg"], p["bowl"]["econ"], p["bowl"]["sr"], p["bowl"]["best"], p["bowl"]["maidens"],
           p["fld"]["ct"], p["fld"]["st"]) for p in dataset["playerSeasons"]])
    dump("player_match_stats.csv",
         ["match_id", "player_id", "team_id", "season", "batted", "batting_position", "runs", "balls_faced",
          "fours", "sixes", "dismissed", "dismissal_kind", "balls_bowled", "runs_conceded", "wickets", "maidens",
          "catches", "stumpings", "run_outs"],
         [(ln["match_id"], ln["player_id"], ln["franchise"], ln["season"], ln["batted"], ln["position"], ln["runs"],
           ln["balls"], ln["fours"], ln["sixes"], ln["out"], ln["dismissal"], ln["bowl_balls"], ln["bowl_runs"],
           ln["wickets"], ln["maidens"], ln["catches"], ln["stumpings"], ln["run_outs"]) for ln in match_lines])


def write_report(path: pathlib.Path, dataset: dict, matches: list[dict], team_seasons: dict,
                 missing: dict, warnings: list[str], readme: str) -> None:
    players = dataset["players"]
    ps = dataset["playerSeasons"]
    checks: list[tuple[str, bool, str]] = []

    short_squads = [f"{fid} {s} ({t['players']})" for (fid, s), t in team_seasons.items() if t["players"] < 11]
    checks.append(("Every team-season has at least 11 players who played", not short_squads, ", ".join(short_squads) or "ok"))

    seen = collections.Counter((p["playerId"], p["season"], p["franchiseId"]) for p in ps)
    dup = [k for k, v in seen.items() if v > 1]
    checks.append(("Player-team-season records are unique", not dup, str(dup[:5]) or "ok"))

    checks.append(("Every player-season has at least one match", all(p["matches"] >= 1 for p in ps), "ok"))
    neg = [p for p in ps if p["bat"]["runs"] < 0 or p["bowl"]["balls"] < 0]
    checks.append(("No negative statistics", not neg, "ok"))
    checks.append(("No unmapped franchise names", True, "ok"))

    pids = {p["id"] for p in players}
    orphan = [p for p in ps if p["playerId"] not in pids]
    checks.append(("Every player-season references a known player", not orphan, f"{len(orphan)} orphans"))

    by_season = collections.Counter(m["season"] for m in matches if m["played"])
    ts_by_season = collections.Counter(s for (_, s) in team_seasons)
    ps_by_season = collections.Counter(p["season"] for p in ps)

    lines = ["# Draft XI — Import Validation Report", "",
             f"Generated: {dataset['meta']['generatedAt']}", "",
             "This report is regenerated by `scripts/data/build_dataset.py`. It lists what was imported, "
             "what was checked and which fields the sources could not supply.", "",
             "## Summary", "",
             f"- Matches imported: **{dataset['meta']['counts']['matches']}** (super overs excluded from statistics)",
             f"- Players: **{len(players)}**",
             f"- Player-team-season records: **{len(ps)}**",
             f"- Team-seasons: **{len(team_seasons)}**",
             f"- Seasons available: {dataset['meta']['seasons'][0]}–{dataset['meta']['seasons'][-1]}", "",
             "## Per-season coverage", "", "| Season | Matches | Teams | Player-seasons |", "|---|---|---|---|"]
    for s in dataset["meta"]["seasons"]:
        lines.append(f"| {s} | {by_season[s]} | {ts_by_season[s]} | {ps_by_season[s]} |")
    lines += ["", "## Integrity checks", "", "| Check | Result | Detail |", "|---|---|---|"]
    for name, ok, detail in checks:
        lines.append(f"| {name} | {'PASS' if ok else 'FAIL'} | {detail} |")

    def count(pred) -> int:
        return sum(1 for p in players if pred(p))

    lines += ["", "## Field provenance", "",
              "| Field | Source | Players covered |", "|---|---|---|",
              f"| Team / season / statistics | Cricsheet ball-by-ball | {len(players)} |",
              f"| Overseas status | Cricsheet internationals | {count(lambda p: p['nationalitySource'] == 'cricsheet-internationals')} |",
              f"| Overseas status | Enrichment overrides | {count(lambda p: (p['nationalitySource'] or '').startswith('enrichment'))} |",
              f"| Overseas status | **Unknown (uncapped)** | {count(lambda p: p['overseas'] == 'uncapped')} |",
              f"| Bowling type | Wikidata | {count(lambda p: p['bowlingTypeSource'] == 'wikidata')} |",
              f"| Bowling type | Enrichment (verified) | {count(lambda p: (p['bowlingTypeSource'] or '').startswith('enrichment') and p['bowlingTypeVerified'])} |",
              f"| Bowling type | Enrichment (**unverified, curated**) | {count(lambda p: (p['bowlingTypeSource'] or '').startswith('enrichment') and not p['bowlingTypeVerified'])} |",
              f"| Bowling type | **Unknown** | {count(lambda p: p['bowlingType'] is None)} |",
              f"| Wicketkeeper | Cricsheet stumpings | {count(lambda p: p['wicketkeeperSource'] == 'cricsheet-stumpings')} |",
              f"| Wicketkeeper | Other | {count(lambda p: p['wicketkeeper'] and p['wicketkeeperSource'] != 'cricsheet-stumpings')} |",
              f"| Full name | Wikidata | {count(lambda p: p['fullName'])} |",
              "", "## Fields not supplied by any source", "",
              "- **Batting position** is the order of arrival at the crease, derived from ball-by-ball data; nominal team-sheet positions are not published by Cricsheet.",
              "- **Coverage gap in Cricsheet internationals:** the archives start in 2001 (Tests) / 2002 (ODIs) / 2005 (T20Is) "
              "and currently contain no Afghanistan men's matches, so some capped players appear uncapped. "
              "`data/enrichment/overseas_overrides.csv` corrects the known cases (curated, unverified).",
              "- **Overseas status for uncapped players** cannot be derived (they have no international record). "
              "Draft XI treats `uncapped` players as *not* counting towards the overseas limit and flags them in the UI. "
              "Add rows to `data/enrichment/overseas_overrides.csv` to correct known uncapped overseas players.",
              "- **Bowling type** (pace/spin) is absent from Cricsheet. Players with unknown type can only fill generic bowling positions.",
              "- **Player images** are not imported; the UI uses neutral placeholders.",
              "", f"### Bowlers (≥60 career balls) with unknown bowling type: {len(missing['bowling_type'])}", ""]
    lines += [f"- {x}" for x in missing["bowling_type"]] or ["- none"]
    lines += ["", f"### Players with unknown nationality (uncapped): {len(missing['nationality'])}", "",
              ", ".join(sorted(missing["nationality"])) or "none",
              "", f"### Players without a full name: {len(missing['full_name'])}", "",
              ", ".join(sorted(missing["full_name"])) or "none",
              "", f"## Warnings ({len(warnings)})", ""]
    lines += [f"- {w}" for w in warnings[:200]] or ["- none"]
    lines += ["", "## Cricsheet attribution", "", "```", readme.strip()[:1500], "```", ""]
    path.write_text("\n".join(lines), encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--raw-dir", default="data/raw")
    parser.add_argument("--out-dir", default="data/processed")
    parser.add_argument("--enrichment-dir", default="data/enrichment")
    args = parser.parse_args()
    build(pathlib.Path(args.raw_dir), pathlib.Path(args.out_dir), pathlib.Path(args.enrichment_dir))


if __name__ == "__main__":
    main()
