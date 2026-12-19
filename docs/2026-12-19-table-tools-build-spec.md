# Brackenwall tools build spec

Status: **Ian's answers folded in, 2026-12-19 (milestone 0).** No code until the mockups (milestone 2) are approved.
Author: Claude (Brackenwall project). Live copy for comments: <https://claude.ai/artifact/9NHzFp6DAX3hjsRn2uhocD>. If the two differ, the live copy is newer.

## Summary

The Brackenwall tools become one web app, grown from the existing `app/` (SvelteKit and SQLite), that runs on a Raspberry Pi 5 on the home network and opens on the laptop and phones over Wi-Fi. Only DM pages need a login; the table display and the players’ phone view are open on the home network. Players are only ever sent player-safe data. The first thing it runs is the Eastgate Carters’ Hall crawl.

What gets built, in order of use at the table:

- **Tracker** (phone): the fight (initiative, HP, conditions, stat-line multipliers), the dungeon round clock with its “roll now?” prompts, and what is near or coming.
- **Binder** (laptop): the crawl map first, tap a room for its card, look-ahead ring, fog, mat window, “start this encounter”.
- **Prep brief**: one page per crawl, generated from the same data, read before the session.
- **Quest log**: replaces the discovery screen; facts and quests share one set of records.
- **District and city map**: the same map component at city scale, building cards with hours, after the pilot is played.
- **Player view**: the party map today, later a fill-in map showing only what the party has seen.

Settled before this spec (Ian, Dec 19), and not reopened here:

| Decision | Value |
| --- | --- |
| Platform | Repo-level web app, not Claude artifacts |
| Access | DM side behind a login; player views for the players (Dec 19 follow-up: only DM pages need a login; table display and player view are open; served from a Pi 5) |
| Party | Level 6, budgeted as two PCs; any ally is a bonus. Edge returns as Ian’s optional guide NPC |
| Sites | Five left (Woodgate Aid House is dark), each built only when the party heads there |
| Crawl shape | 16 to 20 rooms on 3 floors, a 6 to 8 room spine to the three captives, 3 to 5 planned fights |
| Pilot | Eastgate Carters’ Hall, two entrances (the “lower stores” key tag and the North Freight Street drain) |
| Merges | One map, one card layout, one state store and clock, facts as shared records, one dice roller, one relationship track, one brief template, one homebrew stat-line library |
| The Hollow Descent | Stays a separate project; its logic may be reused |
| Builder | This project (Claude), not Wren |

Nothing is coded until Ian approves this spec and then the mockups (milestone 2).

## Platform and access

Grow `app/`, leave `hud/` as it is. `app/` already has a Node server, SQLite storage (`node:sqlite`), an install script that runs it as a service on Callisto, and a player window that is sent only a picture and a marker. `hud/` opens from `file://`, so it cannot hold a login or serve a phone. The HUD keeps working unchanged; its logic files (`lair.js`, `lair-render.js`, `clock.js`, `party.js`) are plain UMD modules and get imported into `app/` rather than copied.

### Stack

| Part | Choice | Why |
| --- | --- | --- |
| Server and pages | SvelteKit 3 with Svelte 5, as `app/` pins today | No second framework; existing tests and smoke script carry over |
| Live state | SQLite via `node:sqlite` in `app/data/` (not in git) | Already used; one file, survives restarts |
| Content | JSON files in the repo, validated at load (see Data model) | Diffable, reviewable, works with `git pull` |
| Live sync | Server-Sent Events, with the current 2-second poll as fallback | Phone and laptop see a change within a second, no extra library |
| Maps | SVG drawn by Svelte from data | Crisp on a phone, tappable, printable; no canvas hit-testing |
| Dependencies | None at runtime beyond SvelteKit | Runs with the internet off; no CDNs, fonts bundled |

### Network

- **Server: Ian’s Raspberry Pi 5 (8 GB)** on the home network, always on, running 64-bit Raspberry Pi OS and Node 24. It starts on its 16 GB SD card; the app, the repo and a year of event log fit in well under 2 GB. A USB SSD can come later if the card wears. Callisto runs the same install and is the fallback.
- The server listens on the home network on port 4850 (`BW_HOST=0.0.0.0`) under a fixed name, `brackenwall.local`. `install.sh` sets it up as a service and prints the address and a QR code for phones.
- Updates: after Ian merges a pull request, `git pull`, then `install.sh`, on the Pi.
- A nightly backup copies `app/data/` (the only state not in git) to another machine on the network. On an SD card this matters more.
- Plain HTTP on the home Wi-Fi, local only. No internet is needed at any point.
- A web manifest lets the tracker and the player view be added to a phone’s home screen and open full screen.

