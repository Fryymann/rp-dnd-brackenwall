# Session handoff — DM HUD build and first table session (2026-11-22 to 2026-11-28)

Written by Clyde at the end of the build session, after Ian ran the first table session with the
HUD (2026-11-28). Ian has feedback on what worked and what didn't; that review happens in a new
session. This note is the starting map for it.

## What exists

| Piece | Where | Notes |
| --- | --- | --- |
| DM HUD | `hud/index.html` (double-click, or serve `hud/`) | Panels 1–6 story/party/time, 7 Encounters, 8 Rules, 9 Cards |
| Design docs | `docs/2026-11-22-dm-hud-design.md`, `docs/2026-11-28-hud-encounters-rules-design.md`, `docs/2026-11-28-hud-custom-cards-design.md` | Each has a verification section |
| Plans | `docs/2026-11-28-dm-hud-v1-plan.md`, `docs/2026-11-28-hud-encounters-rules-plan.md` | |
| Data snapshots | `hud/data/snapshot.js`, `hud/data/rules.js` (committed) | Offline fallback; Refresh pulls live from Notion |
| Source config | `hud/sources.js` | Notion page/db ids, panel slices, `playerCharacterIds` |
| Scripts | `hud/package.json`: `test`, `snapshot`, `rules`, `sync` | Node 24, no dependencies, token from `.env` |
| Export sync skill | `.claude/skills/brackenwall-sync/SKILL.md` | For the Callisto Claude |
| Tonight's maps | `assets/Working/J-v1-warehouse-player.png`, `assets/DM-Only/J-v1-warehouse-dm.png`, `assets/DM-Only/K-v1-tunnel-workshop-dm.png` | Rough drafts for Codex; generator `assets/Working/J-K-v1-warehouse.build.cjs` |

## Behaviour worth knowing

- Refresh pulls story pages, clock, encounters, cards and rules rows live; rule text reuses cached
  bodies by `last_edited_time`, so a normal Refresh takes about 17 s.
- The only Notion write is the in-game clock row (`426fe8ecae8f81b8a5b1c33e9dcae8eb`), with a
  conflict check and read-back. Everything else is read-only.
- Browser cache keys: `bw.snapshot`, `bw.clock`, `bw.rules`, `bw.notionToken`, `bw.panel`.
- Party splits into player characters (`playerCharacterIds`) and on-hand characters.
- 85 tests pass (`cd hud && npm test`).

## Never verified before the table session

- Opening by double-click (`file://`) on Callisto; all browser checks ran on Jupiter over
  `http://127.0.0.1:8731`.
- The offline/disabled state of Refresh and the clock dialog.
- `npm run sync` UPDATED path end to end (NEW was exercised once by Josh's druid).
- Josh's druid's in-world name is still "Copy of Hollenjo's Character" in `sources.js` comments
  and the export.

## For the review session

Start from Ian's notes on the table session: what worked, what didn't, where he struggled. Check
each against the pieces above before proposing fixes, and follow `AGENTS.md` (design first for new
HUD features; Juno update to Noti and Codex after changes).
