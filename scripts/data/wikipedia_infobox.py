"""Read career totals out of the wikitext of a cricketer's infobox."""

from __future__ import annotations

import json
import pathlib
import re

FORMAT_COLUMNS = {
    "test": {"test", "tests", "test cricket"},
    "odi": {"odi", "odis", "one day international", "one-day international"},
    "t20": {"t20i", "t20is", "twenty20 international", "t20 international"},
}
YEAR_FIELDS = {
    "test": ("testdebutyear", "lasttestyear"),
    "odi": ("odidebutyear", "lastodiyear"),
    "t20": ("t20idebutyear", "lastt20iyear"),
}


def load_infoboxes(raw: pathlib.Path) -> dict[str, dict]:
    """Articles by Cricinfo ID. Stops rather than quietly building short careers without them."""
    path = raw / "wikipedia" / "infoboxes.json"
    if not path.exists():
        raise SystemExit(f"{path} is missing. Run: python -I scripts/data/fetch_wikipedia.py")
    return json.loads(path.read_text(encoding="utf-8"))


def article_for(person: dict[str, str], infoboxes: dict[str, dict]) -> dict | None:
    """The article of someone in the Cricsheet people register."""
    ids = (person.get(k) for k in ("key_cricinfo", "key_cricinfo_2", "key_cricinfo_3"))
    return next((infoboxes[i] for i in ids if i and i in infoboxes), None)


def article_name(page: dict | None) -> str | None:
    """The article title as a name, without "(cricketer, born 1980)"."""
    return re.sub(r"\s*\(.*\)$", "", page["title"]) if page else None


def clean(value: str) -> str:
    """Plain text of a parameter: no comments, references, links or formatting."""
    v = re.sub(r"<!--.*?-->", "", value, flags=re.S)
    v = re.sub(r"<ref[^>]*/>", "", v)
    v = re.sub(r"<ref.*?</ref>", "", v, flags=re.S)
    v = re.sub(r"\{\{\s*(?:not ?out|\*)\s*\}\}", "*", v, flags=re.I)
    v = re.sub(r"\{\{\s*(?:nowrap|abbr|tooltip|small|nobr|formatnum:?)\s*\|\s*([^|{}]*)[^{}]*\}\}", r"\1", v, flags=re.I)
    v = re.sub(r"\{\{[^{}]*\}\}", "", v)
    v = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", v)
    v = re.sub(r"<[^>]+>", "", v)
    v = v.replace("&nbsp;", " ").replace("&ast;", "*").replace("&ndash;", "–").replace("'''", "").replace("''", "")
    return re.sub(r"\s+", " ", v).strip()


def parse_infobox(text: str) -> dict[str, str] | None:
    """Parameters of the cricketer infobox, names in lower case without spaces or underscores."""
    text = re.sub(r"<!--.*?-->", "", text, flags=re.S)
    text = re.sub(r"<ref[^>]*/>", "", text)
    text = re.sub(r"<ref.*?</ref>", "", text, flags=re.S)
    start = re.search(r"\{\{\s*infobox cricket(?:er| biography)", text, flags=re.I)
    if not start:
        return None
    depth, parts, piece, i = 0, [], [], start.start()
    while i < len(text):
        two = text[i : i + 2]
        if two in ("{{", "[["):
            depth += 1
            piece.append(two)
            i += 2
        elif two in ("}}", "]]"):
            depth -= 1
            i += 2
            if depth == 0:
                break
            piece.append(two)
        elif text[i] == "|" and depth == 1:
            parts.append("".join(piece))
            piece = []
            i += 1
        else:
            piece.append(text[i])
            i += 1
    parts.append("".join(piece))
    params: dict[str, str] = {}
    for part in parts[1:]:
        name, eq, value = part.partition("=")
        value = clean(value) if eq else ""
        if value:
            params[re.sub(r"[\s_]", "", name).lower()] = value
    return params


def whole(value: str | None) -> int | None:
    """"15,921" to 15921. A dash is None."""
    digits = re.fullmatch(r"\s*(\d[\d,. ]*)\+?\s*", value or "")
    return int(re.sub(r"\D", "", digits.group(1))) if digits else None


def decimal(value: str | None) -> float | None:
    m = re.fullmatch(r"\s*(\d+(?:\.\d+)?)\s*", (value or "").replace(",", ""))
    return float(m.group(1)) if m else None


def pair(value: str | None) -> tuple[int, int] | None:
    """"51/68" or "115/–"."""
    m = re.fullmatch(r"\s*([\d,]+|[–—-])\s*/\s*([\d,]+|[–—-])\s*", value or "")
    return (whole(m.group(1)) or 0, whole(m.group(2)) or 0) if m else None


def career(params: dict[str, str], fmt: str) -> dict | None:
    """Career totals in one format, or None when the infobox lacks a number the game shows."""
    column = next((n for n in range(1, 7) if params.get(f"column{n}", "").lower() in FORMAT_COLUMNS[fmt]), None)
    if column is None:
        return None
    get = lambda *names: next((params[f"{n}{column}"] for n in names if f"{n}{column}" in params), None)  # noqa: E731
    matches, runs = whole(get("matches")), whole(get("runs"))
    centuries, catches = pair(get("100s/50s", "100s50s")), pair(get("catches/stumpings", "catchesstumpings"))
    top = re.fullmatch(r"\s*(\d+)\s*(\*?)\s*", get("topscore") or "")
    if not matches or runs is None or not centuries or not catches or (runs and not top):
        return None
    average = decimal(get("batavg"))
    if runs and average is None and runs > 50:
        return None

    balls, wickets = whole(get("deliveries")) or 0, whole(get("wickets")) or 0
    bowl_average = decimal(get("bowlavg"))
    best = re.fullmatch(r"\s*(\d+)\s*/\s*(\d+)\s*", get("bestbowling") or "")
    if wickets and (not balls or bowl_average is None or not best):
        return None
    years = [whole(params.get(f)) for f in YEAR_FIELDS[fmt]]
    return {
        "matches": matches, "runs": runs, "average": average, "hundreds": centuries[0], "fifties": centuries[1],
        "highScore": int(top.group(1)) if top else None, "notOut": bool(top and top.group(2)),
        "balls": balls, "wickets": wickets, "bowlAverage": bowl_average if wickets else None,
        "fiveFor": whole(get("fivefor", "fivewickets")) or 0,
        "best": f"{best.group(1)}/{best.group(2)}" if wickets and best else None,
        "catches": catches[0], "stumpings": catches[1],
        "from": years[0], "to": years[1],
    }
