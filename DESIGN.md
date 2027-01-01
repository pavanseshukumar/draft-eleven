---
name: Gully Club
description: Cricket games to play with friends, where the top of the screen belongs to whoever is playing.
colors:
  blue-tint: "#dcebfa"
  blue-ink: "#12355b"
  blue-bright: "#a9d3fb"
  blue-mark: "#3b82c4"
  peach-tint: "#fbe3d6"
  peach-ink: "#6b2b12"
  peach-bright: "#f9c2a5"
  peach-mark: "#d06a35"
  green-tint: "#ddf0e1"
  green-ink: "#17482b"
  green-bright: "#a4ddb4"
  green-mark: "#388e54"
  lilac-tint: "#e9e3fa"
  lilac-ink: "#3d2a78"
  lilac-bright: "#cabbf7"
  lilac-mark: "#7c63d1"
  butter-tint: "#faefc4"
  butter-ink: "#574300"
  butter-bright: "#f0d468"
  butter-mark: "#a98207"
  rose-tint: "#fbdfea"
  rose-ink: "#6e1840"
  rose-bright: "#f6b3ce"
  rose-mark: "#cc4a81"
  sheet: "#ffffff"
  bad: "#b3261e"
typography:
  figure:
    fontFamily: "Onest, ui-sans-serif, system-ui, sans-serif"
    fontSize: "4.75rem"
    fontWeight: 600
    lineHeight: 1.05
    letterSpacing: "-0.04em"
  headline:
    fontFamily: "Onest, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(1.875rem, 10vw, 2.5rem)"
    fontWeight: 600
    lineHeight: 1.08
  subhead:
    fontFamily: "Onest, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 600
    lineHeight: 1.2
  title:
    fontFamily: "Onest, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.3125rem"
    fontWeight: 600
    lineHeight: 1.3
  row:
    fontFamily: "Onest, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.09375rem"
    fontWeight: 600
    lineHeight: 1.35
  body:
    fontFamily: "Onest, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  small:
    fontFamily: "Onest, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.90625rem"
    fontWeight: 400
    lineHeight: 1.45
  unit:
    fontFamily: "Onest, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.4
rounded:
  chip: "14px"
  field: "16px"
  sheet: "28px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  gutter: "24px"
  section: "32px"
components:
  button-solid:
    backgroundColor: "{colors.blue-ink}"
    textColor: "{colors.sheet}"
    rounded: "{rounded.pill}"
    padding: "0 20px"
    height: "48px"
  button-white:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.blue-ink}"
    rounded: "{rounded.pill}"
    padding: "0 20px"
    height: "48px"
  button-danger:
    backgroundColor: "{colors.bad}"
    textColor: "{colors.sheet}"
    rounded: "{rounded.pill}"
    padding: "0 20px"
    height: "48px"
  chip:
    textColor: "{colors.blue-ink}"
    rounded: "{rounded.chip}"
    height: "52px"
    width: "76px"
  input:
    textColor: "{colors.blue-ink}"
    rounded: "{rounded.field}"
    padding: "0 16px"
    height: "52px"
  dock:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.blue-ink}"
    height: "64px"
---

# Design System: Gully Club

## Overview

**Creative North Star: "Whose turn is it?"**

One soft colour fills the top section, which everyone shares, and belongs to whoever is playing now. When the turn passes, it changes to the next player's colour. The rest of the screen is the player's own and keeps their colour all match, or the app's blue on a shared phone. People can tell whose go it is before they read a word, and nothing they are reading or tapping changes under them.

Everything else stays quiet: one typeface, flat colour, and a white sheet of rows. Each screen puts one big fact on the colour (the season, the card, the question), then how the match stands, and the details on white below it.

**Key Characteristics:**
- Six players, six pairs of pale tint and deep ink of the same hue.
- One big fact on the tint; rows on the white sheet.
- Nothing floats over the content. What there is to do now sits in the page, or in a slim dock at the bottom.
- Phones first: 390px is the design width and 320px has to work.

## Colors

Six pale tints, each with an ink of the same hue dark enough to be text, or a button.

### Primary
The primary colour is set with `data-side="0"` to `"5"` on any element. Everything inside follows. In a match the top section has the current player's (`side` on `Screen`), and the sheet, dock and dialogs have the viewer's (`base`). Order: Blue, Peach, Green, Lilac, Butter, Rose. Blue is also the colour of every screen outside a match.
- **Tint:** the top section, and a player's initial.
- **Ink:** text, the main button, the winning chip.
- **Bright:** accents on ink, and pressed tiles.
- **Mark:** the small dot that identifies a player on white. Never text.