### Accounts and login

Three access levels:

| Level | Who | Sees | Where |
| --- | --- | --- | --- |
| DM | Ian, with a login | Everything | Laptop and phone, `/` and every DM page |
| Table display | Anyone on the home Wi-Fi, no login | The shared player screen: party map, later the fill-in map and the player quest log | TV or second monitor, `/display` |
| Player view | Josh and Ryan, no login needed | The same player-safe data on their own phones; signing in (optional) adds their character and handouts sent only to them | Their phones, `/play` |

- **Only DM pages need a login** (Ian, Dec 19). The DM account is created on first start from `BW_DM_PASSWORD` in `app/.env` (never committed). Optional player logins can be added from the Home screen later, each tied to a character from the D&D Beyond exports. Passwords are stored hashed (scrypt, from Node’s own crypto).
- Login sets a random 32-byte session token in an `HttpOnly`, `SameSite=Strict` cookie that lasts 180 days, so Ian signs in once per device. Tokens are stored hashed in SQLite; **Sign out everywhere** deletes them all.
- Five wrong tries in a minute locks the form for a minute.
- **Deny by default.** One server hook checks every request against the route’s level. Open: `/login`, `/display/*`, `/play/*` and `/api/play/*`. Everything else is DM only. A new route is DM only unless it is opened on purpose.
- Plain HTTP means cookies cannot be marked `Secure`; anyone on the home Wi-Fi who can sniff traffic could copy one. Accepted for a local-only home network.

### Player views

Player and display endpoints never read DM records directly. Each builds its answer from an allowlist of player fields (the `player` block of a record, the fog state, the party marker), so DM text is stripped on the server, never hidden with CSS. A handout given to one player is filtered to that player’s account. This is AGENTS.md contract 3, enforced by a test that requests every player and display endpoint signed out and signed in as each player, and fails if any DM-only field, known secret string or the other player’s handout appears.

### How the parts connect

```
Notion (canon) --linked by ID--> content/*.json (git) --> [ Server on the Pi 5 (app/) ]
SQLite event log (not in git) <--events-->                  Content loader
                                                                  |
                                                             Login gate ---- DM routes ----> Tracker (phone), Binder/brief/maps (laptop)
                                                                  | open routes
                                                           Player projection -------------> Table display, players' phones
```

Every request passes the login gate. Signed-in pages get full records; open routes get only what the projection lets through, built on the server.

## Data model

Authored content and live state are kept apart. Content is prep: JSON files in git, written once and re-runnable. Live state is what happened at the table: SQLite on Callisto, never in git. Notion stays canon for story; content records carry a `notion` link where a Notion page exists, and what happens in play goes back to the Run Sheet.

### Content files

A new top-level `content/` folder (assumes Ian accepts the cohesion review’s recommendation; see Open questions):

```
content/
  library/statlines.json   homebrew stat lines (SL-)
  library/items.json       loot and magic items (IT-)
  library/tables.json      shared random tables (T-): knock, curio, reactions
  library/people.json      people who appear in more than one place (P-)
  story/facts.json         HM- plot facts (mirrors app/outline/active.md) and world facts (LF-)
  story/quests.json        quests (Q-), seeded from the Run Sheet
  crawls/carters-hall.json one crawl: places, encounters, local tables, lore deck, brief fields
  districts/east-ward.json one district: streets, buildings, local people and tables
  schema/*.json            JSON Schema for each record type
```

### The eight record types

