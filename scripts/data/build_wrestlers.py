"""Build the cards of Ring Clash from what fetch_wrestling.py downloaded.

Everyone in data/enrichment/wrestlers.csv gets a card. Every number comes from Wikipedia: billed height and
weight and the debut from their article, reigns and days from the championship lists, and Royal Rumble wins from
the list of events. A number that can't be read is null, and somebody missing from a list has won it 0 times.

Usage:  python -I scripts/data/build_wrestlers.py [--raw-dir data/raw]
Writes data/processed/wrestlers.json and wrestlers_report.md
"""

from __future__ import annotations

import argparse
import csv
import html.parser
import json
import pathlib
import re
import sys
import unicodedata
import urllib.parse

ROSTER = pathlib.Path("data/enrichment/wrestlers.csv")
OUT = pathlib.Path("data/processed")
COUNTS = ("world", "intercontinental", "unitedStates", "tag", "rumble")


class Tables(html.parser.HTMLParser):
    """Every wikitable as rows of (text, links) cells, with spanned cells repeated where they reach."""

    def __init__(self) -> None:
        super().__init__()
        self.tables: list[list[list[tuple[str, list[str]]]]] = []
        self.stack: list[dict | None] = []
        self.cell: dict | None = None
        self.hidden = 0

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "table":
            self.stack.append({"rows": [], "spans": {}} if "wikitable" in (a.get("class") or "") else None)
            return
        table = self.stack[-1] if self.stack else None
        if tag in ("style", "sup"):
            self.hidden += 1
        if table is None:
            return
        if tag == "tr":
            self.close_row(table)
            table["row"] = {}
        elif tag in ("td", "th") and "row" in table:
            self.close_cell(table)
            self.cell = {"text": [], "links": [], "rows": int(a.get("rowspan") or 1), "cols": int(a.get("colspan") or 1)}
        elif tag == "a" and self.cell and (a.get("href") or "").startswith("/wiki/"):
            self.cell["links"].append(urllib.parse.unquote(a["href"][6:]).split("#")[0].replace("_", " "))
        elif tag == "br" and self.cell:
            self.cell["text"].append(" ")

    def handle_endtag(self, tag):
        if tag in ("style", "sup"):
            self.hidden = max(0, self.hidden - 1)
        if not self.stack:
            return
        table = self.stack[-1]
        if tag == "table":
            if table is not None:
                self.close_row(table)
                self.tables.append(table["rows"])
            self.stack.pop()
        elif table is not None and tag in ("td", "th"):
            self.close_cell(table)

    def handle_data(self, data):
        if self.cell and not self.hidden:
            self.cell["text"].append(data)

    def close_cell(self, table):
        if not self.cell:
            return
        c, self.cell = self.cell, None
        value = (re.sub(r"\s+", " ", "".join(c["text"])).strip(), c["links"])
        y, x = len(table["rows"]), 0
        while x in table["row"] or (y, x) in table["spans"]:
            x += 1
        for dx in range(c["cols"]):
            table["row"][x + dx] = value
            for dy in range(1, c["rows"]):
                table["spans"][(y + dy, x + dx)] = value

    def close_row(self, table):
        self.close_cell(table)
        row = table.pop("row", None)
        if not row:
            return
        y = len(table["rows"])
        row.update({x: v for (yy, x), v in table["spans"].items() if yy == y})
        table["rows"].append([row.get(i, ("", [])) for i in range(max(row) + 1)])


def tables_of(page: dict) -> list:
    parser = Tables()
    parser.feed(page["html"])
    return parser.tables


def number(text: str) -> int | None:
    """"1,380" or "554+" or "¤373". "<1" is a reign of less than a day."""
    if "<" in text:
        return 0
    m = re.search(r"\d[\d,]*", text)
    return int(m[0].replace(",", "")) if m else None


def combined_reigns(page: dict) -> list[tuple[list[str], int, int]]:
    """(links, reigns, days) per wrestler, from the table that adds up everyone's reigns."""
    for rows in tables_of(page):
        head = [text.lower() for text, _ in rows[0]]
        who = next((i for i, h in enumerate(head) if h in ("wrestler", "champion")), None)
        reigns = next((i for i, h in enumerate(head) if h.startswith("no. of")), None)
        days = next((i for i, h in enumerate(head) if h.startswith("combined")), None)
        if None in (who, reigns, days) or head[0] != "rank":
            continue
        out = []
        for row in rows[1:]:
            if len(row) <= days or not row[who][1] or number(row[reigns][0]) is None:
                continue
            out.append((row[who][1], number(row[reigns][0]), number(row[days][0]) or 0))
        return out
    raise SystemExit(f"No table of combined reigns in {page['title']}")


def rumble_winners(page: dict) -> list[list[str]]:
    """The links of every winner of a men's or women's Royal Rumble match at the event itself."""
    for rows in tables_of(page):
        columns = [i for i, (text, _) in enumerate(rows[0]) if "royal rumble winner" in text.lower()]
        if columns:
            winners = []
            for row in rows[1:]:
                seen = set()
                for i in columns:
                    # One cell across both columns is one winner. A tie has two names in it.
                    if i < len(row) and row[i][0] not in seen and not row[i][0].lower().startswith(("men", "women")):
                        seen.add(row[i][0])
                        winners += [[link] for link in row[i][1]]
            return winners
    raise SystemExit("No table of Royal Rumble winners")


