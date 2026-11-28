# hud/

Clyde-owned. The DM heads-up display: one HTML page, snapshot data, Notion Refresh.

Status: **not started.** Design approved by Ian 2026-11-28
([rev 2](../docs/2026-11-22-dm-hud-design.md)). Writes go only to the Notion table
"Campaign Clock — Brackenwall". Waiting on Ian to upgrade the integration to read +
update + insert, and on Noti to confirm the clock table as the one campaign clock.

Planned contents: `index.html`, `sources.json`, a snapshot build script, and
`data/` (the generated snapshot is git-ignored because it holds DM-only text).