| Record | Key fields | ID pattern | Read by |
| --- | --- | --- | --- |
| Place | `kind` (city, district, street, building, crawl, floor, room, passage), `parent`, `shape` (grid cells or atlas polygon), `exits[]` with `to`, `lock`, `scout` (listen, peek, smell), `hours`, card fields | Atlas `BW-Nxx-yy` for buildings; `CH-F1-R03` rooms, `CH-F1-D04` doors | Every map, room and building cards, brief |
| Person | look, manner, want, voice cue, offers, what wins them over, starting step, personal question, `statline` if they fight | `P-` or the Notion NPC link | Cards, relationship track |
| Stat line | AC, HP, speed, attacks (to-hit, damage dice), saves, specials, XP value, how it looks and moves, tactics line | `SL-` | Encounters, tracker |
| Encounter | place, `who[]` (stat line × count), doing, reaction, difficulty preset, loot table, ways through | `EN-CH-01` | Binder, tracker, brief |
| Fact | text, kind (plot, world, character), `supports` (HM ID), `carriers[]` (places, people, items) | `HM-xx`, `LF-CH-01` | Lore deck, quest log, level checklist |
| Quest | title, goal, steps, pins, giver, clock, player-safe fields | `Q-` | Quest log, map pins |
| Table | dice, rows (with reaction and distance where they apply), `suggestOnly: true` | `T-CH-WANDER` | Roll widget |
| Item | name, kind, value (gp), what it does, where found | `IT-` | Loot rolls, level checklist |

Rules every record follows:

- **IDs are stable and never reused**, like the HM IDs today. Ticks and notes are filed under them, so wording can change freely.
- **One card shape.** Every Place, Person and Encounter can render as a card with the same fields: title, one-line what-it-is, prompts (3 to 5 hooks, not read-aloud), who is here, offers, checks (`skill`, `dc`, on success, on fail with its cost), links, open question, DM notes. Missing fields are left out, never shown as blank.
- **Visibility is per field.** Everything a player may see sits in a record’s `player` block; everything else is DM-only by default.
- **Notice, Study, Find** is a list of three layers on a room, each with its DC, time cost and payoff.

A room, trimmed:

```json
{
  "id": "CH-F1-R03", "kind": "room", "parent": "CH-F1", "name": "Tally room",
  "shape": { "x": 6, "y": 4, "rows": ["#####", "#####", "###.."] },
  "spine": true,
  "prompts": ["chalk tallies to the ceiling", "cold draught from the floor grate", "a lamp still warm"],
  "draws": ["tallies", "grate", "lamp"], "matters": "grate",
  "layers": [
    { "step": "notice", "passive": 13, "text": "the draught moves the chalk dust" },
    { "step": "study", "skill": "Investigation", "dc": 14, "minutes": 10, "text": "the grate lifts" },
    { "step": "find", "minutes": 10, "text": "a handler's duty roster", "carries": "LF-CH-02" }
  ],
  "exits": [{ "id": "CH-F1-D04", "to": "CH-F1-R04", "lock": "none", "scout": { "listen": "dripping", "peek": "dark" } }],
  "encounter": "EN-CH-02",
  "player": { "name": "Tally room" }
}
```

### Checks on load

`npm run check-content` (also run by `npm test` and on server start) validates each file against its schema and then checks:

- every reference resolves and every door joins two places on matching walls;
- a spine path exists from each entrance to the captives, and it is 6 to 8 rooms long;
- each crawl’s counts against the mechanics menu (fights, traps, secrets, shortcuts, talkers) are reported as warnings, not errors;
- encounter XP for two level 6 characters is shown beside its preset.

If a file fails, the server keeps serving the last good copy and says what is wrong, as the outline loader does today.

### Live state (one store, one clock)

One append-only `events` table in SQLite records every change (moved, fog set, ticked, rolled, fight started, HP changed, clock advanced, relationship stepped). Current state is derived from it and cached in small tables. That gives undo for the last action, a time stamp on everything, and the end-of-session summary for free.

| State | Holds |
| --- | --- |
| Campaign clock | Minutes since the campaign start; days left to the bell are derived from it |
| Party position | Scale (city, district, crawl), place ID, floor |
| Fog | Per place: unseen, peeked or entered |
| Ticks | Per record: cleared, looted, sprung, found, with time and session |
| Fight | Encounter ID, multipliers, round, initiative, each combatant’s HP and conditions |
| Relationships | Per person: step, favors granted and spent |
| Quests | Status and current step per quest |

The existing discovery ticks migrate into this store as Fact ticks, keeping their sessions and dates.

The Notion campaign clock stays canon. At the end of a session the app shows a summary (time spent, places entered, facts found, loot taken) to copy to the Run Sheet. Writing it to Notion automatically needs a server-side Notion token and is left for later.

