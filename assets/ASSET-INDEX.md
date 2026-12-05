# Asset index

Owner: Codex adds and updates rows. Clyde builds only from this file. Ian approves.
Rules and field meanings: [AGENTS.md](../AGENTS.md). Paths are relative to the repo root.

Columns: **ID** (stable map or asset key) · **Variant** · **Kind** · **Visibility**
(`dm-only` | `player-safe`) · **Status** (`draft` | `approved` | `superseded` | `unreviewed`)
· **Version** · **Path** · **Source** (prompt, brief or Notion link) · **Notes**

## Brackenwall city map for tools

Use Map A v4 for the city. Paths below are relative to this index and work in
the local repository without a server.

| For | Use |
| --- | --- |
| Illustrated overview | [Illustrated city PNG](Working/A-v4-brackenwall-illustrated.png). Use it as a display image or a scene handout after approval. |
| Interactive map | [Standalone atlas HTML](Working/A-v4-interactive-map.html). Link to it or embed it in an iframe with scripts enabled for pan, zoom, search, walking routes, and favorites. |
| Custom map layer and pins | [Street atlas SVG](Working/A-v4-street-atlas.svg) with the matching [address and route JSON](DM-Only/A-v4-street-atlas.coords.json). |
| Static street reference | [Street atlas PNG](DM-Only/A-v4-street-atlas.png), with the same coordinates as the editable SVG. |

The coordinate data uses pixels from the top-left of the 1580 × 1060 street
atlas. Distances use feet. Join Notion building rows to `buildings[].id` and
features to `anchors[].id`. For example, `BW-N04-02` locates the public library
and `BW-B02` locates Festival Square. Place exact pins on the street atlas.
The illustration has its own composition and uses artistic placement.
The street atlas shows courtyards, gardens, and working yards between building
rows. Both wall walks connect to the walking network.

