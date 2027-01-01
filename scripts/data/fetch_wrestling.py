"""Download what Ring Clash needs from English Wikipedia: championship lists, and the article of everyone
in data/enrichment/wrestlers.csv.

Championship lists are fetched as rendered HTML, because their tables are built from templates.
Text is CC BY-SA 4.0. Titles and revisions are kept for attribution.

Usage:  python -I scripts/data/fetch_wrestling.py [--raw-dir data/raw]
Writes <raw>/wikipedia/wrestling.json (git-ignored).
"""

from __future__ import annotations

import argparse
import csv
import datetime
import json
import pathlib
import sys
import time

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from fetch_wikipedia import API, batches, post  # noqa: E402

ROSTER = pathlib.Path("data/enrichment/wrestlers.csv")
# Which count on a card each list adds to.
LISTS = {
    "world": [
        "List of WWE Champions",
        "List of World Heavyweight Champions (WWE, 2002–2013)",
        "WWE Universal Championship",
        "World Heavyweight Championship (WWE)",
        "List of WWE Women's Champions (1956–2010)",
        "List of WWE Divas Champions",
        "List of WWE Women's Champions",
        "List of Women's World Champions (WWE)",
    ],
    "intercontinental": ["List of WWE Intercontinental Champions"],
    "unitedStates": ["List of WWE United States Champions"],
    "tag": [
        "List of World Tag Team Champions (WWE, 1971–2010)",
        "List of World Tag Team Champions (WWE)",
        "List of WWE Tag Team Champions",
        "List of WWE Women's Tag Team Champions",
    ],
    "rumble": ["Royal Rumble"],
}


def ask(params: dict[str, str], whole: bool = True) -> dict:
    reply = json.loads(post(API, {"format": "json", "formatversion": "2", "redirects": "1", "maxlag": "5", **params}, "application/json"))
    if "error" in reply or (whole and "continue" in reply):
        raise SystemExit(f"Unexpected Wikipedia response: {str(reply)[:300]}")
    return reply


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--raw-dir", default="data/raw", type=pathlib.Path)
    raw = parser.parse_args().raw_dir

    lists = []
    for count, titles in LISTS.items():
        for title in titles:
            page = ask({"action": "parse", "page": title, "prop": "text|revid", "disableeditsection": "1"})["parse"]
            lists.append({"count": count, "title": page["title"], "revision": page["revid"], "html": page["text"]})
            print(f"  {page['title']}", flush=True)
            time.sleep(1)

    with ROSTER.open(encoding="utf-8", newline="") as f:
        wanted = [row["article"] for row in csv.DictReader(f)]
    articles: dict[str, dict] = {}
    for batch in batches(wanted, 50):
        query = ask({"action": "query", "prop": "revisions", "rvprop": "ids|content", "rvslots": "main", "rvsection": "0", "titles": "|".join(batch)})["query"]
        moved = {r["from"]: r["to"] for r in query.get("normalized", []) + query.get("redirects", [])}
        found = {p["title"]: p["revisions"][0] for p in query["pages"] if p.get("revisions")}
        for title in batch:
            target = title
            while target in moved:
                target = moved[target]
            if target in found:
                articles[title] = {"title": target, "revision": found[target]["revid"], "text": found[target]["slots"]["main"]["content"]}
        time.sleep(1)
    missing = [t for t in wanted if t not in articles]
    if missing:
        raise SystemExit(f"No article for: {', '.join(missing)}")

    # The lists may link to a wrestler by another name.
    titles = sorted({a["title"] for a in articles.values()})
    other_names: dict[str, str] = {}
    for batch in batches(titles, 50):
        more: dict[str, str] = {}
        while True:
            reply = ask({"action": "query", "prop": "redirects", "rdlimit": "max", "titles": "|".join(batch), **more}, whole=False)
            for page in reply["query"]["pages"]:
                other_names.update((r["title"], page["title"]) for r in page.get("redirects", []))
            time.sleep(1)
            if "continue" not in reply:
                break
            more = reply["continue"]

    out = raw / "wikipedia" / "wrestling.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    fetched = datetime.datetime.now(datetime.timezone.utc).date().isoformat()
    out.write_text(json.dumps({"fetched": fetched, "lists": lists, "articles": articles, "otherNames": other_names}, ensure_ascii=False), encoding="utf-8")
    print(f"{out}: {len(lists)} lists, {len(articles)} wrestlers")


if __name__ == "__main__":
    main()
