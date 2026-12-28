"""Build the ODI, Test and T20 international datasets from raw sources.

One record per player per country, covering every match they played for that
country in the format. There is no season. Statistics are counted from Cricsheet
ball-by-ball data. Cricsheet misses many older matches, so where a player's
Wikipedia infobox counts more matches, its career totals are used instead and the
ball-by-ball figures are kept beside them under "recorded". Nothing is estimated.

Usage:
    python -I scripts/data/build_international.py [--raw-dir data/raw] [--out-dir data/processed]

Outputs, for each of odi, test and t20:
    <out>/<format>_dataset.json      dataset consumed by the app (committed)
    <out>/international_report.md    coverage and known gaps (committed)
    <out>/seed/international_*.csv   tables for seeding Supabase (git-ignored)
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
from concurrent.futures import ProcessPoolExecutor

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from build_dataset import (  # noqa: E402
    ODI_PHASES,
    PHASES,
    Batting,
    Bowling,
    Fielding,
    batting_json,
    bowling_json,
    build_season_context,
    classify_style,
    fold_batting,
    fold_bowling,
    load_enrichment_csv,
    load_people,
    load_wikidata,
    parse_match,
    r2,
)
from countries import CAREER_SEASON, FORMATS, countries_for  # noqa: E402
from franchises import HOME_COUNTRY  # noqa: E402
from wikipedia_infobox import article_for, article_name, career, load_infoboxes  # noqa: E402

# Strike rate, fours and sixes are not in an infobox. They stay on screen when ball-by-ball data covers this
# share of the career, and are left blank below it.
MIN_COVERAGE = 0.9

# Only these countries have played Tests, and these have never played an ODI. A second country in an infobox
# matters only if it can have added matches to the format.
TEST_COUNTRIES = {*countries_for("odi"), "Afghanistan"}
NO_ODIS = {"Samoa", "Italy", "Portugal"}

# Tests have no powerplay or death overs: every ball counts as the middle phase.
FORMAT_PHASES = {"t20": PHASES, "odi": ODI_PHASES, "test": (("mid", range(0, 10_000)),)}


def split_innings(data: dict) -> list[dict]:
    """One copy of the match per innings a side had, so a Test counts as two innings per player."""
    seen: collections.Counter = collections.Counter()
    rounds: dict[int, list[dict]] = collections.defaultdict(list)
    for inn in data.get("innings", []):
        if inn.get("super_over"):
            continue
        rounds[seen[inn["team"]]].append(inn)
        seen[inn["team"]] += 1
    return [{**data, "innings": rounds[i]} for i in sorted(rounds)]


def clean_name(name: str) -> str:
    """Cricsheet numbers players who share a name, e.g. "Mohammad Nawaz (3)"."""
    return re.sub(r" \(\d+\)$", "", name)


def wikipedia_totals(page: dict | None, fmt: str, counted: dict, teams: set[str]) -> tuple[dict | None, str]:
    """Career totals to use instead of the counted ones, and what was decided."""
    if page is None:
        return None, "no article"
    box = page["infobox"]
    total = career(box, fmt)
    if total is None:
        return None, "no totals in the infobox"
    if total["matches"] <= counted["matches"]:
        return None, "Cricsheet has as many matches"
    # An infobox adds up everyone a player represented. Matches for a World, Asia or Africa XI are official
    # internationals and stay in, but a second country has a record of its own here.
    second = box.get("country2", "")
    possible = second in TEST_COUNTRIES if fmt == "test" else second not in NO_ODIS if fmt == "odi" else True
    if len(teams) > 1 or (second and "XI" not in second and possible):
        return None, "played for two countries"
    bat, bowl = counted["bat"], counted["bowl"]
    if not total["balls"] and not total["wickets"] and not bowl["wkts"]:
        # Infoboxes often leave bowling blank for batters who bowled a few balls. Keep what was counted.
        total["balls"] = None
    pairs = [(total["runs"], bat["runs"]), (total["hundreds"], bat["hundreds"]), (total["highScore"] or 0, bat["hs"] or 0),
             (total["wickets"], bowl["wkts"]), (bowl["balls"] if total["balls"] is None else total["balls"], bowl["balls"]), (total["fiveFor"], bowl["fiveW"])]
    # Averages are rounded to two decimals, so allow for that when working back from them. This catches typos.
    if total["average"]:
        pairs.append((round(total["runs"] / (total["average"] - 0.005)), bat["inns"] - bat["no"]))
    if total["wickets"]:
        pairs.append((round((total["bowlAverage"] + 0.005) * total["wickets"]), bowl["runs"]))
    # The counted matches are part of the career, so a smaller total means the infobox is wrong or out of date.
    if any(whole < part for whole, part in pairs):
        return None, "contradicts Cricsheet"
    return total, "used"


def with_totals(line: dict, total: dict, page: dict) -> dict:
    """A player's record with career totals from Wikipedia. The ball-by-ball record moves to "recorded"."""
    bat, bowl, fld = line["bat"], line["bowl"], line["fld"]
    covered = line["matches"] / total["matches"] >= MIN_COVERAGE
    years = [int(y) for y in line["years"]]
    balls, wickets, average = total["balls"], total["wickets"], total["bowlAverage"]
    bowling = bowl
    if balls is not None:
        # Wicketless spells have no average, so the runs conceded are unknown.
        conceded = round(average * wickets) if wickets else None if balls else 0
        bowling = {
            **bowl, "inns": None, "maidens": None, "dots": None, "fourW": None,
            "balls": balls, "overs": f"{balls // 6}.{balls % 6}" if balls % 6 else str(balls // 6),
            "runs": conceded, "wkts": wickets, "avg": average,
            "econ": r2(conceded * 6 / balls) if balls and conceded is not None else None,
            "sr": r2(balls / wickets) if wickets else None,
            "best": total["best"], "fiveW": total["fiveFor"],
        }
    return {
        **line,
        "matches": total["matches"],
        "span": [min(total["from"] or years[0], *years), max(total["to"] or years[-1], *years)],
        "wikipedia": {"title": page["title"], "revision": page["revision"]},
        "bat": {
            **bat, "inns": None, "no": None, "balls": None, "ducks": None,
            "runs": total["runs"], "avg": total["average"],
            "outs": round(total["runs"] / total["average"]) if total["average"] else bat["inns"] - bat["no"],
            "hs": total["highScore"], "hsNo": total["notOut"],
            "fifties": total["fifties"], "hundreds": total["hundreds"],
            **({} if covered else {"sr": None, "fours": None, "sixes": None}),
        },
        "bowl": bowling,
        # Cricsheet can count a catch or two more than an infobox does.
        "fld": {**fld, "ct": max(total["catches"], fld["ct"]), "st": max(total["stumpings"], fld["st"])},
        "recorded": {"matches": line["matches"], "bat": bat, "bowl": bowl},
    }


def build_format(fmt: str, raw: pathlib.Path, enrichment_dir: pathlib.Path) -> dict:
    cfg = FORMATS[fmt]
    countries = countries_for(fmt)
    team_id = {name: f"{fmt}-{c['id']}" for name, c in countries.items()}
    warnings: list[str] = []

    records: dict[tuple[str, str], dict] = {}
    names: dict[str, collections.Counter] = collections.defaultdict(collections.Counter)
    # Every country each player appears for, including those that are not drafted. Not World or continental XIs.
    teams_of: dict[str, set[str]] = collections.defaultdict(set)
    team_seasons = {
        name: {"franchiseId": team_id[name], "season": CAREER_SEASON, "name": name,
               "matches": 0, "wins": 0, "losses": 0, "noResult": 0, "players": 0}
        for name in countries
    }
    # League norms per year come from matches between two of the drafted sides, so mismatches don't skew them.
    context_matches: list[dict] = []
    context_lines: list[dict] = []
    first, last, played = "9999", "0000", 0

    with zipfile.ZipFile(raw / "intl" / cfg["zip"]) as z:
        for file in sorted(z.namelist()):
            if not file.endswith(".json"):
                continue
            mid = file.removesuffix(".json")
            data = json.loads(z.read(file))
            registry = data["info"]["registry"]["people"]
            for side, squad in data["info"]["players"].items():
                if "XI" not in side:
                    for person in squad:
                        teams_of[registry[person]].add(side)
            sides = [t for t in data["info"]["teams"] if t in countries]
            rounds = split_innings(data)
            if not sides or not rounds:
                continue
            played += 1
            date = data["info"]["dates"][0]
            first, last = min(first, date), max(last, date)
            winner = data["info"].get("outcome", {}).get("winner")
            for t in sides:
                ts = team_seasons[t]
                ts["matches"] += 1
                ts["wins" if winner == t else "losses" if winner else "noResult"] += 1

            for i, part in enumerate(rounds):
                summary, lines, warn = parse_match(mid, part, FORMAT_PHASES[fmt])
                warnings.extend(warn)
                if len(sides) == 2:
                    context_matches.append(summary)
                for ln in lines.values():
                    if len(sides) == 2:
                        context_lines.append({**ln, "season": summary["season"]})
                    if ln["team"] not in countries:
                        continue
                    pid = ln["player_id"]
                    rec = records.setdefault((pid, ln["team"]), {
                        "matches": 0, "years": collections.Counter(),
                        "bat": Batting(), "bowl": Bowling(), "fld": Fielding(),
                    })
                    if i == 0:
                        names[pid][ln["name"]] += 1
                        rec["matches"] += 1
                        rec["years"][summary["season"]] += 1
                    fold_batting(rec["bat"], ln)
                    fold_bowling(rec["bowl"], ln)
                    rec["fld"].catches += ln["catches"]
                    rec["fld"].stumpings += ln["stumpings"]
                    rec["fld"].run_outs += ln["run_outs"]

    records = {k: v for k, v in records.items() if v["matches"] >= cfg["min_matches"]}

    people = load_people(raw)
    wikidata = load_wikidata(raw, "international.csv")
    infoboxes = load_infoboxes(raw)
    curated = {
        **load_enrichment_csv(enrichment_dir / "international_bowling_types.csv"),
        **load_enrichment_csv(enrichment_dir / "bowling_types.csv"),
    }

    countries_of: dict[str, list[tuple[int, str]]] = collections.defaultdict(list)
    for (pid, team), rec in records.items():
        countries_of[pid].append((rec["matches"], team))

    players_json, unknown_type = [], []
    for pid in sorted(countries_of, key=lambda p: (names[p].most_common(1)[0][0], p)):
        prow = people.get(pid, {})
        wd = next((wikidata[prow[k]] for k in ("key_cricinfo", "key_cricinfo_2", "key_cricinfo_3")
                   if prow.get(k) and prow[k] in wikidata), None)
        country = max(countries_of[pid])[1]
        btype = bstyle = bsource = None
        bverified = False
        if pid in curated and curated[pid]["bowling_type"]:
            row = curated[pid]
            btype, bstyle = row["bowling_type"], row.get("bowling_style") or None
            bsource = f"enrichment:{row.get('source', '')}".rstrip(":")
            bverified = row.get("verification") == "verified"
        elif wd and classify_style(wd["styles"]):
            btype, bstyle = classify_style(wd["styles"]), sorted(wd["styles"])[0]
            bsource, bverified = "wikidata", True
        mine = [records[(pid, t)] for _, t in countries_of[pid]]
        balls_per_match = max(r["bowl"].balls / r["matches"] for r in mine)
        if btype is None and balls_per_match >= {"t20": 9, "odi": 18, "test": 48}[fmt]:
            unknown_type.append(clean_name(names[pid].most_common(1)[0][0]))
        keeper = any(r["fld"].stumpings > 0 for r in mine)
        players_json.append({
            "id": pid,
            "name": clean_name(names[pid].most_common(1)[0][0]),
            "fullName": (wd and wd["label"]) or article_name(article_for(prow, infoboxes)),
            "cricinfoId": prow.get("key_cricinfo") or None,
            "country": country,
            "overseas": "domestic" if country == HOME_COUNTRY else "overseas",
            "nationalitySource": "cricsheet-internationals",
            "nationalityVerified": True,
            "bowlingType": btype,
            "bowlingStyle": bstyle,
            "bowlingTypeSource": bsource,
            "bowlingTypeVerified": bverified,
            "wicketkeeper": keeper,
            "wicketkeeperSource": "cricsheet-stumpings" if keeper else None,
        })

    decisions: collections.Counter = collections.Counter()
    rejected: list[str] = []
    player_seasons = []
    for (pid, team), rec in sorted(records.items(), key=lambda kv: (team_id[kv[0][1]], kv[0][0])):
        team_seasons[team]["players"] += 1
        line = {
            "playerId": pid,
            "season": CAREER_SEASON,
            "franchiseId": team_id[team],
            "teamName": team,
            # Matches per calendar year, to compare the player with the norms of the years they played.
            "years": {str(y): n for y, n in sorted(rec["years"].items())},
            "matches": rec["matches"],
            "bat": batting_json(rec["bat"]),
            "bowl": bowling_json(rec["bowl"]),
            "fld": {"ct": rec["fld"].catches, "st": rec["fld"].stumpings, "ro": rec["fld"].run_outs},
        }
        page = article_for(people.get(pid, {}), infoboxes)
        total, decision = wikipedia_totals(page, fmt, line, teams_of[pid])
        decisions[decision] += 1
        if decision == "contradicts Cricsheet":
            rejected.append(clean_name(names[pid].most_common(1)[0][0]))
        player_seasons.append(with_totals(line, total, page) if total else line)

    label = cfg["label"]
    context = build_season_context(context_matches, context_lines)
    missing_years = {y for ps in player_seasons for y in ps["years"]} - set(context)
    if missing_years:
        raise SystemExit(f"{fmt}: no league norms for {sorted(missing_years)}")
    return {
        "unknownType": sorted(unknown_type),
        "warnings": warnings,
        "decisions": decisions,
        "rejected": sorted(rejected),
        "span": [first, last],
        "dataset": {
            "meta": {
                "kind": "historical",
                "format": fmt,
                "generatedAt": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
                "years": [int(first[:4]), int(last[:4])],
                "seasons": [CAREER_SEASON],
                "seasonContext": context,
                "counts": {"matches": played, "players": len(players_json),
                           "playerSeasons": len(player_seasons),
                           "wikipediaTotals": decisions["used"], "teamSeasons": len(team_seasons)},
                "sources": [
                    {"name": f"Cricsheet men's {label} ball-by-ball data", "url": "https://cricsheet.org/downloads/",
                     "license": "Open Data Commons Attribution License v1.0 (ODC-BY)",
                     "use": "Teams, batting, bowling and fielding statistics"},
                    {"name": "Wikipedia", "url": "https://en.wikipedia.org/", "license": "CC BY-SA 4.0",
                     "use": "Career totals where Cricsheet is missing matches. Each player's details link to the article used"},
                    {"name": "Wikidata", "url": "https://www.wikidata.org/", "license": "CC0 1.0",
                     "use": "Full names and some bowling styles"},
                    {"name": "Draft XI enrichment files", "url": "data/enrichment/", "license": "Project licence",
                     "use": "Curated pace/spin types; each row carries its own source and verification status"},
                ],
            },
            "franchises": [
                {"id": team_id[name], "short": c["short"], "primary": c["primary"], "secondary": c["secondary"],
                 "names": [{"from": CAREER_SEASON, "name": name}], "seasons": [CAREER_SEASON]}
                for name, c in countries.items()
            ],
            "teamSeasons": list(team_seasons.values()),
            "players": players_json,
            "playerSeasons": player_seasons,
        },
    }


def write_seed(seed: pathlib.Path, datasets: dict[str, dict]) -> None:
    """Rows for the Supabase tables that saved drafts refer to."""
    seed.mkdir(parents=True, exist_ok=True)

    def dump(name: str, header: list[str], rows) -> None:
        with open(seed / f"international_{name}.csv", "w", newline="", encoding="utf-8") as fh:
            w = csv.writer(fh)
            w.writerow(header)
            w.writerows(rows)

    every = list(datasets.values())
    dump("teams", ["id", "short_name", "primary_color", "secondary_color"],
         [(f["id"], f["short"], f["primary"], f["secondary"]) for d in every for f in d["franchises"]])
    dump("team_seasons", ["team_id", "season", "name", "matches", "wins", "losses", "no_result"],
         [(t["franchiseId"], t["season"], t["name"], t["matches"], t["wins"], t["losses"], t["noResult"])
          for d in every for t in d["teamSeasons"]])
    players: dict[str, dict] = {}
    for d in every:
        for p in d["players"]:
            known = players.setdefault(p["id"], p)
            if p["wicketkeeper"] and not known["wicketkeeper"]:
                players[p["id"]] = {**known, "wicketkeeper": True}
    dump("players", ["id", "name", "full_name", "country", "overseas_status", "bowling_type", "bowling_style",
                     "is_wicketkeeper", "bowling_type_source", "nationality_source"],
         [(p["id"], p["name"], p["fullName"], p["country"], p["overseas"], p["bowlingType"], p["bowlingStyle"],
           p["wicketkeeper"], p["bowlingTypeSource"], p["nationalitySource"]) for p in players.values()])
    dump("player_seasons", ["player_id", "team_id", "season", "matches"],
         [(p["playerId"], p["franchiseId"], p["season"], p["matches"]) for d in every for p in d["playerSeasons"]])


def write_report(path: pathlib.Path, results: dict[str, dict]) -> None:
    lines = ["# Draft XI: international data report", "",
             "Regenerated by `scripts/data/build_international.py`.", "",
             "- One record per player per country, covering every match in the format. No seasons.",
             "- Cricsheet's archives start in 2001 (Tests), 2002 (ODIs) and 2005 (T20Is). They miss many matches before about 2006.",
             "- Where a player's Wikipedia infobox counts more matches, its career totals are used. Strike rate, fours and sixes "
             f"are left blank if ball-by-ball data covers under {MIN_COVERAGE:.0%} of the career.",
             "- Cricsheet has no Afghanistan men's matches, so Afghanistan are not included and matches against them are missing.",
             "- Ireland are left out of Tests: too few matches to field a pool.",
             "- Pace/spin types tagged `ai-curated` were filled in by an AI model from general knowledge and are unverified.", ""]
    for fmt, r in results.items():
        d = r["dataset"]
        types = collections.Counter(p["bowlingTypeSource"] or "unknown" for p in d["players"])
        lines += [f"## {FORMATS[fmt]['label']}", "",
                  f"{d['meta']['counts']['matches']} matches, {r['span'][0]} to {r['span'][1]}. "
                  f"Minimum {FORMATS[fmt]['min_matches']} matches for a country.", "",
                  "| Country | Matches | Players |", "|---|---|---|"]
        lines += [f"| {t['name']} | {t['matches']} | {t['players']} |" for t in d["teamSeasons"]]
        lines += ["", "Bowling type source: " + ", ".join(f"{k} {n}" for k, n in sorted(types.items())) + ".",
                  "Regular bowlers with unknown type: " + (", ".join(r["unknownType"]) or "none") + ".",
                  f"Import warnings: {len(r['warnings'])}.",
                  "Wikipedia totals: " + ", ".join(f"{k} {n}" for k, n in r["decisions"].most_common()) + ".",
                  "Infobox totals rejected because they contradict Cricsheet: " + (", ".join(r["rejected"]) or "none") + ".", ""]
    path.write_text("\n".join(lines), encoding="utf-8", newline="\n")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--raw-dir", default="data/raw", type=pathlib.Path)
    parser.add_argument("--out-dir", default="data/processed", type=pathlib.Path)
    parser.add_argument("--enrichment-dir", default="data/enrichment", type=pathlib.Path)
    args = parser.parse_args()

    # The three formats are independent, so they are built side by side.
    with ProcessPoolExecutor(max_workers=len(FORMATS)) as pool:
        jobs = {fmt: pool.submit(build_format, fmt, args.raw_dir, args.enrichment_dir) for fmt in FORMATS}
        results = {fmt: job.result() for fmt, job in jobs.items()}

    args.out_dir.mkdir(parents=True, exist_ok=True)
    for fmt, r in results.items():
        with open(args.out_dir / f"{fmt}_dataset.json", "w", encoding="utf-8") as fh:
            json.dump(r["dataset"], fh, separators=(",", ":"), ensure_ascii=False)
        print(fmt, r["dataset"]["meta"]["counts"], "warnings:", len(r["warnings"]), "unknown type:", r["unknownType"])
    write_seed(args.out_dir / "seed", {fmt: r["dataset"] for fmt, r in results.items()})
    write_report(args.out_dir / "international_report.md", results)


if __name__ == "__main__":
    main()
