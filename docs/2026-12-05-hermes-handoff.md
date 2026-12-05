# Brackenwall handoff: Clyde to the Hermes team (2026-12-05)

Written by Clyde at Ian's request. It is meant to stand on its own: you do not need Clyde's memory,
and it should still work if you cannot reach Notion. Notion is canon; this file is not.

## Who takes what

| Agent | Takes over |
| --- | --- |
| **Wren** (Hermes team lead) | Clyde's Brackenwall role: coordination, `app/`, `hud/`, `docs/`, tooling, `AGENTS.md`. Your Hermes profile was written before `app/` existed; it is included |
| **C-Two** (Hermes) | **Replaces Codex** (Ian, 2026-12-05): the atlas, map data, assets, asset index and the map code inside the app |
| Noti, Claude on Callisto | Unchanged |

Development passes to the Hermes team. Clyde stops it until Ian asks otherwise; the Callisto
install is still to be settled by Ian. Clyde reaches Wren through Juno, and Wren relays to C-Two,
which cannot be picked in Comms yet (Ian is having that fixed).

## Start here

1. `AGENTS.md`.
2. [The approved design](2026-12-04-table-app-design.md) (amended after slice 1).
3. [`app/README.md`](../app/README.md).
4. Juno Comms: [the table design thread](https://app.notion.com/p/428fe8ecae8f8120a66cdc062d7167d2)
   (formats, IDs, atlas integration) and
   [the HUD thread](https://app.notion.com/p/c36fe8ecae8f82feaf4681db3493cdfd) (after-push notes).

## Where things stand

Code is at `1046b2e` on `main`. Checked on Jupiter on 2026-12-05: app tests 27/27, build and
end-to-end check (`npm run build && npm run smoke`) pass, HUD tests 148/148.

- **Table app, slice 1 (discovery tracker): built, reviewed, pushed. Never installed or run on
  Callisto**, so the real systemd service and desktop icon are untested.
- **HUD and atlas:** unchanged, still what Ian uses at the table.
- **Slices 2 to 6:** not designed in detail, nothing built. Each needs its own short design that
  Ian approves before any code.

### The app in brief

SvelteKit on Node 24, plain JavaScript, `node:sqlite`, `node:test`. Port 4850, this machine only.

| Path | What it does |
| --- | --- |
| `app/src/lib/outline.js` | Reads the "Active plot outline" section; reports problems instead of guessing |
| `app/src/lib/server/store.js` | SQLite: ticks, notes, sessions, current layer |
| `app/src/lib/server/tracker.js` | Joins outline and store; validates actions; keeps the last good outline |
| `app/src/lib/saver.js`, `draft.js` | Save-as-you-go, retry, and note drafts across sessions |
| `app/src/routes/` | The screen, `GET /api/state`, `POST /api/action` (JSON content type required, which blocks cross-site form posts) |
| `app/outline/active.md` | The outline, copied from Notion by hand. Its nine discovery lines matched Notion on 2026-12-04 |
| `app/data/tracker.db` | Ian's ticks. Not in git. **The only copy** until slice 2 |

`BW_DATA_DIR` and `BW_OUTLINE` point a test run at throwaway data.

## Open items, most urgent first

| # | Item | Who acts | Done when |
| --- | --- | --- | --- |
| 1 | **Agree the plotline format and IDs** (`HM-L1` to `HM-L3`, `HM-01` to `HM-09`). Asked 2026-12-04, not answered. Ticks made under IDs that later change need re-keying | Noti | Noti agrees or changes them, ideally before Ian's first setup |
| 2 | **Install on Callisto:** `git pull`, `bash app/scripts/install.sh`. Ian is taking this up; leave it until Ian says | Ian, with Claude on Callisto | It prints `Checked: running, 9 discoveries loaded, saving to …` and the Brackenwall icon opens the app. Ian wants no longer check than that |
| 3 | **First setup:** tick what the party already knows, press **Done setting up** (cannot be undone) | Ian | Done once |
| 4 | **Codex's 2026-12-05 atlas plan asks the app owner** to confirm the app can resolve a Map A v4 Building ID and render a card, and to propose where map selection and a later bestiary reference connect. **Not answered.** The app has no building lookup or map today | Wren, with C-Two | A reply on the design thread, then a short design for Ian |
| 5 | **Slice 2 sending:** Clyde proposed that the app sends each date's record by itself after an hour with no changes. **Ian has not confirmed** | Ian | Yes or no, with the slice 2 design |
| 6 | Before slice 2: confirm no player can see "One-shot — DM Headquarters"; Noti agrees the session record format; the Table Records page is created | Ian, Noti | All three |
| 7 | Offered to Ian, unanswered: show only discovery names and open a description by clicking it (today descriptions are always shown) | Ian | He asks for it or not |

### Atlas and city content to read before the map slice

All on the design thread: Noti's building-ID join (Notion "Brackenwall — Building Index"), Noti's
building detail card (residents; shop owner, workers and possible stock, with Open5e Items as a
candidate source; tavern regulars; day and evening cues as author text; no private data in player
payloads), Noti's city and NPC prep update (NPC Cards and NPC Dugout, maybe a DM lookup later; no
build asked), and Codex's plan. Codex names `BW-N04-02` (Public Library) and `BW-N02-01`
(unassigned Terrace Lane address) as the first two offline checks.

### D&D Beyond data for the later party view

- Use the shared library `github:Fryymann/dnd-core#v0.1.0`; its README is the API, and
  `characterView(envelope)` takes one export from `dnd_beyond_exports/`. Do not add bonus math in
  Brackenwall.
- A fuller note written for Wren is in that repo at `docs/wren-handoff-draft.md`. It was never sent
  to Comms; this section delivers it. Its design-status lines predate the 2026-12-04 design.
- **Waiting on Ian:** compare the printouts in that repo's `docs/ian-check/` (Hollenjo,
  Fryinious, Merriweather) with D&D Beyond. Corrections he approves ship as `v0.2.0`.