## Shared components

The eight approved merges become eight components in `app/src/lib/`. Every screen is assembled from them, so a fix in one place shows everywhere.

### Map

One Svelte component, two scales: city to district to building, and crawl to floor to room. It draws SVG from Place records.

- **Map first.** The map fills the screen. Tapping a place opens its card over the map, anchored to it, not in a sidebar.
- **Fog in three states**: unseen (dimmed and desaturated), peeked (light tint), entered (full colour). One tap cycles a place; dragging the party marker into a place marks it entered.
- **Look-ahead ring.** Places one step from the party show a one-line peek (“2 ghouls, asleep”, “locked, iron”). Each door shows its scouting line (listen, peek, smell) without opening anything.
- **Layers off by default.** The base shows places, the party and open exits. Traps, secrets, loot, people and encounters are toggles. A soft glow marks a room with an unfound secret.
- **Done things fade**: cleared, looted and sprung items dim.
- **Floors as tabs**, one key each; stairs show where they lead; the party marker is filled on its own floor and hollow on the others.
- **Mat window** (crawl scale): a 25 × 25 frame with a 2-square margin, numbered rows and columns, that Ian drags over the floor; it says “start this room at column 6, row 4”, using the sheet logic from `hud/lib/lair-render.js`.
- **About eight icons**, one meaning each; colour only for meaning (danger, secret, loot, ally).
- **Player mode** draws only entered and peeked places from the player projection.

City scale draws building footprints from `assets/DM-Only/A-v4-street-atlas.coords.json` by Building ID, so no new map art is needed for the district view.

### Card

One component with a `kind` (room, building, home, person, encounter, problem, favor, job). Fixed order: title and what-it-is, prompts, who is here and what they are doing, Notice / Study / Find, checks with fail costs, exits with scouting lines, loot, offers, the spotlight line, an open question, then DM notes. Buttons sit at the bottom in the same place on every card: **Start encounter**, **Roll**, **Mark entered**, **Tick**.

### State store and clock

A thin client store over the server’s event log, kept live by Server-Sent Events. One campaign clock feeds the dungeon round tracker, shop hours (open or shut on a building card), the days-left ladder and quest clocks. Every timed action (Study, Find, scouting, a stop on a walk, a rest) advances it.

### Facts and quests

Facts (HM and LF) and quests are records with live ticks. The lore deck, the level checklist and the quest log are three views of them. The quest log replaces today’s discovery screen.

### Roll widget

One dice roller that reads Table records: plain dice, d100 bands and the 3d6 overloaded wander roll (creature from the total, doubles mean near, triples mean surprise, the middle die gives the reaction). Every prompt is a suggestion: the tracker says “roll now?” and Ian chooses. Every roll is logged with its result and time.

### Relationship track

One four-step track per person: Stranger, Regular, Friend, Trusted. Reaching Friend grants one favor. Known faces is derived (people at Regular or better). Used by merchants in the ward and talkers in a crawl alike.

### Brief template

One printable page layout generated from a crawl or district file: the situation in three sentences, the map at a glance with the spine marked, who is here, the climax, what can be learned, the prizes, danger notes, spotlights and nudges. Nothing in it is written by hand twice.

### Stat-line library and multipliers

Homebrew stat lines only, grown from the Combat Toolkit’s reskins. Each encounter carries multipliers on HP, damage, to-hit and AC, and count, with presets Quick, Standard and Hard plus a free slider. The tracker recalculates the encounter and shows its difficulty against the 2024 XP budget for the party as set (two level 6 PCs by default; size and level are settings).

## Screens

Each screen does one job, is a view over the same records, and keeps its next action in the same place. All DM screens share a top bar: Home, Binder, Tracker, Quest log, Map, and the clock with days left.

| Screen | Route | Device | Access | Milestone |
| --- | --- | --- | --- | --- |
| Login | `/login` | Both | Open | 3 |
| Home | `/` | Both | DM | 3 |
| Tracker | `/tracker` | Phone first | DM | 4 |
| Binder | `/crawl/[id]` | Laptop first | DM | 5 |
| Prep brief | `/crawl/[id]/brief` | Laptop, print | DM | 6 |
| Quest log | `/quests` | Both | DM | 8 |
| City and district map | `/map`, `/map/[district]` | Laptop | DM | 8 |
| Player view | `/play`, /display | Players’ phones; TV for the display | Open; player login optional | 3 (as today), 8 (fill-in map) |

