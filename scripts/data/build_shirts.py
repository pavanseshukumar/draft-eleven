"""Shirt numbers for Jersey Number, from the Wikipedia infoboxes fetch_wikipedia.py downloaded.

Only ODI and T20I numbers: Tests had none until 2019, and IPL numbers are too patchy. The number worn last, or most
recently, comes first, followed by earlier ones. Players with two countries are left out, since an infobox
doesn't always say which number was for which.

Usage:  python -I scripts/data/build_shirts.py [--raw-dir data/raw]
Writes data/processed/shirt_numbers.json: {format: {player id: [numbers]}}
"""

from __future__ import annotations

import argparse
import collections
import json
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from wikipedia_infobox import load_infoboxes  # noqa: E402

FIELDS = {"odi": "odishirtnumber", "t20": "t20ishirtnumber"}
OUT = pathlib.Path("data/processed")


def numbers(value: str) -> list[int]:
    """"45 (formerly 77)" is [45, 77]. With years, as in "84 (2000–2007) 11 (2007–2015)", the last is the latest."""
    dated = re.findall(r"(?<!\d)(\d{1,3})\s*\((?:19|20)\d\d[^)]*\)", value)
    found = dated[::-1] or re.findall(r"(?<!\d)\d{1,3}(?!\d)", value)
    return list(dict.fromkeys(int(n) for n in found))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--raw-dir", default="data/raw", type=pathlib.Path)
    infoboxes = load_infoboxes(parser.parse_args().raw_dir)
    lines = []
    for fmt, name in FIELDS.items():
        dataset = json.loads((OUT / f"{fmt}_dataset.json").read_text(encoding="utf-8"))
        countries = collections.Counter(s["playerId"] for s in dataset["playerSeasons"])
        shirts = {}
        for p in sorted(dataset["players"], key=lambda p: p["id"]):
            box = (infoboxes.get(p["cricinfoId"] or "") or {}).get("infobox") or {}
            if countries[p["id"]] == 1 and (worn := numbers(box.get(name, ""))):
                shirts[p["id"]] = worn
        lines.append(f'"{fmt}": {json.dumps(shirts)}')
        print(f"{fmt}: {len(shirts)} of {len(dataset['players'])} players")
    (OUT / "shirt_numbers.json").write_text("{\n" + ",\n".join(lines) + "\n}\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