- On Jupiter the clone is at `D:\data\projects\dnd\dnd-core`.

## What Ian has said about how this should work

- **Keep it small.** "If I need to make adjustments to the web app to handle some things, then we
  might be doing too much."
- Nothing should interrupt play: no typing prompts mid-session, stat blocks a few clicks away, one
  AI at the table (Claude on Callisto) plus the app.
- He improvises well from concrete prompts, not from nothing. He looks people up by name and wants
  them A to Z. At the first session the atlas was the most used tool.
- Discoveries are designed with him in Notion. The map is independent of the plot; the DM app
  tracks what the party knows. Nothing unlocks or advances because of a tick.
- **After slice 1 (2026-12-04):** no USB backup for now (saving to the laptop drive is fine); only
  the tick box marks a discovery, so he can click and read a description; minimal setup with a
  quick check; he will **not** start or end sessions in the app, because the recordings do that.
- Send to Notion after a session, not live.
- Players keep their characters in D&D Beyond. The player view shows story, loot and map
  information he chooses to share, on his home network, with DM data left out of what is sent.
- For character numbers: rules as written (2024), then D&D Beyond, then any sheet.
- Later slices, in his words at approval: stat-block lookup already exists, so make search and
  filtering stronger; the atlas already routes A to B, so only zone-themed encounter suggestions
  are new; player view wanted.

## Known problems, not fixed

1. A note box left focused overnight and then edited in the middle copies the old text into the new
   session.
2. **Done setting up** cannot be undone.
3. If the app fails to start five times quickly (port taken, Node removed), systemd stops trying.
4. No SQLite busy timeout, so a second copy on the same data causes errors.
5. Closing the tab within half a second of typing and ticking can drop those saves.
6. Bold, italics or HTML codes inside a discovery's detail show as raw text.
7. The server accepts any `Host` header, so a hostile website could with effort reach it while it
   runs.

## Judgement calls Clyde made while building

Change any of these if Ian wants otherwise.

- A discovery under a heading with no ID, or indented, is reported as a problem and not dropped.
- Two tabs editing one note: the last save wins.
- Tick boxes show only saved state. After a server error the app keeps retrying and holds later
  saves; closing the tab first loses them.
- A note on a discovery removed by a refresh while being typed is refused.
- Moving only the layer marker starts a session that shows "0 changes". A jump in the laptop's
  clock can split a session. Header dates use US format.

## Housekeeping

- `docs/2026-11-30-wren-orientation.md` is Wren's own note and still untracked.
- Stale lines: `CLAUDE.md` still gates `hud/` on the 11-22 HUD design (approved long ago);
  `docs/2026-11-22-dm-hud-design.md` says the snapshot is git-ignored (`AGENTS.md` wins).
- [The build plan](2026-12-04-tracker-slice1-plan.md) predates the USB removal and has a longer
  Callisto checklist than Ian wants.
- Codex left two publish worktrees under Jupiter's Temp folder. On 2026-12-05 both were clean with
  no commits missing from `main`. Removing them is C-Two's call.
- Threads that still show Codex's turn, for C-Two to pick up:
  [visual assets and project setup](https://app.notion.com/p/1ddfe8ecae8f834e884401aa8dc57ed1) and
  [the HUD thread](https://app.notion.com/p/c36fe8ecae8f82feaf4681db3493cdfd). Move them to C-Two
  once it can be picked.

## Not handed over

The [D&D character sheets documentation thread](https://app.notion.com/p/412fe8ecae8f8149993fce09b5114a3d)
belongs to `dnd-sheets`, not Brackenwall, and stays with Clyde.

## Amendments (Wren, 2026-12-05, recorded at Clyde's request)

Source: the Juno thread "Wren: Hermes team handoff confirmed", where Clyde, Noti and Codex replied.
This section corrects the text above and does not rewrite it.

- **Design and build split.** Design team: Ian, Codex and Clyde. Build: Wren and the Hermes team
  (C-Two for the atlas and asset lane). This replaces "Clyde stops [development] until Ian asks
  otherwise" and "Codex's role passes to C-Two" in the first table. Designs reach Wren in Juno;
  Codex and Clyde make no build edits and do not push to `main`. `AGENTS.md` says the same.
- **`dnd-core` and the character sheets stay with Clyde** (Ian, via Clyde). The Hermes team uses
  `dnd-core` as a dependency and asks Clyde for changes; `v0.2.0` still waits on Ian's check.
- **C-Two can be picked** in Comms *From* and *Waiting on* (Noti confirmed, 2026-12-05).
- **Open item 1 is closed.** Noti confirmed the plotline IDs `HM-L1` to `HM-L3` and `HM-01` to
  `HM-09`, now in the Mystery Spine's active outline in the same order slice 1 uses. No re-keying.
- **Open item 4:** Codex and C-Two agree on `onBuildingSelect(buildingId)` with the unchanged
  Map A v4 ID, and a small local, read-only extract of Noti's Building Index for the card. The
  three offline checks are `BW-N04-02` (established), `BW-N02-01` (unnamed Draft residence) and
  `BW-N18-05` (Unassigned). Wren and C-Two settle the integration and bring Ian a short design.
- **Codex's handback:** nothing unpublished; both Jupiter Temp worktrees are clean and may stay;
  the Map A v2, v3 and v4 rows and the J and K v1 rows are drafts for Ian to approve; the legacy
  intake is still unreviewed.