### Home

The clock and days left, where the party is (scale and place), the fight in progress if any, and the last five events with undo on the newest. Links to the current crawl’s binder and brief.

### Tracker (phone)

Three tabs, thumb-sized controls, dark by default.

- **Fight.** Load an encounter from the binder’s list, a room card’s **Start encounter**, or the wander roll’s result. Players are preloaded from the D&D Beyond exports and each enter their own initiative; all NPCs share one roll unless the encounter is marked special. HP, AC and conditions per combatant; damage and healing by tapping a number. The multiplier preset can change mid-fight and the difficulty readout updates. When the fight ends, one loot roll for the encounter (not one per body), then the room is marked cleared.
- **Rounds.** The dungeon round tracker: 10-minute rounds, +1 for each Study, Find, scouting action or short search. Every 6 rounds (an hour) and after a loud event it asks “roll now?”; Ian taps to roll or dismiss. Time spent goes on the campaign clock. A visible pool of dice shows the risk building, for the players to see.
- **Near.** What is around the party and coming: the look-ahead list as text, alarms raised, timers running, wandering threats in play, loot left in rooms already entered. This is “track the world, not the party”.

### Binder (laptop)

The crawl map fills the screen, with floor tabs, layer toggles, the look-ahead ring and the mat window. Tapping a room opens its card. A side list (collapsed by default) holds the crawl’s encounters, each with **Send to tracker**, and the roll buttons: wander, search loot (d20 per floor), reaction. The level checklist (every fact, item, ally, secret, shortcut and the token, ticked as found) opens as a panel. Print mode gives mat sheets and room cards.

### Prep brief

The generated one-page brief for the crawl (see Brief template), about a 10-minute read, with the spine highlighted on a small map of all three floors. Printable.

### Quest log

Pinned quests at the top, each with goal, current step, where (pins that open the map), giver, clock and status; done steps stay as a short trail. Facts found sit under the quest they serve. The player view shows only title, goal, current step and pins. It replaces the discovery screen; HM ticks carry over.

### City and district map

The same map component at city scale. The city level shows districts and travel times with the d6 travel roll; the district level shows streets and buildings from the atlas, building cards with hours read from the clock, and the relationship track on each keeper. Built after the pilot is played.

### Player view

Two player views from the same player projection. The **table display** (`/display`, no login) is today’s player window, moved over at milestone 3. The **player view** (`/play`, open; an optional login adds personal items) is each player’s phone: the fill-in map (only entered and peeked places, street names filled in as they are walked), the player quest log, their character, and handouts sent to them. Both arrive at milestone 8; until then players use the table display.

## Carters’ Hall pilot

The pilot is one crawl file, `content/crawls/carters-hall.json`, plus the slice of the East Ward the party walks to reach it. Claude drafts the site’s lore and Ian reviews it (Ian, Dec 19); story text Ian has not reviewed is marked as a draft.

### Edge, the guide NPC

Every crawl has an optional guide: an NPC Ian plays, whom he can add to the party or leave out. The guide is there to help the table, not to fight: pointing at things worth a look (“Edge sees something over here”), nudging toward a lead when play stalls, and giving reasons to study a room. For the pilot and the crawls after it, the guide is Edge (Edrin Hale), who returns.

In the data, a crawl names its guide, and rooms and problem cards can carry a **guide line**: what the guide notices, remembers or suggests there. Guide lines show on the room card only when the guide is with the party (a toggle on the tracker). The guide is not counted in the encounter budget.

### The crawl

