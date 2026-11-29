# HUD: Custom Cards — design

Status: APPROVED (Ian, 2026-11-28). Built and connected 2026-11-28.
Follows Noti's "Necrotic Wall custom hazard card" handoff in the HUD Comms thread.

## Decisions from Ian (2026-11-28)

- Custom cards live in **one Notion database**. Each row is a card, and its page body holds the
  card text.
- The HUD shows them in **their own Cards panel** (key 9).
- **Noti sets up the Notion side**: she creates the database and moves existing cards into it.
  Clyde builds the HUD side once the database exists.

## The problem

Homebrew content keeps coming: hazards (the Necrotic Wall), items, NPCs, monsters and
situations. Today each lives as prose under a heading on a different page (Mystery Spine, the
Combat, Rewards and NPC & Social toolkits). The kinds need different fields, and nothing lists
them, so neither Ian at the table nor the HUD can find them in one place.

## Proposed database: "Brackenwall — Custom Cards" (Noti creates, under DM Headquarters)

| Property | Type | Meaning |
| --- | --- | --- |
| Name | title | Card name, e.g. "Necrotic Wall" |
| Kind | select | Hazard, Item, NPC, Monster, Situation, Spell, Other |
| Status | select | Proposed, Approved, Retired. Only Ian approves. |
| Tested at table | checkbox | Has it been used in play yet? |
| Summary | text | One line for the list view |
| Tags | multi-select | Free tags, e.g. "ritual", "warehouse", "undead" |
| AC, HP, CR, DC | number | Optional; filled only where they fit the kind |
| Rarity | select | Optional, for items |

- **The card text is the row's page body**, written as Noti writes it today (paragraphs,
  bullets, tables). Kind-specific rules go in the body, so a new kind needs no schema change.
- **One home per card.** When Noti moves a card in, the old location keeps a link to the card
  instead of a second copy, so the two cannot drift apart.
- **First card:** the Necrotic Wall (Kind Hazard, Status Approved, Tested at table unchecked).
  Whether to move the toolkits' ready items, reskins and situations is Noti's and Ian's call;
  the HUD works with any number of cards.

## HUD: Cards panel (key 9)

- **Kind chips** with counts (All, Hazard, Item, …), a search box over name, summary, tags and
  text, and a "show retired" toggle (retired cards are hidden by default).
- **Each card:** name, kind, status badge (Proposed amber, Approved green), an "untested" marker,
  and a stat line from whichever of AC/HP/CR/DC/Rarity are set. Then the summary and tags, the
  full card text, and a link to Notion.
- **Writes nothing.** Opening a card records nothing.
- **Data:** part of the snapshot and of Refresh. One query reads every row. A card's text is
  re-fetched only when that card changed since the last load, so Refresh stays fast as cards
  accumulate.
- If the database is missing or unreadable, the panel says so; the other panels are unaffected.

## Non-goals

No editing cards from the HUD. No linking cards to encounters or buildings (tags cover it for
now). No player-facing version. No automatic import from the toolkit pages.

## Needs from others

- **Noti:** create the database with the properties above (or tell us what she would change),
  share it with the "brackenwall" integration, move the Necrotic Wall in, and post the database
  link in the HUD thread.
- **Ian:** approve this design.

## Build outline (after the database exists)

1. `lib/cards.js`: row to card (kind, status, stat line, search text), plus filters. Tested
   with fakes.
2. Cards in `buildSnapshot` and Refresh, re-fetching text only for changed cards.
3. `ui-cards.js` panel. Checked in Chrome, then a Comms note to Noti.

## Verified (2026-11-28)

- Noti created the database (`d32fe8ecae8f829f8851016226970702`, data source
  `3cdfe8ec-ae8f-837b-a528-07ea34427876`) with the agreed properties. The Necrotic Wall is the
  first card.
- The "brackenwall" integration reads the rows and the card body. The snapshot script reported
  1 card, text fetched for 1, 0 unreadable.
- In Windows Chrome on Jupiter (served from localhost), a live Refresh loads the card, and the
  panel shows it as Hazard, Approved, untested, DC 14, with its full text. No console errors.
- 85 unit tests pass. Not yet tested: Callisto.
