"""Generate the DEMO dataset used for UI development and tests.

Everything in this file is fictional: franchise names, player names and
statistics are generated from a fixed random seed. The dataset is labelled
`"kind": "demo"` and the app shows a DEMO DATA banner whenever it is in use.
It must never be presented as historical IPL data.

Usage:  python -I scripts/data/make_demo_dataset.py [--out data/demo/demo_dataset.json]
"""

from __future__ import annotations

import argparse
import json
import pathlib
import random

SEASONS = [2101, 2102, 2103, 2104]  # fictional years: never confused with real seasons
FRANCHISES = [
    ("dmo-n", "Demo Northern", "NOR", "#2F6FD6", "#C9A44C"),
    ("dmo-s", "Demo Southern", "SOU", "#D3313A", "#2B2A29"),
    ("dmo-e", "Demo Eastern", "EAS", "#35A77A", "#F5F0E7"),
    ("dmo-w", "Demo Western", "WES", "#8E5BD0", "#D6AD68"),
]
CONTEXT = {
    "runsPerOver": 8.4, "batStrikeRate": 132.0, "batAverage": 26.0, "fourPerBall": 0.12,
    "sixPerBall": 0.055, "economy": 8.25, "bowlStrikeRate": 21.0, "extrasPerBall": 0.07,
}
# role, count per squad: (template batting position range, bowls?, type, keeper)
TEMPLATE = [
    ("opener", 3, (1, 2), 0, None, False),
    ("top", 2, (3, 4), 0, None, False),
    ("middle", 2, (4, 6), 0, None, False),
    ("finisher", 2, (5, 7), 0, None, False),
    ("keeper", 2, (4, 7), 0, None, True),
    ("allrounder", 2, (5, 7), 15, "pace", False),
    ("allrounder-spin", 1, (6, 7), 15, "spin", False),
    ("pace", 4, (8, 11), 22, "pace", False),
    ("spin", 3, (8, 11), 22, "spin", False),
]


def phase(runs: int, balls: int, split=(0.3, 0.45, 0.25)) -> dict:
    out, r_left, b_left = {}, runs, balls
    for i, ph in enumerate(("pp", "mid", "death")):
        if i == 2:
            out[ph] = [r_left, b_left]
        else:
            b = int(balls * split[i]); r = int(runs * split[i])
            out[ph] = [r, b]; r_left -= r; b_left -= b
    return out


