# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Groups of two to six friends who follow cricket. They play against each other either in one room, passing a single phone round, or apart, each on their own phone while on a call or in a group chat. Phones come first; laptops are secondary.

## Product Purpose

Gully Club lets friends compete on what they know about cricket history. It works when someone can sign in, start a match and get friends into it within a minute, and when a finished match is worth looking back at.

## Positioning

Every team, player and number comes from real match records. A roll gives a real franchise and season (or a country), and you can only pick someone who actually played for it.

## Operating Context

- Matches are played in the evening, often with a match on TV, or on a call with friends who join by link.
- Pass & Play: one phone goes round the group, so the screen must make it obvious whose turn it is.
- Party: a room with a 5-letter code. Everyone sees rolls and picks live, and turns are timed.

## Capabilities and Constraints

- Eight versus games: Draft XI (2 to 6 players), Auction Room (2 to 6, party only), Who Am I? (2 to 6, party only), Trump Cards (2 to 4), Noughts & Crosses (2), Card Clash (2 to 6), Jersey Number (2 to 6, party only, ODI and T20) and Ring Clash (2 to 6, wrestlers instead of cricketers, no format).
- Four formats: IPL (franchise and season), ODI, Test and T20 (country, whole career).
- Everyone signs in before playing, with Google or with email and password.
- Match history belongs to the account and follows it across devices.
- Sign-in, party rooms and history use Firebase (Authentication and Realtime Database) on the free plan.
- The solo draft and the My XI page have been removed.
- Terms: roll, reroll, pick, skip, XI, team rating, room code.

## Brand Commitments

The name is Gully Club. No other identity is fixed; the user asked for a complete redesign.

## Evidence on Hand

- Real datasets in `data/processed/`. Match data from Cricsheet (ODC-By 1.0) and some career totals from Wikipedia (CC BY-SA 4.0) must stay credited in the app.
- There are no licensed player photos, team logos or testimonials, and none may be invented. Gully Club is not affiliated with the IPL, BCCI or any franchise.

## Product Principles

1. Whose turn it is and what to do next are never in doubt.
2. Getting friends in is the shortest path in the app.
3. Real records only. A gap is shown as a gap.
4. Nothing is on screen that does not help someone play or look back.

## Accessibility & Inclusion

Playable one-handed on a small phone, by keyboard and by screen reader. Team colours are never the only signal.
