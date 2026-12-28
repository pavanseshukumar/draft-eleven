"""Download career totals for the international players from English Wikipedia infoboxes.

Cricsheet's ball-by-ball archive misses many matches before about 2006, so careers that began
earlier are far too short there. The infobox on a cricketer's Wikipedia article has full career
totals for each format. Articles are found through Wikidata by Cricinfo ID, never by name.

Text is CC BY-SA 4.0. The article title and revision are kept with every record for attribution.

Usage:  python -I scripts/data/fetch_wikipedia.py [--raw-dir data/raw]
Needs the Cricsheet files (fetch_sources.py). Writes <raw>/wikipedia/infoboxes.json (git-ignored).
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import pathlib
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from fetch_sources import cricinfo_ids, international_player_ids  # noqa: E402
from wikipedia_infobox import parse_infobox  # noqa: E402

USER_AGENT = "cricket-stats-import/1.0"
API = "https://en.wikipedia.org/w/api.php"
SPARQL = "https://query.wikidata.org/sparql"
ARTICLE_QUERY = """
SELECT ?ci ?title WHERE {
  VALUES ?ci { %s }
  ?p wdt:P2697 ?ci .
  ?article schema:about ?p ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?title .
}
"""


def post(url: str, params: dict[str, str], accept: str) -> str:
    body = urllib.parse.urlencode(params).encode()
    for attempt in range(5):
        try:
            req = urllib.request.Request(url, data=body, headers={"User-Agent": USER_AGENT, "Accept": accept})
            with urllib.request.urlopen(req, timeout=60) as resp:
                return resp.read().decode("utf-8")
        except urllib.error.HTTPError as e:
            if e.code not in (429, 502, 503, 504) or attempt == 4:
                raise
            time.sleep(int(e.headers.get("Retry-After") or 5 * (attempt + 1)))
    raise AssertionError


def batches(items: list[str], n: int):
    for i in range(0, len(items), n):
        yield items[i : i + n]


def article_titles(ids: list[str]) -> dict[str, str]:
    """Cricinfo ID to article title."""
    titles: dict[str, str] = {}
    for batch in batches(ids, 250):
        text = post(SPARQL, {"query": ARTICLE_QUERY % " ".join(f'"{x}"' for x in batch)}, "text/csv")
        rows = list(csv.reader(io.StringIO(text)))
        if not rows or rows[0] != ["ci", "title"]:
            raise SystemExit("Unexpected Wikidata response header; aborting")
        titles.update((ci, title) for ci, title in rows[1:])
        time.sleep(1)
    return titles


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--raw-dir", default="data/raw", type=pathlib.Path)
    raw = parser.parse_args().raw_dir

    ids = cricinfo_ids(raw, international_player_ids(raw))
    titles = article_titles(ids)
    print(f"{len(ids)} Cricinfo ids, {len(titles)} with an article")

    pages: dict[str, dict] = {}
    wanted = sorted(set(titles.values()))
    for n, batch in enumerate(batches(wanted, 50), 1):
        reply = json.loads(post(API, {
            "action": "query", "format": "json", "formatversion": "2", "redirects": "1", "maxlag": "5",
            "prop": "revisions", "rvprop": "ids|timestamp|content", "rvslots": "main", "rvsection": "0",
            "titles": "|".join(batch),
        }, "application/json"))
        if "query" not in reply or "continue" in reply:
            raise SystemExit(f"Unexpected Wikipedia response: {str(reply)[:300]}")
        query = reply["query"]
        moved = {r["from"]: r["to"] for r in query.get("normalized", []) + query.get("redirects", [])}
        found = {p["title"]: p for p in query["pages"] if p.get("revisions")}
        for title in batch:
            target = title
            while target in moved:
                target = moved[target]
            if target in found:
                rev = found[target]["revisions"][0]
                pages[title] = {"title": target, "revision": rev["revid"], "timestamp": rev["timestamp"],
                                "infobox": parse_infobox(rev["slots"]["main"]["content"])}
        print(f"  batch {n}: {len(found)}/{len(batch)}", flush=True)
        time.sleep(0.5)

    out = raw / "wikipedia" / "infoboxes.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    records = {ci: pages[t] for ci, t in sorted(titles.items()) if t in pages}
    out.write_text(json.dumps(records, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{out}: {len(records)} players, {sum(1 for r in records.values() if r['infobox'])} with an infobox")


if __name__ == "__main__":
    main()
