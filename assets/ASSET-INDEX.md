# Asset index

Owner: Codex adds and updates rows. Clyde builds only from this file. Ian approves.
Rules and field meanings: [AGENTS.md](../AGENTS.md). Paths are relative to the repo root.

Columns: **ID** (stable map or asset key) · **Variant** · **Kind** · **Visibility**
(`dm-only` | `player-safe`) · **Status** (`draft` | `approved` | `superseded` | `unreviewed`)
· **Version** · **Path** · **Source** (prompt, brief or Notion link) · **Notes**

## Legacy intake — first Codex pack (unreviewed)

Delivered as found in `resources/`. Visibility is as labeled by the pack's own folder
names and has **not** been verified. Treat every row as `dm-only` for any player-facing
use until Ian approves it. File pairs are `.png` (display) and `.svg` (editable).

| ID | Variant | Kind | Visibility | Status | Version | Path | Source | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A | player scene | map | player-safe (claimed) | unreviewed | 1 | `resources/Brackenwall-PLAYER-Initial/INITIAL/A-brackenwall-town-frontier.png` | — | Town & frontier. Scale under review by Ian. |
| A | DM overlay | map | dm-only | unreviewed | 1 | `resources/Brackenwall-DM-ONLY/DM/OVERLAYS/A-brackenwall-town-frontier.png` | — | |
| B | player scene | map | player-safe (claimed) | unreviewed | 1 | `resources/Brackenwall-PLAYER-Initial/INITIAL/B-familiar-inn.png` | — | The Bent Nail is the inn in canon; confirm this map is it. |
| B | DM overlay | map | dm-only | unreviewed | 1 | `resources/Brackenwall-DM-ONLY/DM/OVERLAYS/B-familiar-inn.png` | — | |
| C | player scene | map | player-safe (claimed) | unreviewed | 1 | `resources/Brackenwall-PLAYER-Initial/INITIAL/C-local-home-template.png` | — | |
| C | DM overlay | map | dm-only | unreviewed | 1 | `resources/Brackenwall-DM-ONLY/DM/OVERLAYS/C-local-home-template.png` | — | |
| D1 | player scene | map | player-safe (claimed) | unreviewed | 1 | `resources/Brackenwall-PLAYER-Initial/INITIAL/D1-manor-public-floor.png` | — | |
| D1 | DM overlay | map | dm-only | unreviewed | 1 | `resources/Brackenwall-DM-ONLY/DM/OVERLAYS/D1-manor-public-floor.png` | — | |
| D2 | DM overlay | map | dm-only | unreviewed | 1 | `resources/Brackenwall-DM-ONLY/DM/OVERLAYS/D2-lower-rooms.png` | — | Lower rooms. Never player-facing. |
| D2 | reveal | map | dm-only | unreviewed | 1 | `resources/Brackenwall-DM-ONLY/REVEAL/D2-lower-rooms.png` | — | Reveal version; spoiler. |
| E | player scene | map | player-safe (claimed) | unreviewed | 1 | `resources/Brackenwall-PLAYER-Initial/INITIAL/E-market-festival-square.png` | — | |
| E | DM overlay | map | dm-only | unreviewed | 1 | `resources/Brackenwall-DM-ONLY/DM/OVERLAYS/E-market-festival-square.png` | — | |
| F | player scene | map | player-safe (claimed) | unreviewed | 1 | `resources/Brackenwall-PLAYER-Initial/INITIAL/F-woodland-road-clearing.png` | — | |
| F | DM overlay | map | dm-only | unreviewed | 1 | `resources/Brackenwall-DM-ONLY/DM/OVERLAYS/F-woodland-road-clearing.png` | — | |
| F | cart variant | map | player-safe (claimed) | unreviewed | 1 | `resources/Brackenwall-PLAYER-Initial/INITIAL/F-CART-woodland-road-cart-variant.png` | — | |
| F | cart layer | prop | player-safe (claimed) | unreviewed | 1 | `resources/Brackenwall-PLAYER-Initial/PROPS/F-PROP-cart-layer.png` | — | Overlay prop. |
| G | player scene | map | player-safe (claimed) | unreviewed | 1 | `resources/Brackenwall-PLAYER-Initial/INITIAL/G-hermit-s-home.png` | — | |
| G | DM overlay | map | dm-only | unreviewed | 1 | `resources/Brackenwall-DM-ONLY/DM/OVERLAYS/G-hermit-s-home.png` | — | |
| H | player scene | map | player-safe (claimed) | unreviewed | 1 | `resources/Brackenwall-PLAYER-Initial/INITIAL/H-old-burial-grounds.png` | — | |
| H | DM overlay | map | dm-only | unreviewed | 1 | `resources/Brackenwall-DM-ONLY/DM/OVERLAYS/H-old-burial-grounds.png` | — | |
| I | player scene | map | player-safe (claimed) | unreviewed | 1 | `resources/Brackenwall-PLAYER-Initial/INITIAL/I-residential-lane-alley-inset.png` | — | |
| I | DM overlay | map | dm-only | unreviewed | 1 | `resources/Brackenwall-DM-ONLY/DM/OVERLAYS/I-residential-lane-alley-inset.png` | — | |
| B (likely) | scenic | map | player-safe (claimed) | unreviewed | 1 | `resources/Brackenwall-SCENIC-Player-Maps/PLAYER/familiar-inn.png` | — | Scenic render; ID match to B is inferred from the name. |
| E (likely) | scenic | map | player-safe (claimed) | unreviewed | 1 | `resources/Brackenwall-SCENIC-Player-Maps/PLAYER/festival-square.png` | — | ID match to E inferred. |
| F (likely) | scenic | map | player-safe (claimed) | unreviewed | 1 | `resources/Brackenwall-SCENIC-Player-Maps/PLAYER/forest-clearing.png` | — | ID match to F inferred. |

Other files in `resources/` (contact sheets, QA notes, the pack's generator source and
`DM-ONLY-guide.html`) are working material from the pack. They are not indexed as assets.

## New assets

Codex: add rows here. Put approved player-safe exports under `assets/Player-Ready/`,
DM references under `assets/DM-Only/`, and editable sources and prompts under
`assets/Working/`.

| ID | Variant | Kind | Visibility | Status | Version | Path | Source | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
