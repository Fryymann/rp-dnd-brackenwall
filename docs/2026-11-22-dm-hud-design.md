# Brackenwall DM HUD — design (for Ian's approval)

Status: DRAFT, awaiting approval. Nothing below is built yet.
Handoff: Noti's Comms thread "Clyde: Brackenwall reference dashboard & DM HUD" (2026-11-23).

## Intent

A glanceable, DM-only reference for running Brackenwall from Callisto. It shows where
the party stopped, who people are, what evidence exists, how long until the festival, and
what has happened. It supports Ian's improvisation. It is not a tracker, not a story
generator, and not a second source of canon. Notion stays authoritative.

Primary qualities (Ian's words): speed, and no interruption to the flow at the table.

## Goals

- One HTML page that opens by double-click on Callisto. No server, no dev environment,
  no absolute paths. Works offline from a baked-in snapshot.
- One-click **Refresh** that pulls the source pages from Notion in a few seconds and
  redraws. Shows "last refreshed" and a link back to every source page.
- Panels: **Resume / Now**, **Time**, **Party**, **People & Places** (searchable),
  **Clues** (held evidence / testimony / suspicion / DM-only truth kept visibly apart),
  **History** (confirmed events, separate from unused prep).
- Interactive map(s) in a **second stage**, using Codex's map files from the shared folder.

## Non-goals and anti-goals

- No combat tracker, initiative, per-monster state, accounts, multiplayer or VTT.
  The old tracker experiment stays historical.
- The HUD never writes to Notion. The integration is read-only.
- It never fills gaps from the original outline. Unknown stays unknown and is flagged.
  Testimony is never shown as proven fact.
- No player-facing view in v1. Any later player export is built by stripping, never by
  hiding a panel with CSS.

## Constraints

- Source precedence: Run Sheet "CURRENT PLAYED STATE" beats original prep and the NPC
  Cards. Known conflict: NPC Cards say "Steven"; Ian's correction is **Stephen (PH)**.
  The HUD shows the page text and flags the conflict; Notion corrections go through Noti.
- The Notion token lives only in `.env` on Jupiter and, on Callisto, in the browser's
  own storage after Ian pastes it once. It is never written into any HTML or data file.
- `.env` must be excluded from Syncthing (`.stignore`) so the token does not copy to
  Callisto or anywhere else. Folder paths and sync config are unverified; I will not
  change sync settings without Ian confirming scope.
- No public publishing. No Notion schema changes. No edits to NotiOS or memory stores.

## Approaches considered

1. **Generic block renderer, sliced by heading (recommended).** The HUD fetches each
   source page's blocks and renders them as HTML. Each panel is a named slice of a page
   (for example the "CURRENT PLAYED STATE" section, or one NPC's heading section).
   Trade-off: panels look like the Notion text, not custom widgets, but it works with the
   pages exactly as Ian and Noti edit them today, and a wording change cannot break it.
2. **Parse prose into typed data** (NPC objects, clue statuses). Trade-off: nicer panels
   and filters, but brittle against free-text pages, and it invites the HUD to invent
   structure Noti never wrote.
3. **Noti maintains a small structured HUD page or database**, which the HUD reads.
   Trade-off: cleanest data, but a schema change and ongoing upkeep for Noti and Ian.
   Reasonable later; not needed to start.

Chosen: 1 for v1. The festival countdown and last confirmed time are prose today, so for
v1 the Time panel shows the Notion text plus a clearly labeled **local-only** "advance
day" control that changes nothing in Notion. Whether Noti should add one structured
"HUD time" line is an open question for Noti (see below), not a build dependency.

## How it works (my calls, not agreed with Ian)

- One fetch-and-normalize module used in two places: a Node script on Jupiter that
  writes `hud/data/snapshot.js` (a plain script file, so it loads from `file://`), and
  the same module running in the browser for the Refresh button. Both read the
  same page list in `hud/sources.json`.
- Snapshot is baked in at build time. Refresh replaces it in memory and caches the result
  in browser storage; a failed refresh keeps the last good data and says so.
- Fetch follows pagination and child blocks. Requests are sequential and rate-limit
  aware; progress shows while refreshing.
- Text is rendered through a small safe renderer (escaped text plus supported
  formatting), never raw HTML from Notion.
- Layout: dark, game-menu style, a left rail of panels, one panel open at a time,
  keyboard shortcuts, and a search box that filters People & Places.

## Verified so far

- Browser-style cross-origin requests to Notion's API are allowed (preflight checked).
- The "brackenwall" read-only integration authenticated and read 8 of 8 source pages,
  including bodies. Two bodies exceed 100 blocks and need pagination.
- NOT verified: full-refresh time, behavior of the browser fetch with a real token on
  Callisto, whether every needed page is shared with the integration, and Chrome/Edge
  behavior on `file://`.

## Someday (not scoped, not built)

- **Live map for players.** Players view the map on their own laptops while Ian moves
  pins and reveals areas. Ian's idea: run a small web server on Jupiter (WebSockets for
  live updates) on the home Wi-Fi, so everyone connects over the local network.
  Nothing in v1 depends on it, and v1 stays a double-click file with no server.
  Groundwork we keep open now, at little cost:
  - Map state is one small plain-data object: map ID, pins with x/y as a percentage of
    the image, and a Visibility value on each (DM-only or revealed).
  - Every change goes through one function (for example "move pin", "reveal area"), so a
    network message can be added there later.
  - The player view is built by stripping: only revealed pins and player-safe images are
    sent. DM data never reaches a player's browser.
  - Player layer uses only the player-safe maps already separated in the project folder.
  Open for later: a local server is an always-on process on Jupiter, so it needs its own
  design (what runs it, local-network exposure, what players can reach) before any build.
- **Player character sheets (HTML)** alongside a player-facing Notion wiki, building on
  the existing `dnd-sheets` work. Separate files from the DM HUD, built from player-safe
  data only. D&D Beyond stays the primary source for players.

## Left to the builder

Visual styling details, panel order, exact slice boundaries per source page, and the
renderer's supported block types.

## Open questions

- For Ian: which browser on Callisto, and is it fine to paste the token into it once?
- For Noti (via Comms, after approval): one structured line for "last confirmed
  in-world time / festival days remaining"; and whether Stephen vs Steven is corrected
  in the NPC Cards.
- For Ian and Codex: folder layout and where `hud/` lives inside the shared folder.
  I will not move or sync anything until paths are confirmed.

## First milestone

Snapshot build script plus a static page with the Resume, Party and People panels, then
the Refresh button, tested on Jupiter. Callisto test follows once paths are confirmed.