After a map-data or SVG update, run
`node assets/Working/A-v4-interactive-map.build.cjs` from the repo root to
refresh the embedded data and artwork in the standalone HTML. The
[Notion Building Index](https://app.notion.com/p/426fe8ecae8f81818095cd361b60ac4d)
holds venue changes for future refreshes.

Choose **Favorite** on a building or landmark to pin it and list it in the
**Favorites** tab. Favorites are saved by the browser for the atlas at that
address. They do not travel with Git updates or between computers.
Walking routes start at the party marker, which defaults to Festival Square.
Choose **Move party here** on a building or landmark. Right-click the map or
choose **Place party** to set a point on the nearest connected street. The
party location is saved in the browser. Routes show feet and an estimate at
30 feet per round, rounded up to a whole round.
The interactive atlas is DM-only. The build uses explicit `dm_name` and
`dm_marker` fields where provided. Player exports should use the ordinary
building name and omit these fields. Notion session notes stay in Notion.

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
| A | river-city concept | map | dm-only | draft | 2 | `assets/DM-Only/A-v2-river-city.png` | [Settlement spec 0.5](https://app.notion.com/p/ac2fe8ecae8f835d94ff011e1aa493a7) | Phase 1 review preview. |
| A | river-city editable source | map source | dm-only | draft | 2 | `assets/Working/A-v2-river-city.svg` | [Settlement spec 0.5](https://app.notion.com/p/ac2fe8ecae8f835d94ff011e1aa493a7) | Editable footprint and district-scale sketch. |
| A | river-city coordinates | map data | dm-only | draft | 2 | `assets/DM-Only/A-v2-river-city.coords.json` | [Settlement spec 0.5](https://app.notion.com/p/ac2fe8ecae8f835d94ff011e1aa493a7) | Scale, measured footprint and provisional bridge pins. |
| A | street map preview | map | dm-only | draft | 3 | `assets/DM-Only/A-v3-street-map.png` | [Settlement spec](https://app.notion.com/p/ac2fe8ecae8f835d94ff011e1aa493a7) | Both-bank street network and route distances in feet. |
| A | editable street map | map source | dm-only | draft | 3 | `assets/Working/A-v3-street-map.svg` | [Settlement spec](https://app.notion.com/p/ac2fe8ecae8f835d94ff011e1aa493a7) | Individual building outlines and stable IDs. |
| A | street and building index | map data | dm-only | draft | 3 | `assets/DM-Only/A-v3-street-map.coords.json` | [Settlement spec](https://app.notion.com/p/ac2fe8ecae8f835d94ff011e1aa493a7) | Route graph, anchor IDs, front doors and scale in feet. |
| A | named street atlas | map | dm-only | draft | 4 | `assets/DM-Only/A-v4-street-atlas.png` | [Settlement spec](https://app.notion.com/p/ac2fe8ecae8f835d94ff011e1aa493a7) | Named streets, measured routes, and eleven amenity pins. |
| A | editable street atlas | map source | dm-only | draft | 4 | `assets/Working/A-v4-street-atlas.svg` | [Settlement spec](https://app.notion.com/p/ac2fe8ecae8f835d94ff011e1aa493a7) | Named street segments and building outlines keyed by stable ID. |
| A | street atlas data | map data | dm-only | draft | 4 | `assets/DM-Only/A-v4-street-atlas.coords.json` | [Settlement spec](https://app.notion.com/p/ac2fe8ecae8f835d94ff011e1aa493a7) | Street directory, walking routes, and building records with proposed services and open addresses. |
| A | amenity directory | map reference | dm-only | draft | 4 | `assets/Working/A-v4-amenities.md` | [Settlement spec](https://app.notion.com/p/ac2fe8ecae8f835d94ff011e1aa493a7) | Service directory keyed to buildings and preview pins. |
| A | interactive atlas | map | dm-only | draft | 4 | `assets/Working/A-v4-interactive-map.html` | [Settlement spec](https://app.notion.com/p/ac2fe8ecae8f835d94ff011e1aa493a7) | Standalone offline map with search, address selection, and walking routes. |
| A | interactive atlas refresh script | map source | dm-only | draft | 4 | `assets/Working/A-v4-interactive-map.build.cjs` | [Settlement spec](https://app.notion.com/p/ac2fe8ecae8f835d94ff011e1aa493a7) | Re-embeds normal street and building data from the current SVG and JSON. |
| A | illustrated city map | map illustration | player-safe | approved | 4 | `assets/Working/A-v4-brackenwall-illustrated.png` | [Street atlas](DM-Only/A-v4-street-atlas.png) · [Prompt](Working/A-v4-illustration-prompt.md) | Unlabeled overhead city illustration. Ian approved it on 2026-12-05 for use as the player map. The app serves only this PNG as the player map; the DM coordinate JSON is never served. |
| A | illustrated city map prompt | map source | dm-only | draft | 4 | `assets/Working/A-v4-illustration-prompt.md` | [Street atlas](DM-Only/A-v4-street-atlas.png) | ImageGen prompt and visual constraints. |
| J | warehouse, player view | map | player-safe | draft | 1 | `assets/Working/J-v1-warehouse-player.png` | [Run Sheet prep](https://app.notion.com/p/b1efe8ecae8f82b3a9ef01ffdbe9c484) | Rough outline by Clyde (2026-11-28) for that night, while Codex was out; Codex may replace with v2. About 50 × 35 ft, 5-ft grid; no positions, no hatch. |
| J | warehouse, DM reference | map | dm-only | draft | 1 | `assets/DM-Only/J-v1-warehouse-dm.png` | [Run Sheet prep](https://app.notion.com/p/b1efe8ecae8f82b3a9ef01ffdbe9c484) | Rough outline by Clyde (2026-11-28) for that night, while Codex was out; Codex may replace with v2. Proposed spots for Darin and the handler, hatch under the crate, spare key in the desk. |
| J | warehouse editable sources | map source | dm-only | draft | 1 | `assets/Working/J-v1-warehouse-player.svg`, `assets/Working/J-v1-warehouse-dm.svg` | [Run Sheet prep](https://app.notion.com/p/b1efe8ecae8f82b3a9ef01ffdbe9c484) | Generated; edit the build script, not the SVGs. |
| K | tunnel and workshop, DM reference | map | dm-only | draft | 1 | `assets/DM-Only/K-v1-tunnel-workshop-dm.png` | [Run Sheet prep](https://app.notion.com/p/b1efe8ecae8f82b3a9ef01ffdbe9c484) | Rough outline by Clyde (2026-11-28) for that night, while Codex was out; Codex may replace with v2. Tunnel length and alignment unknown (break symbol); workroom proposed about 20 × 15 ft; Jory in the screened alcove. |
| K | tunnel and workshop editable source | map source | dm-only | draft | 1 | `assets/Working/K-v1-tunnel-workshop-dm.svg` | [Run Sheet prep](https://app.notion.com/p/b1efe8ecae8f82b3a9ef01ffdbe9c484) | Generated; edit the build script, not the SVG. |
| J/K | rough-outline build script | map source | dm-only | draft | 1 | `assets/Working/J-K-v1-warehouse.build.cjs` | [Run Sheet prep](https://app.notion.com/p/b1efe8ecae8f82b3a9ef01ffdbe9c484) | `node assets/Working/J-K-v1-warehouse.build.cjs` from the repo root regenerates all J/K SVGs and PNGs (headless Chrome). |
| L | Eastgate Carters’ Hall | map | dm-only | draft | 1 | `assets/DM-Only/L-v1-carters-hall.html` | [Building BW-N40-02](https://app.notion.com/p/426fe8ecae8f81759cb6c9f238462bfe) | Five printable schematic floors with a 5-ft grid, aligned rear stair, and ground-floor encounter links. Interior scale is independent of Map A. |
