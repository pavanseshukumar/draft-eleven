# Data

| Folder | Contents | Committed |
| --- | --- | --- |
| `raw/` | Downloads from Cricsheet and Wikidata (`npm run data:fetch`) | No |
| `enrichment/` | Maintainer-curated CSVs that fill gaps the sources leave | Yes |
| `processed/` | `ipl_dataset.json`, `odi_dataset.json`, `test_dataset.json` and `t20_dataset.json` used by the app, `validation_report.md`, `international_report.md`; `shirt_numbers.json`; `wrestlers.json` and `wrestlers_report.md` | yes |
| `demo/` | Fictional demo dataset (`meta.kind = "demo"`, seasons 2101–2104, "Demo …" franchises) | Yes |

## Sources and licences

- **Cricsheet** (https://cricsheet.org): ball-by-ball IPL and men's international match data and the people register. Made available under the Open Data Commons Attribution License (ODC-By 1.0). Match statistics come from this data, except the career totals below. Attribution is shown on the `/data` page.
- **Wikidata** (https://www.wikidata.org): full names and some bowling styles, matched by Cricinfo ID. CC0.
- **Wikipedia** (https://en.wikipedia.org): career totals from cricketers' infoboxes, found by Cricinfo ID through Wikidata. CC BY-SA 4.0. Used in the ODI, Test and T20 datasets only where the infobox counts more matches than Cricsheet and does not contradict it. The article title and revision are stored with each record, and the ball-by-ball record is kept beside it under `recorded`. Players with two countries keep their Cricsheet figures.
- **Wikipedia**, again under CC BY-SA 4.0, for Jersey Number and Ring Clash: shirt numbers from the same infoboxes, and championship lists and wrestlers' articles. `enrichment/wrestlers.csv` chooses the wrestlers. Sources, revisions and what counts are in `processed/wrestlers_report.md`. A number or weight the article doesn't give is left out.
- **`enrichment/*.csv`**: bowling types (338 rows), overseas overrides (24 rows) and keeper overrides (none yet). Every row is tagged `source=maintainer-curated` and `verification=unverified`. `international_bowling_types.csv` (338 rows) is tagged `source=ai-curated`: an AI model filled in pace or spin from general knowledge. These rows need review against a primary source before they can be treated as verified.

## Known gaps (see `processed/validation_report.md`)

- Bowling type is unknown for some players. They cannot fill the Fast or Spinner slots, but the generic Bowler slot still accepts them.
- Overseas status comes from men's Test/ODI/T20I appearances in Cricsheet. Players with no internationals there are treated as uncapped (not overseas) unless an override says otherwise. Cricsheet has no Afghanistan international data, which is why the overrides exist.
- Super overs and substitute fielders are excluded. Season = calendar year of the first match.

No statistic is invented. A team-season with no data is not offered by ROLL.
