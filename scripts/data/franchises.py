"""Franchise identity mapping.

Cricsheet records the team name as it was used in each match. Some franchises
were renamed (e.g. Delhi Daredevils -> Delhi Capitals). We map every historical
name to a stable franchise id. Distinct franchises are never merged: Deccan
Chargers and Sunrisers Hyderabad are separate franchises, as are Gujarat Lions
and Gujarat Titans.

Colours are neutral identity colours used for UI accents only; no logos or
trademarked artwork are shipped with Gully Club.
"""

FRANCHISES = {
    "csk": {"short": "CSK", "primary": "#F2C41B", "secondary": "#1D4F91"},
    "mi": {"short": "MI", "primary": "#1F5FAD", "secondary": "#C9A44C"},
    "kkr": {"short": "KKR", "primary": "#4A2D73", "secondary": "#B9A04A"},
    "rcb": {"short": "RCB", "primary": "#D3313A", "secondary": "#2B2A29"},
    "rr": {"short": "RR", "primary": "#E0479E", "secondary": "#2A4C9C"},
    "srh": {"short": "SRH", "primary": "#EE7429", "secondary": "#1E1E1E"},
    "dc": {"short": "DC", "primary": "#2561AE", "secondary": "#D33A3A"},
    "pbks": {"short": "PBKS", "primary": "#D7343E", "secondary": "#A7A9AC"},
    "dch": {"short": "DCH", "primary": "#3B5E8C", "secondary": "#BFC5CC"},
    "ktk": {"short": "KTK", "primary": "#E8692F", "secondary": "#6A2C7A"},
    "pwi": {"short": "PWI", "primary": "#3E8FD0", "secondary": "#16324F"},
    "rps": {"short": "RPS", "primary": "#6A4A9C", "secondary": "#D84A93"},
    "gl": {"short": "GL", "primary": "#E2622A", "secondary": "#EDB23A"},
    "lsg": {"short": "LSG", "primary": "#2F6FD6", "secondary": "#A72056"},
    "gt": {"short": "GT", "primary": "#2A3550", "secondary": "#B5975A"},
}

NAME_TO_FRANCHISE = {
    "Chennai Super Kings": "csk",
    "Mumbai Indians": "mi",
    "Kolkata Knight Riders": "kkr",
    "Royal Challengers Bangalore": "rcb",
    "Royal Challengers Bengaluru": "rcb",
    "Rajasthan Royals": "rr",
    "Sunrisers Hyderabad": "srh",
    "Delhi Daredevils": "dc",
    "Delhi Capitals": "dc",
    "Kings XI Punjab": "pbks",
    "Punjab Kings": "pbks",
    "Deccan Chargers": "dch",
    "Kochi Tuskers Kerala": "ktk",
    "Pune Warriors": "pwi",
    "Rising Pune Supergiant": "rps",
    "Rising Pune Supergiants": "rps",
    "Gujarat Lions": "gl",
    "Lucknow Super Giants": "lsg",
    "Gujarat Titans": "gt",
}

# Cricsheet's season label for a few early IPL editions spans two years
# ("2007/08" for IPL 2008). Gully Club uses the calendar year the tournament was
# played, taken from the first match date.

# International teams that are not national sides; they never determine nationality.
NON_NATIONAL_TEAMS = {"ICC World XI", "World XI", "Asia XI", "Africa XI"}
HOME_COUNTRY = "India"