def stat_line(rng: random.Random, role: tuple, matches: int) -> dict:
    name, _, (lo, hi), bowl_balls_pm, btype, keeper = role
    batting = name in ("opener", "top", "middle", "finisher", "keeper", "allrounder", "allrounder-spin")
    inns = matches if batting else rng.randint(0, max(1, matches // 3))
    sr = rng.uniform(150, 175) if name == "finisher" else rng.uniform(118, 150) if batting else rng.uniform(80, 120)
    balls_pi = rng.uniform(16, 28) if batting else rng.uniform(2, 6)
    bat_balls = int(inns * balls_pi)
    runs = int(bat_balls * sr / 100)
    no = rng.randint(0, max(0, inns // 4))
    pos = [0] * 11
    for _ in range(inns):
        pos[rng.randint(lo, hi) - 1] += 1
    fours = int(runs * rng.uniform(0.25, 0.35) / 4)
    sixes = int(runs * rng.uniform(0.15, 0.3) / 6)
    hs = min(runs, int(rng.uniform(1.6, 3.2) * runs / max(1, inns))) if inns else 0
    dism = inns - no
    bat = {
        "inns": inns, "runs": runs, "balls": bat_balls, "no": no,
        "avg": round(runs / dism, 2) if dism else None, "sr": round(runs * 100 / bat_balls, 2) if bat_balls else None,
        "hs": hs if inns else None, "hsNo": False if inns else None, "fours": fours, "sixes": sixes,
        "fifties": runs // 260, "hundreds": 0, "ducks": rng.randint(0, 2) if inns else 0, "pos": pos,
        "phase": phase(runs, bat_balls),
    }
    balls = int(matches * bowl_balls_pm * rng.uniform(0.8, 1.1)) if bowl_balls_pm else 0
    econ = rng.uniform(7.0, 9.4)
    bruns = int(balls * econ / 6)
    wkts = int(balls / rng.uniform(15, 26)) if balls else 0
    bowl = {
        "inns": matches if balls else 0, "balls": balls,
        "overs": f"{balls // 6}.{balls % 6}" if balls % 6 else str(balls // 6), "runs": bruns, "wkts": wkts,
        "avg": round(bruns / wkts, 2) if wkts else None, "econ": round(bruns * 6 / balls, 2) if balls else None,
        "sr": round(balls / wkts, 2) if wkts else None, "best": f"{min(wkts, 4)}/{rng.randint(14, 30)}" if balls else None,
        "maidens": 0, "dots": int(balls * 0.38), "fourW": 0, "fiveW": 0,
        "phase": phase(bruns, balls, (0.35, 0.35, 0.3) if btype == "pace" else (0.15, 0.7, 0.15)),
    }
    fld = {"ct": rng.randint(0, matches // 2), "st": rng.randint(1, 4) if keeper else 0, "ro": rng.randint(0, 2)}
    return {"matches": matches, "bat": bat, "bowl": bowl, "fld": fld}


def add(a: dict, b: dict) -> dict:
    out = json.loads(json.dumps(a))
    out["matches"] += b["matches"]
    for k in ("inns", "runs", "balls", "no", "fours", "sixes", "fifties", "hundreds", "ducks"):
        out["bat"][k] += b["bat"][k]
    out["bat"]["pos"] = [x + y for x, y in zip(a["bat"]["pos"], b["bat"]["pos"])]
    for ph in ("pp", "mid", "death"):
        out["bat"]["phase"][ph] = [x + y for x, y in zip(a["bat"]["phase"][ph], b["bat"]["phase"][ph])]
        out["bowl"]["phase"][ph] = [x + y for x, y in zip(a["bowl"]["phase"][ph], b["bowl"]["phase"][ph])]
    for k in ("inns", "balls", "runs", "wkts", "maidens", "dots"):
        out["bowl"][k] += b["bowl"][k]
    for k in ("ct", "st", "ro"):
        out["fld"][k] += b["fld"][k]
    d = out["bat"]["inns"] - out["bat"]["no"]
    out["bat"]["avg"] = round(out["bat"]["runs"] / d, 2) if d else None
    out["bat"]["sr"] = round(out["bat"]["runs"] * 100 / out["bat"]["balls"], 2) if out["bat"]["balls"] else None
    out["bat"]["hs"] = max(a["bat"]["hs"] or 0, b["bat"]["hs"] or 0) if out["bat"]["inns"] else None
    bw = out["bowl"]
    bw["econ"] = round(bw["runs"] * 6 / bw["balls"], 2) if bw["balls"] else None
    bw["avg"] = round(bw["runs"] / bw["wkts"], 2) if bw["wkts"] else None
    bw["sr"] = round(bw["balls"] / bw["wkts"], 2) if bw["wkts"] else None
    bw["overs"] = f"{bw['balls'] // 6}.{bw['balls'] % 6}" if bw["balls"] % 6 else str(bw["balls"] // 6)
    return out


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="data/demo/demo_dataset.json")
    args = parser.parse_args()
    rng = random.Random(20260101)

    players, player_seasons, team_seasons = [], [], []
    n = 0
    for fid, fname, short, *_ in FRANCHISES:
        for role in TEMPLATE:
            for _ in range(role[1]):
                n += 1
                pid = f"demo{n:04d}"
                overseas = "overseas" if rng.random() < 0.22 else "domestic"
                career = None
                for season in SEASONS:
                    matches = rng.randint(6, 14)
                    line = stat_line(rng, role, matches)
                    career = line if career is None else add(career, line)
                    player_seasons.append({"playerId": pid, "season": season, "franchiseId": fid,
                                           "teamName": fname, **line})
                players.append({
                    "id": pid, "name": f"Demo {short} {n:03d}", "fullName": f"Demo Player {n:03d} ({role[0]})",
                    "cricinfoId": None, "country": "Demoland" if overseas == "overseas" else "India",
                    "overseas": overseas, "nationalitySource": "demo", "nationalityVerified": False,
                    "bowlingType": role[4], "bowlingStyle": None, "bowlingTypeSource": "demo" if role[4] else None,
                    "bowlingTypeVerified": False, "wicketkeeper": role[5], "wicketkeeperSource": "demo" if role[5] else None,
                    "career": career,
                })
        for season in SEASONS:
            wins = rng.randint(4, 10)
            team_seasons.append({"franchiseId": fid, "season": season, "name": fname, "matches": 14, "wins": wins,
                                 "losses": 14 - wins, "noResult": 0,
                                 "players": sum(r[1] for r in TEMPLATE)})

    dataset = {
        "meta": {
            "kind": "demo",
            "generatedAt": "2026-01-01T00:00:00+00:00",
            "seasons": SEASONS,
            "seasonContext": {str(s): CONTEXT for s in SEASONS},
            "counts": {"matches": 0, "players": len(players), "playerSeasons": len(player_seasons),
                       "teamSeasons": len(team_seasons)},
            "sources": [{"name": "Gully Club demo generator", "url": "scripts/data/make_demo_dataset.py",
                         "license": "Project licence", "use": "FICTIONAL data for UI development only"}],
        },
        "franchises": [{"id": fid, "short": short, "primary": p, "secondary": s,
                        "names": [{"from": SEASONS[0], "name": fname}], "seasons": SEASONS}
                       for fid, fname, short, p, s in FRANCHISES],
        "teamSeasons": team_seasons,
        "players": players,
        "playerSeasons": player_seasons,
    }
    out = pathlib.Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(dataset, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {out}: {dataset['meta']['counts']}")


if __name__ == "__main__":
    main()
