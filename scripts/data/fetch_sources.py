"""Download the raw source datasets used by Draft XI.

Sources
-------
* Cricsheet IPL ball-by-ball JSON            (ODC-BY 1.0)  https://cricsheet.org
* Cricsheet men's Test/ODI/T20I JSON         (ODC-BY 1.0)  used only to derive nationality
* Cricsheet people register (people.csv)     (ODC-BY 1.0)  maps Cricsheet ids to Cricinfo ids
* Wikidata cricketer properties              (CC0 1.0)     full names, bowling style, playing position

Usage:  python -I scripts/data/fetch_sources.py [--raw-dir data/raw]

Raw files are written to their own directory and are git-ignored.
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import pathlib
import urllib.parse
import urllib.request
import zipfile
import time

USER_AGENT = "draft-xi-data-import/0.1 (open-source cricket strategy game)"

CRICSHEET_FILES = {
    "ipl/ipl_json.zip": "https://cricsheet.org/downloads/ipl_json.zip",
    "intl/t20s_male_json.zip": "https://cricsheet.org/downloads/t20s_male_json.zip",
    "intl/odis_male_json.zip": "https://cricsheet.org/downloads/odis_male_json.zip",
    "intl/tests_male_json.zip": "https://cricsheet.org/downloads/tests_male_json.zip",
    "people.csv": "https://cricsheet.org/register/people.csv",
}

WIKIDATA_QUERY = """
SELECT ?ci ?pLabel ?styleLabel ?posLabel WHERE {
  VALUES ?ci { %s }
  ?p wdt:P2697 ?ci .
  OPTIONAL { ?p wdt:P2545 ?style }
  OPTIONAL { ?p wdt:P413 ?pos }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
"""
WIKIDATA_BATCH = 250


def download(
    url: str, dest: pathlib.Path, headers: dict[str, str] | None = None, data: bytes | None = None
) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(url, data=data, headers={"User-Agent": USER_AGENT, **(headers or {})})
    with urllib.request.urlopen(req, timeout=300) as resp, open(dest, "wb") as fh:
        while chunk := resp.read(1 << 20):
            fh.write(chunk)
    print(f"  {dest} ({dest.stat().st_size:,} bytes)")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--raw-dir", default="data/raw")
    parser.add_argument("--wikidata-only", action="store_true")
    args = parser.parse_args()
    raw = pathlib.Path(args.raw_dir)

    if not args.wikidata_only:
        print("Downloading Cricsheet files")
        for rel, url in CRICSHEET_FILES.items():
            download(url, raw / rel)

    print("Querying Wikidata for IPL players")
    ids = ipl_cricinfo_ids(raw)
    out = raw / "wikidata" / "cricketers.csv"
    out.parent.mkdir(parents=True, exist_ok=True)
    rows: list[list[str]] = []
    for i in range(0, len(ids), WIKIDATA_BATCH):
        batch = ids[i : i + WIKIDATA_BATCH]
        query = WIKIDATA_QUERY % " ".join(f'"{x}"' for x in batch)
        req = urllib.request.Request(
            "https://query.wikidata.org/sparql",
            data=urllib.parse.urlencode({"query": query}).encode(),
            headers={
                "User-Agent": USER_AGENT,
                "Accept": "text/csv",
                "Content-Type": "application/x-www-form-urlencoded",
            },
        )
        with urllib.request.urlopen(req, timeout=120) as resp:
            text = resp.read().decode("utf-8")
        parsed = list(csv.reader(io.StringIO(text)))
        if not parsed or parsed[0] != ["ci", "pLabel", "styleLabel", "posLabel"]:
            raise SystemExit("Unexpected Wikidata response header; aborting")
        if any(len(r) != 4 for r in parsed[1:]):
            raise SystemExit("Malformed/truncated Wikidata response; aborting")
        rows.extend(parsed[1:])
        print(f"  batch {i // WIKIDATA_BATCH + 1}: {len(parsed) - 1} rows")
        time.sleep(1)
    with open(out, "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        w.writerow(["ci", "pLabel", "styleLabel", "posLabel"])
        w.writerows(rows)
    print(f"  {out} ({len(rows)} rows for {len(ids)} Cricinfo ids)")


def ipl_cricinfo_ids(raw: pathlib.Path) -> list[str]:
    """Cricinfo ids of every person who appeared in an IPL playing list."""
    registry_ids: set[str] = set()
    with zipfile.ZipFile(raw / "ipl" / "ipl_json.zip") as z:
        for name in z.namelist():
            if not name.endswith(".json"):
                continue
            info = json.loads(z.read(name))["info"]
            people = info["registry"]["people"]
            for players in info["players"].values():
                registry_ids.update(people[p] for p in players)
    ids: set[str] = set()
    with open(raw / "people.csv", encoding="utf-8") as fh:
        for row in csv.DictReader(fh):
            if row["identifier"] in registry_ids:
                for key in ("key_cricinfo", "key_cricinfo_2", "key_cricinfo_3"):
                    if row.get(key):
                        ids.add(row[key])
    return sorted(ids)

if __name__ == "__main__":
    main()