| Part | Target | Notes |
| --- | --- | --- |
| Rooms | 16 to 20 on 3 floors, plus side passages | Floor 1 is the way in, floor 3 holds the captives |
| Spine | 6 to 8 rooms from either entrance to the captives | Reachable in one 4-hour session |
| Entrances | 2 | The “lower stores” key tag opens a hidden door in the hall (the party searched the five floors above ground and found no door, so it must be hidden or below); the North Freight Street drain |
| Climax | The three living captives (HM-06) | The guardian (strong, lair actions, no legendary resistance) is the obstacle; at least two ways to get the captives out |
| Planned fights | 3 to 5, random not counted | Budgeted for two level 6 PCs; each pinned group has a “doing” and a reaction |
| Traps | 3 or 4 | Each with a tell, its own DC (12 to 16); one usable against enemies |
| Hazards | 1 or 2 | Rising water, bad air or a collapsing walkway |
| Secrets | 2 secret doors, 1 secret room, 1 hidden cache | Varied DCs, found through Notice, Study, Find |
| Shortcuts | 1 or 2 | One opens from the far side; one skips ahead at a price |
| Loops | At least 2, plus two ways down to floor 3 and one secret route |  |
| People to beguile | 2 or 3, at least one talker per floor | Want, offer, what they know, what wins them over, one personal question |
| Ally | 1 | Call for Kin, once |
| Small quests | 1 or 2 | Reward is access, aid or an item |
| Problem cards | 3 or 4 physical obstacles | Goal, obstacle, how it works, tools nearby, what their gear does, fallback with a cost |
| Light puzzles | 1 or 2 | Hints prepared; a way to force past at a cost |
| Treasure | About 300 gp | Plus fun utility items, not damage boosts; counts Voss’s armory |
| Keepsake | 1 token | A small edge at the final rite |
| Lore deck | 6 to 10 facts | Plot facts get three carriers each |
| Tables | Wander (3d6 overloaded), search loot (d20 per floor), loot per encounter |  |
| Run notes | Situation card, entry beat, nudge list, spotlight lines per character, one safe rest spot |  |

### How it gets made

1. Draft each floor’s layout with the seeded generator from `hud/lib/lair.js` (6 to 7 rooms a floor), keeping the seed.
2. Mark the spine, loops, entrances and stairs, and stock rooms by the B/X ratio (a third fights or creatures, a sixth traps, a sixth special, a third quiet rooms full of things to notice).
3. Write the contents to the design rules, using the drafted lore once Ian’s reviewed it.
4. `npm run check-content` passes; Ian reviews the brief and the binder, then the crawl is marked ready.

The Hollow Descent’s `gen2.js` and `render2.js` are reference only, if Ian supplies them.

### The ward slice

Only what the pilot walks through, as Place and Person records in `content/districts/east-ward.json`: the Central Watch House, The Bent Nail, the two homes, Eastgate Carters’ Hall, and the ready-check shops (Street Lantern Store, Glass and Lamp, Miners’ Supply, Leatherworker, Old Town Provisioner, Tailor and Cloth). Their cards work from the Home screen before the district map exists. This waits on the city plan’s open questions (tavern, guardhouse, home addresses).

## Build order and acceptance

Ten milestones (0 to 9), each ending with something Ian approves or plays. Coding starts at milestone 3, after the mockups are approved. Carters’ Hall content runs in parallel from milestone 1 and must be ready by milestone 7.

| # | Milestone | Delivers | Done when |
| --- | --- | --- | --- |
| 0 | Decisions | This spec approved; AGENTS.md updated; open questions below answered | Ian approves |
| 1 | Data format | JSON Schemas for the eight records, the validator, the stat-line library from the Combat Toolkit, the shared tables | `check-content` passes on a sample crawl; Ian approves the stat lines |
| 2 | Mockups | Static mockups in one visual system: the map (crawl and district), the card, the tracker on a phone, the brief | Ian approves the look and the layout |
| 3 | Foundation | Pi install, LAN binding, DM and player accounts, deny-by-default hook, player projection, event store and clock, SSE, content loader, Home screen | Phone signs in over Wi-Fi; every DM route answers 401 signed out or as a player; the leak test passes |
| 4 | Tracker | Fight, Rounds and Near tabs; party from the D&D Beyond exports; multipliers and difficulty readout | A full sample fight and an hour of rounds run on the phone, mirrored on the laptop within a second |
| 5 | Binder | Crawl map with fog, look-ahead ring, layers, floor tabs, mat window, room cards, Send to tracker, rolls, level checklist, print | Ian walks Carters’ Hall floor 1 on the laptop and loads a fight on the phone from it |
| 6 | Prep brief | Generated brief page, printable | Ian reads the Carters’ Hall brief in about 10 minutes and needs nothing else to start |
| 7 | Pilot | Carters’ Hall played at the table | Tuning notes: rooms seen, fight length for two PCs, how often the wander roll fired, what the players chased |
| 8 | City scale | District and city map, building cards with hours, relationship track, quest log replacing the discovery screen, player fill-in map | The ward slice plays from the map; discovery ticks have moved into the quest log intact |
| 9 | Next crawl | One crawl file per site, only when the party heads there | Same checks as the pilot |

