"""National sides and formats for the international draft modes.

A country is one draftable team per format. There is no season: each player has a
single record per country, covering every match they played for it in that format.

Colours are neutral identity colours used for UI accents only.
"""

# Team name as recorded by Cricsheet -> identity.
COUNTRIES = {
    "India": {"id": "ind", "short": "IND", "primary": "#1F6FD1", "secondary": "#F28C28"},
    "Australia": {"id": "aus", "short": "AUS", "primary": "#D9A514", "secondary": "#1B6B45"},
    "England": {"id": "eng", "short": "ENG", "primary": "#2B4C9B", "secondary": "#D3313A"},
    "Pakistan": {"id": "pak", "short": "PAK", "primary": "#1C7A46", "secondary": "#E8E4D0"},
    "South Africa": {"id": "sa", "short": "SA", "primary": "#1E7F5C", "secondary": "#EDB23A"},
    "New Zealand": {"id": "nz", "short": "NZ", "primary": "#3A424C", "secondary": "#BFC5CC"},
    "Sri Lanka": {"id": "sl", "short": "SL", "primary": "#24409A", "secondary": "#EDB23A"},
    "West Indies": {"id": "wi", "short": "WI", "primary": "#8A1F3D", "secondary": "#EDB23A"},
    "Bangladesh": {"id": "ban", "short": "BAN", "primary": "#12734F", "secondary": "#D3313A"},
    "Zimbabwe": {"id": "zim", "short": "ZIM", "primary": "#C8372D", "secondary": "#EDB23A"},
    "Ireland": {"id": "ire", "short": "IRE", "primary": "#2E9E5B", "secondary": "#F28C28"},
}

# min_matches: appearances for a country before a player joins its pool.
FORMATS = {
    "odi": {"zip": "odis_male_json.zip", "label": "ODI", "min_matches": 10, "exclude": set()},
    # Ireland have played too few Tests to field a pool.
    "test": {"zip": "tests_male_json.zip", "label": "Test", "min_matches": 5, "exclude": {"Ireland"}},
    "t20": {"zip": "t20s_male_json.zip", "label": "T20I", "min_matches": 10, "exclude": set()},
}

# There is no year in these modes; every record uses this season number.
CAREER_SEASON = 0


def countries_for(fmt: str) -> dict[str, dict]:
    return {name: c for name, c in COUNTRIES.items() if name not in FORMATS[fmt]["exclude"]}