def field(text: str, name: str) -> str:
    text = re.sub(r"<!--.*?-->|<ref[^>]*/>|<ref.*?</ref>", "", text, flags=re.S).replace("&nbsp;", " ")
    start = re.search(r"\{\{\s*infobox professional wrestler|\{\{\s*infobox wrestler", text, flags=re.I)
    values = re.findall(rf"\|\s*{name}\s*=[ \t]*([^\n]*)", text[start.start():] if start else text)
    return next((v for v in values if re.search(r"\d", v)), "")


def inches(text: str) -> int | None:
    """The first height given: "6 ft 2 in", "{{height|ft=6|in=2}}", "2.15 m" or "155 cm"."""
    if m := re.search(r"(\d)\s*(?:ft|\|\s*ft)\s*\|?\s*(\d{1,2})?", text):
        return int(m[1]) * 12 + int(m[2] or 0)
    if m := re.search(r"ft\s*=\s*(\d)\s*\|\s*in\s*=\s*(\d{1,2})", text):
        return int(m[1]) * 12 + int(m[2])
    if m := re.search(r"(\d\.\d+)\s*m\b", text):
        return round(float(m[1]) / 0.0254)
    if m := re.search(r"(\d{3})\s*cm|cm\s*=\s*(\d{3})", text):
        return round(int(m[1] or m[2]) / 2.54)
    return None


def pounds(text: str) -> int | None:
    """The first weight given. Of a range, the lower end."""
    if m := re.search(r"(\d+(?:\.\d+)?)\s*(?:[–-]\s*\d+\s*)?\|?\s*(lb|kg)", text):
        return round(float(m[1]) * (1 if m[2] == "lb" else 2.20462))
    return None


def year(text: str) -> int | None:
    m = re.search(r"\b(19|20)\d\d\b", text)
    return int(m[0]) if m else None


def slug(name: str) -> str:
    plain = unicodedata.normalize("NFD", name).encode("ascii", "ignore").decode().lower()
    return "ring-" + re.sub(r"[^a-z0-9]+", "-", plain.replace("'", "").replace(".", "")).strip("-")


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser()
    parser.add_argument("--raw-dir", default="data/raw", type=pathlib.Path)
    path = parser.parse_args().raw_dir / "wikipedia" / "wrestling.json"
    if not path.exists():
        raise SystemExit(f"{path} is missing. Run: python -I scripts/data/fetch_wrestling.py")
    raw = json.loads(path.read_text(encoding="utf-8"))
    articles, other_names = raw["articles"], raw["otherNames"]
    known = {a["title"] for a in articles.values()}

    totals = {title: dict.fromkeys((*COUNTS, "worldDays"), 0) for title in known}

    def who(links: list[str]) -> str | None:
        return next((t for t in (other_names.get(link, link) for link in links) if t in known), None)

    for page in raw["lists"]:
        if page["count"] == "rumble":
            for links in rumble_winners(page):
                if title := who(links):
                    totals[title]["rumble"] += 1
            continue
        for links, reigns, days in combined_reigns(page):
            if title := who(links):
                totals[title][page["count"]] += reigns
                if page["count"] == "world":
                    totals[title]["worldDays"] += days

    cards, gaps = [], []
    with ROSTER.open(encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f):
            article = articles[row["article"]]
            text, won = article["text"], totals[article["title"]]
            card = {
                "id": slug(row["name"]), "name": row["name"],
                "height": inches(field(text, "height")), "weight": pounds(field(text, "weight")), "debut": year(field(text, "debut")),
                **won,
            }
            if card["debut"] is None or card["height"] is None:
                raise SystemExit(f"{row['name']}: no height or debut in the article")
            if not 55 <= card["height"] <= 92 or not (card["weight"] is None or 90 <= card["weight"] <= 620):
                raise SystemExit(f"{row['name']}: unlikely height or weight: {card}")
            if card["weight"] is None:
                gaps.append(card["name"])
            cards.append(card)
    if len({c["id"] for c in cards}) != len(cards) or len({a["title"] for a in articles.values()}) != len(cards):
        raise SystemExit("Somebody is in the roster twice")

    lines = ",\n".join("  " + json.dumps(c, ensure_ascii=False) for c in cards)
    (OUT / "wrestlers.json").write_text(f"[\n{lines}\n]\n", encoding="utf-8", newline="\n")
    report = [
        "# Ring Clash cards", "",
        f"{len(cards)} wrestlers, from English Wikipedia (CC BY-SA 4.0) as of {raw['fetched']}. Written by `scripts/data/build_wrestlers.py`.", "",
        f"- No billed weight in the article, so a dash on the card: {', '.join(gaps) or 'nobody'}.",
        "- World titles are the WWE, World Heavyweight (both versions), Universal, Women's, Divas and Women's World championships. WCW and ECW world titles are not counted.",
        "- United States titles include reigns from before WWE owned the championship.",
        "- Days count to the day of the download for current champions.", "",
        "## Championship lists", "", "| Article | Revision |", "| --- | --- |",
        *(f"| {p['title']} | {p['revision']} |" for p in raw["lists"]), "",
        "## Wrestlers", "", "| Name | Article | Revision |", "| --- | --- | --- |",
        *(f"| {n} | {articles[a]['title']} | {articles[a]['revision']} |" for n, a in csv.reader(ROSTER.open(encoding="utf-8", newline="")) if a != "article"), "",
    ]
    (OUT / "wrestlers_report.md").write_text("\n".join(report), encoding="utf-8", newline="\n")
    print(f"{len(cards)} wrestlers, {len(gaps)} without a weight")


if __name__ == "__main__":
    main()
