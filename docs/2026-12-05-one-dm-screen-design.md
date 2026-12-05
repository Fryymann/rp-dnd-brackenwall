# One DM screen: the atlas, the tracker and the HUD together

Status: **draft for Ian, 2026-12-05. Not approved. Nothing here is built.**
Author: Wren. Atlas work would be C-Two's; the app and HUD work is Wren's.

## The problem

Ian now runs a session from three windows and bounces between them:

| Window | What it is | How it runs |
| --- | --- | --- |
| Tracker and party map | `app/`, the discoveries ticks, the party marker, the player window | A service on Callisto, `http://127.0.0.1:4850` |
| Interactive atlas | `assets/Working/A-v4-interactive-map.html`, DM-only map with places, routes and the Possible encounters layer | One static HTML file opened from disk. It makes no network calls. |
| DM HUD | `hud/index.html`, story pages, encounters, rules and bestiary, wild shape, damage, the clock | Opened from disk. It pulls from Notion and writes the clock and damage back to Notion from the browser, using a token kept in that Chrome's local storage. |

What Ian wants: the atlas is where he works. He clicks a building and asks for the possible
encounters there, with the stat blocks for them, matched to that zone. The player window stays
a separate window, because it goes on the second monitor and must carry no DM data.

## What exists today (checked 2026-12-05)

- The atlas already shows Possible encounters per building (restored in `77b4cb3`). It reads the
  encounter cards from `hud/data/snapshot.js` when it is built. 24 cards: 12 tied to a building,
  12 roaming (they have a roll).
- **The encounter cards do not name creatures.** A card has a hook, a situation, approaches and
  outcomes as free text, plus its building. There is no field that says "this uses a Dock Thug".
- Stat blocks exist in the HUD's Bestiary (Open5e, 331 entries, from Notion). Whether NPCs have
  stat blocks anywhere is **not known**; the HUD holds 18 NPC cards, which are story text.
- The atlas has its own movable party marker for routes. The app has a separate party marker for
  the player window. **They are two different markers.**

## Proposed shape, in stages

**Stage 1. One address (small).** The app serves the atlas at `/atlas` and the HUD at `/hud`, with
the same top bar on every page: Atlas, Discoveries, Party map, HUD, Open player window. One
bookmark. They are still separate pages.
- Cost: the HUD's Notion token lives in `file://` local storage. On a new address it must be
  pasted once again. Not a blocker, but Ian should know.
- Safety: these DM pages would be served by the same service as `/player`. That is fine while the
  service listens on Callisto only (it does today). It stops being fine the day a tablet or the
  LAN can reach it. Before that day, the player view needs its own port or a login.

**Stage 2. The atlas becomes the main screen.**
- One party marker. Clicking the atlas moves the party, and the player window follows.
- The current layer and its discoveries open in a side panel on the atlas, so ticking things does
  not mean leaving the map.
- The place panel gets the Possible encounters it has now, plus an inline Bestiary search box so a
  stat block opens without leaving the atlas.

**Stage 3. Encounters with stat blocks, matched to the zone.** Needs a decision on the creature
data (below). Until then it cannot be built honestly.

## Decisions I need

1. **When.** I recommend leaving the three windows as they are for tonight's session and doing
   Stage 1 right after. Everything you will use tonight has been watched working. If you want
   Stage 1 first anyway, I can do it, but you would be the first to test it at the table.
2. **Where do the creatures for an encounter come from?** Options:
   - **A. Noti adds a Creatures relation to each encounter card**, pointing at Bestiary entries
     (and NPCs, if they get stat blocks). Notion stays canon. My recommendation.
   - B. Ian picks them in the app, stored locally. Fast, but the repo then holds something Notion
     doesn't.
   - C. Match creature names against the card text. I advise against it: it fails silently and a
     wrong stat block looks right.
3. **What is a "zone"?** The HUD has hand-written investigation zones (not canon). The Building
   Index may have its own zone field. I have not seen which one Ian means.
4. **NPC stat blocks:** where should they live? Noti's call.
5. **HUD write features** (clock, damage) stay in the HUD for now. Moving the token to the server
   is a separate decision.

## Not changing

- The player window and the one picture it serves.
- Notion as canon. Nothing in the repo becomes a second source.
