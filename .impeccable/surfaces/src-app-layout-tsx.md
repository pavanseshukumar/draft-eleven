---
version: 1
slug: "src-app-layout-tsx"
primary_target: "src/app/layout.tsx"
related_targets: []
---

# Gully Club: the whole app

- Scope: every screen. Sign in, choose a game, set up, lobby, the three games, results, history, account.
- Mode: operate. Audience: two to six friends on phones, one shared phone or one each.
- Job: get friends in, know whose turn it is, finish a match, look back at it.
- Constraints: mobile first, one-handed; calm, modern, minimal (the user's words); no invented logos or photos.

## Direction contract

- **THESIS:** One soft colour fills the screen and belongs to whoever is playing now; when the turn passes, the whole screen changes to their colour. It refuses the category default of dark stadium panels, badges and dashboards of cards.
- **OWN-WORLD:** Six pairs of flat tint and deep ink of the same hue (blue, peach, green, lilac, butter, rose). Onest throughout. A white sheet with 28px top corners sits on the tint; rows of name and small print end in one tinted number chip; a rounded bar in the deep ink floats at the bottom.
- **STORY:** You see whose turn it is from across the room, read one big fact (the season, the card, the grid), tap a row, and pass it on.
- **FIRST VIEWPORT:** 390x844. "Your turn, Ben" at 17px with a white clock pill opposite; team name 18px above the season at 76px/600; white Reroll pill beside it; the sheet begins near 210px with player rows 76px high, chips 76x52; ink bar at the bottom with "4 of 11 picked", rating and eleven segments.
- **FORM:** Soft colour, picked by the user from the calmer round, grounded candidate 2 of 3, seed:1e4c0298b5e24500. Signature interaction: the tint, ink and chips cross-fade together in 250ms when the turn changes.
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