### Testing

- Unit tests with `node --test`, as `app/` does today: validator, event store and undo, clock and days left, multipliers and XP budget, the 3d6 wander roll, the projection allowlist.
- The leak test: every open route and API is requested without a session and must contain no DM-only field and none of a list of known secret strings from the content files.
- `npm run smoke` grows to cover login, a fight, a roll and the player page on throwaway data.
- A browser check at a phone viewport (Playwright, already on the build machine) for the tracker’s tap targets and the binder’s map, run before each milestone is shown to Ian.
- Tests are re-run only on what failed while fixing; the full suite runs before each push.

## Repo rules and open questions

### AGENTS.md changes (approved by Ian, Dec 19)

- **Who builds.** This project (Claude) builds the table tools in `app/` and the content in `content/`. Wren’s row and the Hermes handoff note are marked as paused for this work.
- **New area.** `content/` holds prep data for the tools. Its records link to Notion by ID; Notion stays canon for story, and anything played goes back to the Run Sheet.
- **Network rule.** `app/` may listen on the home network only behind the login, with a deny-by-default route check and player data built by projection. Contract 5 (“relative paths only”) still holds.
- **Commit prefix** `claude:` for this project.
- **Keys.** `BW_DM_PASSWORD`, `BW_HOST` and `BW_OPEN_DISPLAY` are added to `.env.example` as names only.
- **Scene art filing** in `assets/` stays C-Two’s unless Ian says otherwise.

### Workflow

Each milestone lands as one pull request from this project’s branch, and Ian merges it (Ian, Dec 19). This replaces AGENTS.md’s “push straight to `main`” for this project’s work. The Pi runs `git pull` and `install.sh` after a merge.

### Decisions

Decided by Ian on Dec 19:

- Content lives in `content/` as JSON, linked to Notion by ID.
- The AGENTS.md changes above are approved.
- One pull request per milestone, merged by Ian.
- Pilot party: two level 6 PCs. Merriweather comes back (settled at the table). Edge returns as Ian’s optional guide NPC (see Carters’ Hall pilot).
- Level 6 XP thresholds: about 600 Low, 1,000 Moderate, 1,400 High per character.
- Carters’ Hall lore: Claude drafts it, Ian reviews.
- Ward slice: The Bent Nail is the tavern, the Central Watch House is the guardhouse, and the proposed home addresses work. The existing interactive map is retconned to fit the smaller district; its concepts stay.
- A Notion token moves to the server later, for automatic write-back.
- Plain HTTP on the home Wi-Fi, local only.
- The Pi 5 starts on its 16 GB SD card.
- The table display is open; only DM pages need a login.

### Open questions

- [ ] Did the Woodgate Aid House earn a keepsake token? Each crawl yields one keepsake that gives a small edge at the final ritual. The Aid House was cleared before that idea existed, so the question is whether the party gets one for it retroactively.
- [ ] Can Ian supply `gen2.js` and `render2.js` for reference?
- [ ] District name: “East Ward” is a working name.

## Sources

- [Brackenwall plans: cohesion review](https://claude.ai/artifact/5xMU9h4QY1eP5ThQQZmDef) (merges and decisions approved Dec 19)
- [Ritual site dungeons: research and plan](https://claude.ai/artifact/RckrirX3tNrnx84suh7cqg)
- [The East Ward: a living home district (plan)](https://claude.ai/artifact/RHjkBZstSVEGXbFBckkhQU)
- Repo [rp-dnd-brackenwall](https://github.com/Fryymann/rp-dnd-brackenwall) at `587e3d5`: `AGENTS.md`, `app/README.md`, `app/src/lib/server/store.js`, `hud/lib/lair.js`, `docs/2026-12-05-one-dm-screen-design.md`, `docs/2026-12-10-lair-generator-design.md`, `assets/ASSET-INDEX.md`