### Neutral
Derived from the pair, so nothing on screen is plain grey.
- **Sheet** (#ffffff): the surface for lists and forms.
- **Mist** (52% tint, in white): chips, fields, soft buttons.
- **Quiet** (76% ink, in tint): small print. At least 4.6:1 on white, mist and tint for all six.
- **Line** (13% ink, in white): dividers.

### Status
- **Bad** (#b3261e): errors, and buttons that end or delete something. Always with words.

### Named Rules
**The Turn Rule.** The top section's colour says whose turn it is, and nothing else on the screen changes with it. Never use a player's colour for decoration. The one exception is before a match, when nobody has a turn: each game has a colour of its own on the home page, in the lists of games and on its setup page.
**The Named Colour Rule.** A colour never stands alone: the player's name, or a cross or nought, is always beside it.

## Typography

**Font:** Onest, for everything. Hierarchy comes from size and two weights, 400 and 600, with 500 for labels.

### Hierarchy
- **Figure** (600, 4.75rem, -0.04em): the season or country just rolled. Nothing else.
- **Headline** (600, 1.875 to 2.5rem): the one fact or question on the tint.
- **Subhead** (600, 1.75rem): a longer sentence on the tint, and called numbers.
- **Title** (600, 1.3125rem): sections on the sheet, and sheet titles.
- **Row** (600, 1.09375rem): names in lists.
- **Body** (400, 1rem) and **Small** (400, 0.90625rem): text and small print.
- **Unit** (400, 0.8125rem): the word under a number. Player names inside the Noughts & Crosses grid go down to 0.75rem on phones, so long surnames fit; nothing else is smaller.

### Named Rules
**The Column Rule.** Use tabular numerals (`tnum`) only where numbers line up in a column or change in place, such as the clock. Elsewhere they leave gaps around a 1.

## Layout

A single column, at most 64rem wide with 24px gutters. The header sits on the tint; the sheet fills the rest. Rows are 76px high. From 1024px, lists become two columns or gain an aside; nothing else is rearranged. The dock is as wide as the screen, 64px high plus the safe area, and has its own place at the end of the page, so no page has to leave room for it.

## Elevation & Depth

Flat. Depth comes from white on tint and ink on white.

**Shadow Vocabulary**
- **Reactions** (`0 10px 28px -10px rgb(0 0 0 / 0.45)`): the open row of emoji.
- **Toast** (`0 8px 24px -8px rgb(0 0 0 / 0.35)`): short messages.

Dialogs dim what is behind them with 35% ink and have no shadow.

## Shapes

Generous, consistent corners: 28px on sheets and dialogs, 16px on fields and tiles, 14px on chips, and full pills for buttons. No borders on containers; a 1px line only separates rows of figures.

## Components

### Buttons
Full pills, 48px high, and 44px round for icons. Solid ink for the next thing to do, white on the tint, mist on the sheet, red for ending or deleting. They shrink to 98% when pressed, and fade to 45% when disabled. Focus is a 2.5px ink outline, 2px away.

### Rows
Name in Row, small print in Quiet, and one number chip at the end. A tappable row highlights 12px past its text on each side.

### Chips
76 by 52px, a number over its unit. Mist normally, ink for the winner, a player's tint when it stands for a side.

### Inputs
52px high on mist, no border until focus, then an ink border on white. Text is at least 16px so iPhones don't zoom. Errors use a red border and a sentence below.

### Navigation
Three tabs in the dock: Play, History, Account. The current one is filled with tint. From 768px they become pills at the top of the page. During a match there are no tabs, and leaving is behind the menu button.

### Dock
For a match action that has to be in reach of a thumb: bidding, buzzing, the next round, confirming an XI. White, with a line above it, edge to edge. It is there only for someone who has something to do, or in games where everyone plays at once, where it says what they are waiting for. Everything else (Start, Join, Resume, Roll, Pass in Noughts & Crosses) is a button in the page.

### How the match stands
The last row of the top section: the round and everyone's points, squares held, the highest bid, or how full your XI is (which opens every XI). The reaction button is at its end.

### Tiles
Places in an XI and the players of a roll are mist tiles, two across on phones, three or four on wider screens, 6px apart. All eleven places fit one phone screen without scrolling; a filled place turns tint. In an auction the bench follows in tiles of its own, and your tiles can be dragged (after a short hold on a phone) or tapped: places the player can go to get a dashed ink outline, and the rest fade. A player tile has three short lines: name, role, and the one figure they are known by. Long first names shorten to an initial.

### Games
Each game has a picture drawn from how it is played (the snake of picks, a gavel, an unknown face, two cards, a grid, a fanned hand, a shirt, a ring) in `game-art.tsx`, on its own colour. The home page shows them as tiles: two across on a phone, four from 768px. Lists of games start each row with the same picture. A new game needs a picture and a colour that no other game has.

### Hand of cards
In Card Clash a hand is a fan: one card in front with its numbers, and the edges of three more on each side in red, orange, yellow, green, blue and purple. These colours tell cards apart and belong to no player. The front card follows a finger while the next one rises; let go, and it flies off and slides in behind (0.48s). Arrows, the edges and the list of names under the fan do the same. With reduced motion the cards change places at once.

While cards are chosen, the top section has the leader's colour. A dot in the scores becomes a tick when that player's card is down. Once yours is, "On the table" shows a place for everyone: a dashed outline while they choose, their ink when they have played. A hand with no cards left is an outline of a fan and a sentence, never a blank.

When every card is down they turn over one by one, worst first, within 2.4 seconds. Only then do the headline, the scores and the colour say who won. Under them are your hand and the rounds so far.

Ring Clash looks the same. Its cards have only a name on top of the numbers.

### Shirt
Jersey Number shows the back of a shirt at the end of the top section: white, with the country and the number in the ink of the section. It is the same shirt for every country, with no team colours or badges, and it stays there until the next one.

### The toss
Before the first turn, the app's colour covers the screen and a marker runs down the names, slows and lands on whoever starts. Then the screen takes their colour. It goes by the server's time, so every phone shows the same thing at once, and the clock waits for it. Names are in alphabetical order, because the playing order would give it away.

### Side by side
A finished draft puts the teams in columns, each in its own colour, with the places level across. The best rating at each place is on ink. More than two teams slide sideways on a phone. The order of picks opens in a sheet.

### Player colours
Twelve, numbered 0 to 11 in `COLORS` and `data-side`. Players choose one in the lobby or the setup page, and no two in a match share one. Inside a match `SideColors` turns a side into its colour.

### How to play
Every game has a page of rules, `/rules/<game>`, in its own colour: numbered steps, and what changes in a party. It opens from the top section of the setup page and of the lobby, and Back returns to the page as it was left. During a match the rules stay in the menu, where the clock is still in view.

### Match menu
The same in every game. The ways out come first, in one row: leaving or finishing later, and ending the match. The rules are under them.

### Reactions
A round white button at the end of the top section, or beside Leave in the lobby, opens one row of six emoji, which stays open until a tap elsewhere. A reaction rises at the bottom left as a pill in the sender's ink, always with their name, for 2.6 seconds. A person's next one replaces their last. They never cover the turn or the clock.

### Sounds
Short and quiet, and never the only signal. Everyone hears the buzzer, the hammer, bids, clues and results; only the player it concerns hears their turn and the last five seconds of it. In an auction everyone hears the last three.

### Room code
Five white boxes with one invisible field over them, so typing, pasting and deleting work as usual.

### The ball
A cricket ball spins wherever something is on its way: a roll, a room opening, a match starting. A pick fills the space under the turn row for three quarters of a second, and taps pass through it.

### Moving between views
New content fades in over 0.28s; a rolled name rises into place over 0.32s. The header keeps one height through a roll, so the sheet never jumps. Waiting is drawn as the shape of what is coming, never a blank.

### Clock
A white pill beside the turn, with tabular numerals. From 10 seconds it turns red for everyone, and blinks for the player whose turn it is. With reduced motion it stays red and still. It stands still for a moment when a turn begins and while a roll is on its way or being shown. In a draft, a pause button sits next to it; pausing replaces the players on offer with who paused and one Resume button, on every phone.

### What stays on screen
During a game the turn and clock stay at the top, with the search and filters under them, while the list scrolls. Taps answer at once: the roll starts spinning and a pick shows before the server replies. If the server refuses, the move is taken back with a message.

### Sheets
During a timed turn the clock is in the sheet too, beside the close button. The title and close button stay put; only the content under them scrolls, inside the rounded corners. Rise from the bottom on phones and sit in the middle on larger screens. A sheet with a text field opens from the top, clear of the keyboard.

### The Handover (signature)
- The tint, ink, bright and mark of the top section cross-fade together in 250ms, ease-out, when the turn changes.
- On a shared phone the next player's colour covers the screen with their name until they take it.
- With reduced motion, colours change at once and rolls don't spin.

## Do's and Don'ts

### Do:
- **Do** set `data-side` and use `bg-tint`, `text-ink`, `bg-mist`, `text-quiet`, and never a fixed hue.
- **Do** put one fact on the tint and everything else on the sheet.
- **Do** allow for a name of 24 characters on a 320px screen.
- **Do** show a missing figure as a dash.

### Don't:
- **Don't** put cards inside the sheet; use rows and space. The game tiles on the home page are the exception.
- **Don't** use team logos, player photos or franchise colours. There are no licences for them.
- **Don't** cover the headline with messages. What just happened is a line at the top of the sheet.
- **Don't** add a second typeface, gradients or glass effects.
