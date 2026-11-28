# Brackenwall DM HUD — design

Status: APPROVED rev 2 (Ian, 2026-11-28). v1 built 2026-11-28; double-click (`file://`) and Callisto tests pending.
Rev 1 (2026-11-22) was read-only. Rev 2 adds write-back of the campaign clock, records
Ian's answers from 2026-11-28, and adds the tool roadmap.
Handoff: Noti's Comms thread "Clyde: Brackenwall reference dashboard & DM HUD".

## Intent

A glanceable, DM-only reference for running Brackenwall from Callisto. It shows where
the party stopped, who people are, what evidence exists, how long until the festival, and
what has happened. It supports Ian's improvisation. It is not a tracker, not a story
generator, and not a second source of canon. Notion stays authoritative.

Primary qualities (Ian's words): speed, and no interruption to the flow at the table.

## Decisions from Ian (2026-11-28)

- Clyde builds the frontend tools and dashboards; Noti owns the Notion data; Codex owns
  visual assets and the data they depend on. Clyde may edit Notion within this scope.
- **Write-back is in v1.**
- Callisto browser: **Chrome**. Ian will paste the Notion token into it once.
- Tools after the HUD, in order: **rules lookup**, **interactive city map**, **NPC improv
  cards**. A player recap screen is not on the list for now.

## Goals (v1)

- One HTML page that opens by double-click on Callisto. No server, no dev environment,
  no absolute paths. Works offline from a baked-in snapshot.
- One-click **Refresh** that pulls the source pages from Notion and redraws. Shows "last
  refreshed" and a link back to every source page.
- Panels: **Resume / Now**, **Time**, **Party**, **People & Places** (searchable),
  **Clues** (held evidence / testimony / suspicion / DM-only truth kept visibly apart),
  **History** (confirmed events, separate from unused prep).
- **Campaign clock write-back:** advance the day / set festival days remaining from the
  Time panel, saved to Notion.

## Non-goals and anti-goals

- No combat tracker, initiative, per-monster state, accounts, multiplayer or VTT.
  The old tracker experiment stays historical.
- The HUD writes **only** to its own small Notion table (below). It never edits canon
  pages (Run Sheet, NPC Cards, Mystery Spine, character pages).
- It never fills gaps from the original outline. Unknown stays unknown and is flagged.
  Testimony is never shown as proven fact.
- Advancing the day changes the day and countdown only. It does not move NPCs, advance
  plot, or record events.
- No player-facing view in v1. Any later player export is built by stripping, never by
  hiding a panel with CSS.

## Write-back design

**One clock, not two.** Noti's handoff warns against a second, silently divergent
campaign clock. So the HUD does not keep its own clock: a single Notion row becomes *the*
campaign clock, read and written by both the HUD and Noti. Today the clock is prose on
the Run Sheet ("six days away that morning; stakeout that night"). On creation I seed the
row from that text and Noti points the Run Sheet at the row. Until Noti agrees, the HUD
shows the row and the Run Sheet text side by side and flags any mismatch.

**Table: `Campaign Clock — Brackenwall`** (new Notion database, created by Clyde under
DM Headquarters, logged in the Shared change log). One row per campaign; Brackenwall has
one row. Plain columns:

| Column | Type | Meaning |
| --- | --- | --- |
| Name | title | "Brackenwall" |
| In-world day | text | Free text, for example "Day 2 of festival week". Calendar date stays unset until Ian sets it |
| Time of day | select | Dawn, Morning, Afternoon, Evening, Night, Unknown |
| Festival days remaining | number | Empty means unknown, never 0 |
| Last change | text | What the last edit was, for example "Advanced one day (HUD)" |
| Last edited | last edited time | Automatic |

**At the table:** the Time panel shows the row. "Advance day" opens a small confirm
("Festival 6 → 5 days, Night → Morning. Save to Notion?"). On confirm the HUD:
1. Re-reads the row and checks *Last edited* has not changed since the last refresh. If
   it has (Noti or Ian edited it), it stops, shows both values, and asks.
2. Writes the new values and *Last change*.
3. Reads the row back and shows "Saved" only if the read-back matches. Otherwise it
   shows the failure and keeps the old value on screen.

Offline: the control is disabled with "Offline — not saved", so nothing appears to save
when it didn't.

**Map pins** are write-back too, but they arrive with the interactive map tool, in their
own table (map ID, anchor ID, x/y as percent of image, label, note, visibility, status).
Not in v1.

## Access and credentials

- One Notion integration, "brackenwall", upgraded by Ian from read-only to **read +
  update + insert content**. Ian shares the source pages and the clock table with it.
  The integration could technically edit anything shared with it; the HUD's code only
  ever writes to the clock table (one function, one table ID, enforced in code).
- On Jupiter the token lives only in `.env`. On Callisto, Ian pastes it once into the
  HUD in Chrome; it is kept in that browser's storage. It is never written into any HTML,
  data file, or the repo.
- `.env` must be excluded from Syncthing (`.stignore`). Paths and sync config are
  unverified; I will not change sync settings without Ian confirming scope.

## Constraints

- Source precedence: Run Sheet "CURRENT PLAYED STATE" beats original prep and the NPC
  Cards. Known conflict: NPC Cards say "Steven"; Ian's correction is **Stephen (PH)**.
  The HUD shows the page text and flags the conflict; the card fix goes to Noti.
- No public publishing. No edits to NotiOS or memory stores. Notion changes limited to
  creating the clock table and seeding its one row.

## Approach

**Generic block renderer, sliced by heading.** The HUD fetches each source page's blocks
and renders them as HTML. Each panel is a named slice of a page (for example the
"CURRENT PLAYED STATE" section, or one NPC's heading section). Panels look like the
Notion text rather than custom widgets, but it works with the pages as Ian and Noti edit
them today, and a wording change cannot break it. Rejected for v1: parsing prose into
typed data (brittle, invites invented structure). Structured Notion tables for People and
Clues remain a later option for Noti.

## How it works

- One fetch-and-normalize module used in two places: a Node script on Jupiter that
  writes `hud/data/snapshot.js` (a plain script file, so it loads from `file://`), and
  the same module in the browser for Refresh. Both read the page list in
  `hud/sources.js` (a script, not JSON, because Chrome cannot fetch local JSON from `file://`).
- Snapshot is baked in at build time and git-ignored (it holds DM-only text). Refresh
  replaces it in memory and caches it in browser storage; a failed refresh keeps the last
  good data and says so.
- Fetch follows pagination and child blocks. Requests are sequential and rate-limit
  aware; progress shows while refreshing.
- Text goes through a small safe renderer (escaped text plus supported formatting),
  never raw HTML from Notion.
- Layout: dark, game-menu style, a left rail of panels, one panel open at a time,
  keyboard shortcuts, and a search box that filters People & Places.

## Verified so far

- Browser-style cross-origin requests to Notion's API are allowed (preflight checked,
  2026-11-22).
- The read-only "brackenwall" integration read 8 of 8 source pages including bodies
  (2026-11-22). Two bodies exceed 100 blocks and need pagination.
- The "brackenwall" token already has update access: a no-op update to the clock row
  succeeded, and it reads the clock row without extra sharing (2026-11-28). No upgrade
  or new token needed. Insert is untested; v1 does not need it.
- v1 build checks (2026-11-28): 58 unit tests pass. Snapshot script: 6/6 pages, clock and
  2 exports in 7.3 s, every panel slice found. In Windows Chrome on Jupiter, served from
  `http://localhost`: all six panels render with no console errors; Refresh from the browser
  took 11.1 s with no errors and survives reload; clock write-back saved 6→5 / Night→Morning
  and read it back, a Notion edit made mid-dialog was caught as a conflict with nothing
  written, values were restored through the HUD, and a no-change save is refused.
- NOT verified: opening by double-click (`file://` origin, including Refresh's CORS from it),
  the offline-disabled state, and anything on Callisto.

## Tool roadmap (after v1, each gets its own short design)

1. **Rules lookup.** Fast search over Spells — Unified Library, Open5e Items and Open5e
   Bestiary; shows edition and source, links back to Notion. Snapshot + Refresh like the
   HUD. Read-only.
2. **Interactive city map.** Codex's map A from `assets/ASSET-INDEX.md` and its coords
   file; zoom, landmark pins, DM-only. Movable pins saved to a Notion pin table.
3. **NPC improv cards.** NPC Cards plus the NPC & Social Toolkit as quick cards: name,
   voice, want, what they know. Read-only.

Someday, not scoped: live player map over the home network; player character sheets
building on `dnd-sheets`; a player recap screen. Groundwork kept open: map state is one
plain-data object with per-pin visibility, every change goes through one function, and
player views are built by stripping.

## Left to the builder

Visual styling details, panel order, exact slice boundaries per source page, and the
renderer's supported block types.

## Needs from others

- **Ian:** none for now. The existing integration can already update (checked 2026-11-28).
- **Noti (via Comms):** agree that the clock table is the one campaign clock and point the
  Run Sheet at it; fix Steven → Stephen in NPC Cards when convenient.

## First milestone

Snapshot build script plus a static page with Resume, Party and People panels, then
Refresh, then the Time panel with clock write-back, tested on Jupiter. Callisto test in
Chrome follows once Syncthing paths are confirmed.
