# The table app

Ian's table tools, served from the Raspberry Pi 5 (or Callisto) to phones and laptops on the
home Wi-Fi over plain HTTP. It works with the internet off. Nothing is read from or sent to
Notion yet.

Build spec: [`docs/2026-12-19-table-tools-build-spec.md`](../docs/2026-12-19-table-tools-build-spec.md).

| Page | Who | What |
| --- | --- | --- |
| `/` Home | DM | clock and bell, party, what just happened (undo), crawls, content status, player sign-ins |
| `/place/<id>` | DM | a building or home card from the district file |
| `/binder`, `/crawl/<id>` | DM | the crawl map, the room panel, dungeon time, rolls, encounters and the level checklist; `/crawl/<id>/print` for paper; `/crawl/<id>/brief` for the one-page prep brief |
| `/tracker` | DM | Fight, Rounds and Near; three tabs on a phone, three columns on a laptop |
| `/discoveries` | DM | the discovery tracker |
| `/map/<district>` | DM | the district map: every door and street, open or shut by the clock; tap for its card, move the party, mark what players have seen, knock on any door, show it on the table display |
| `/map` | DM | the city picture: put the party marker on it |
| `/display` | open | the table display: the city picture and marker, or the district map when the DM shows it, plus the turn order during a fight (`BW_OPEN_DISPLAY=0` puts it behind the DM sign-in) |
| `/play` | open | the players' phone view: the turn order during a fight, day, time, the district map (walked streets and seen places only), places they have seen |
| `/api/v1/…` | API key | data for other programs, such as a player's own character sheet: see [The API](#the-api) |

Everything is DM only unless [`src/lib/access.js`](src/lib/access.js) lists it as open. Player
screens are sent only what [`src/lib/server/projection.js`](src/lib/server/projection.js) allows.

## Install (Pi 5 or Callisto)

Needs Node 24 or newer. Make `app/.env` first (it is git-ignored; key names are in
[`../.env.example`](../.env.example)):

```bash
BW_DM_PASSWORD=<a password for the DM sign-in>
BW_HOST=0.0.0.0
```

```bash
bash app/scripts/install.sh
```

That builds the app, runs it as a service that starts at boot and after a crash, sets a nightly
database backup, checks it answers, and prints the addresses to open (and a QR code for the
player view if `qrencode` is installed). On the Pi the address is `http://<hostname>.local:4850`.
Leave `BW_HOST` out to keep it on that machine only.

Sign in as **DM** with the password. Changing `BW_DM_PASSWORD` and running the install again
changes the password. **Sign out everywhere** on Home ends every sign-in on every device.
Player sign-ins are optional; players see the same open view either way.

The first time, tick what the party already knows, then press **Done setting up**. Everything
ticked before that is recorded as "before tracking".

## With Docker, or reached from outside

[`deploy/home`](../deploy/home/README.md) runs the app in containers beside other services, and can give
it an HTTPS address for callers from outside, such as Ryan's character sheet.

## Update

```bash
git pull
bash app/scripts/install.sh
```

## At the table

- Open it and pick up where you left off. There is nothing to start or end.
- Only the box ticks a discovery.
- Ticking and typing save by themselves. The top right says **Saved**; a red **NOT SAVED** bar
  means the app is not answering, and it keeps retrying while the page stays open.
- Changes are dated so you can see when something was learned. A change more than 12 hours after
  the previous one counts as a new day of play.

## The player map

The table display, with a marker for where the party is.

1. In the app, press **Party map**. Click the map where the party is, or type a place into **Jump to a place** (a jump is close, not exact; click to fix it). A label is optional and is shown to the players.
2. Press **Open player window** (or **Display** in the top bar), or open `/display` on the TV or a second monitor. It follows at once, with no need to reload; so does `/play` on the players' phones.
3. **Remove marker** takes the marker off the players' screen.

The player window is sent only the picture and the marker (and its label). It never receives place names or IDs, the outline, or any DM text. The picture is `assets/Working/A-v4-brackenwall-illustrated.png`, set by `BW_PLAYER_MAP`. The marker is kept in `app/data/party-location.json`, so it survives a restart.

## The clock and undo

Home shows the campaign day and time and the days left to the bell. **+10 min**, **+1 hour** and
**+8 hours** move it on; **Set the clock…** and **Set the bell…** set them. Every change is an
entry in an append-only log (`app/data/brackenwall.db`), listed under **Just happened**: the
newest can be undone, and an undo is logged too, so nothing is ever erased.

## The binder

**Binder** opens the crawl the party is in (or the only one), with the party's room open in the
room panel on the right: the panel never covers the map. Floors are tabs (keys 1, 2, 3), **Traps**,
**Secrets**, **Loot**, **People** and **Details** are layers you switch on, and the map zooms
(the − / + buttons, or keys + − 0). Rooms the party has seen draw light grid lines so the squares
can be counted. Hover any **?** for help.

- **The room panel** (click a room) reads top to bottom as the party walks in: the size to draw,
  the light, the footing and whether it is safe to rest; green **Say it now** (what anyone walking
  in notices, plus sound, smell and air); gold **Point it out** (a detail that should make them
  look closer, and what it leads to); blue **Only on a check** (what they do, the roll and the time,
  with **Mark passed**, which also ticks what it gives); red **Trap / Hazard** (where, what trips
  it, the effect, the tell, what comes after, **Mark sprung**); obstacles and secrets; who is here
  (the fight with **Start this fight**, and each person: how to play them, what they ask, want,
  will tell and are won over by); **Exits**, written from inside this room; **Loot** with a found
  box per item; and **Yours alone** (the DM's notes). It also sets the fog and moves the party.
- **Click a door** on the map to open its room at that exit, lit; click an exit in the panel to
  light its door on the map. Open passages with nothing to open or shut are drawn as gaps.
  **Click a red trap square** to jump to the trap in the panel.
- **Dungeon time** sits under the map: the round, time below, the risk pool and when the next
  wander roll is due, the +1 round buttons, Loud event, Roll wander and the roll's result. These
  are the tracker's Rounds, so both agree.
- **Drag the party marker** into a room to move the party there and mark it entered. Rooms one
  step away show a peek: who is there, what you hear, or the lock.
- **Mat window** puts a 25 × 25 frame on the floor (the outer 2 squares stay clear, as on the HUD's
  lair sheets). Drag it, and it lists where each room starts: "Grain store: column 12, row 10".
- **Rolls and checklist** (the panel's second tab): Wander, Search (the floor's
  `T-<floor>-SEARCH` table, else the crawl's, else the curios) and Reaction rolls; this floor's
  encounters with **Send** to the tracker; the level checklist (facts, items, secrets, shortcuts,
  the keepsake), ticked as found.
- **Print** opens each floor whole, the mat sheets that cover it, and every room card, ready for
  paper.

## The prep brief

**Brief** (on the binder, and beside each crawl on Home) is one printable letter page made from the
crawl's records each time it opens, so nothing on it is written twice by hand: the situation (the
crawl's first three sentences), every floor small with the spine numbered from the first entrance
(E entrance, R rest, ★ climax), who is here with XP for the party, the climax and its other ways,
what can be learned (with the outline beats each fact supports), prizes, danger (traps, hazards,
the wander table, locked doors), spotlights per character, and lines for when play stalls. A crawl
that is not approved prints with a red "draft lore" mark. Edit the JSON, press **Reload content**
on Home, and the brief follows.

## The tracker

Open **Tracker** on the phone. Everything on it goes through the same log as the clock, so the
laptop shows the same fight within a second, and **Just happened** on Home can undo the newest step.

- **Fight.** Start an encounter from the list, or build one from the stat lines. Barklar and
  Merriweather come in from their D&D Beyond exports (`content/library/people.json` links them);
  the players each say their initiative, and all the NPCs share one roll. Tap a row (or a lettered
  member of a group) and use −1, −5, −10, **Type** or +5; **Conditions** toggles them. Quick,
  Standard and Hard rescale the NPCs mid-fight and the XP readout follows. **End fight · loot** rolls
  the encounter's loot once and marks its room cleared.
- **Party numbers.** The exports are level 5 (Nov 28), so AC and HP are estimates, marked as such
  on the Fight tab's party list. **Edit** sets the real numbers; a fresh level 6 export also fixes them.
- **Rounds.** Each Study, Find, scout, search or move is a 10-minute round on the campaign clock.
  Every 6 rounds, or after **Loud event**, it asks whether to roll for wanderers (3d6 on the
  crawl's `T-<crawl>-WANDER` table); a result can start a fight or go on the Near list. The risk
  pool also shows on the table display.
- **Near.** Exits from the party's room with their scouting lines, alarms and timers you add, loot
  left in rooms already entered, and the guide switch (Edge).

Carters' Hall's encounters are in the list. `BW_SAMPLES=1` adds the sample crawl's too.

## The East Ward

The party's home district, `content/districts/east-ward.json`: 21 atlas blocks from Market Street to
the wall, Manor Street to Tidewall Lane; ten streets, each with a feel, a sound, a regular and where
its name shows; the 22 venues of the ward plan with hours and keepers; the two homes; a d20 knock
table (`T-EW-KNOCK`) for any other door; the five-day changes to the bell; and the ready check
(Warm, Fed, Watered, Lit). All draft until Ian adopts it.

**The district map** (`/map/EW`, Map in the top bar) draws every footprint and street straight from
the street atlas (`assets/DM-Only/A-v4-street-atlas.coords.json` and the footprints in
`assets/Working/A-v4-street-atlas.svg`), so there is no map art to keep in step. Venues are gold
when open and brown when shut by the campaign clock, homes are teal, Carters' Hall has a red edge.
Tap a door or a street for its card:

- **Move the party here** puts the party there and marks it entered.
- **Unseen / Glimpsed / Entered** is what the players have seen. A glimpsed or entered street gets
  its name on the players' map; a glimpsed or entered building gets its name and a colour.
- **Show all names to players** puts every street name and every building with a card (shops, the
  tavern, the watch, the homes) on the players' map in one tap, colour-coded by type; **Hide all names**
  takes them off. One undo on Home reverts either.
- A door with no card offers **Knock (d20)**, logged with the other rolls.
- **Stop: +10 min** advances the clock for a stop on a walk. The line under the title shows how the
  ward looks with the days left to the bell, and **Ready check and walking the ward** opens the
  prompts for a supply run.
- **Room detail**: a crawl room's `props` (furniture, debris, water, holes, stairs; cells inside the
  room) are drawn on the binder map under the **Details** layer, and its `senses` (light, sound,
  smell, air) show on the room card as quick prompts. check-content refuses a prop off the floor.
- **Room panel fields:** `say` (Say it now), `hints` ({text, leads}: Point it out), `footing` and
  `rest` on rooms; `action` on a Notice / Study / Find layer (what the players do, shown instead
  of the step's name); `at` / `w` / `h` (cells from the room's corner, like props), `where`,
  `trigger` and `after` on a trap or hazard; `look` on an exit (how it looks from this side). A
  layer is ticked passed as `<room>-L1..`, another check as `<room>-K1..`. check-content refuses a
  trap cell off the floor.
- **Stat blocks in the tracker**: tapping a foe's row (or its turn coming up) shows its full stat
  block under the order, with the fight's preset applied: AC, HP, speed, saves, traits, actions
  with fixed damage, the special move, lair actions, tactics and morale.
- **Body loot** (from the Hollow Descent tracker): a downed foe can be searched once, from its HP
  panel (**Search the body**) or **Search all N bodies** above the order. A stat line's `loot` gives a
  chance of coins and a chance per item. The box keeps a running total, and the fight's end records it
  with the last fight. Keep expected values small: the site treasure budget is about 300 gp.
- **During a fight** the table display and phones show the turn order, who is acting, and how hurt
  each foe looks in words (Unhurt, Scratched over 75%, Wounded over 50%, Bloodied over 25%, Near
  death, Down), never numbers. Foes go by their stat line's `player.name`. Only rows with
  initiative appear. **Players see it ✓** in the tracker header hides or shows it.
- **Show on table display** switches `/display` from the city picture to the district map. Players'
  phones (`/play`) show the district whenever it is on the display or the party is in it.

Players get footprints and street lines with no names, no atlas addresses and no DM text: only the
names of streets they have walked and places they have seen (`projection.js`, covered by the leak
tests). Building cards are also at `/place/<atlas id>`.

## Shops

A building with a `shop` block shows a shop card on its page (`/place/<id>`), above "For sale".

- **Old Mags (fence).** Price helper: pick an item from the back room (or type a book price), set how
  known the party is (Unknown, Known +25%, Famous or the mayor's people +50%; remembered on this
  device), type her mood roll. Under 10 is +25%, 10 to 14 the asking price, 15 to 19 25% off, 20 or
  more half price. "Sold at" marks the line sold and writes it to "Old Mags remembers". When a boat
  comes in, roll stock (1d4+1 lines from `T-EW-MAGS-STOCK`), then roll the next boat (2d6 days on
  the clock). Every line shows its creative use.
- **Standard shops** (The Lantern & Quill first): counter at book price, the relationship steps and
  what each unlocks, a haggle helper (Persuasion against DC 15 / 13 / 11 / 9 by step: meet it for
  10% off, beat it by 5 for 20% off, a natural 1 offends), and a special slot: put one item out
  when you want to give the party something.
- Events: `shop.stock`, `shop.sold`, `shop.boat`, `shop.special`, `shop.remember`. Players never
  see shop state.
- Places outside the East Ward (The Lantern & Quill, `content/town/`) are listed on Home under
  "Elsewhere in town".

## Carters' Hall

The pilot crawl is `content/crawls/carters-hall.json`: three floors (the Lower Stores, the Drivers'
Rest, the Waystone), 18 rooms, two ways in (the lower stores key's hidden arch, and the North
Freight Street culvert), spines of 7 and 8 rooms to the captives' vault, five planned fights, four
traps, two hazards, four secrets, two shortcuts, three people to talk to, the Hesketh plaque and
Pim quests, nine lore facts, about 300 gp, and Ansel's harness bell. It is built from the lore Ian
approved on Dec 19 and stays `draft` until he has read the binder and the brief.

## The API

For programs outside the app. Every request sends a key: `Authorization: Bearer <key>`. All answers
are JSON; an error is `{ "error": "what went wrong" }`. Web pages on any site may call it.

| Request | Answer |
| --- | --- |
| `GET /api/v1/characters` | `{ "characters": [{ "id", "name", "player", "className", "level", "exportedAt" }] }` |
| `GET /api/v1/characters/<id>` | the newest D&D Beyond export of that character, exactly as exported; `<id>` is the D&D Beyond character ID |

```bash
curl -H "Authorization: Bearer $KEY" http://brackenwall.local:4850/api/v1/characters/173864588
```

`401` means the key is missing or wrong, `404` that no player character has that ID. An export is
about 800 KB: keep the `ETag` it came with and send it back as `If-None-Match`, and the answer is an
empty `304` until there is a newer export.

Only player characters are served (people with a `pc` block in `content/library/people.json`), never
the DM's on-hand characters. New exports show after a restart or **Reload content** on Home.

**Keys.** Make one with `openssl rand -hex 24` and add it to `BW_API_KEYS` as `ryan:<key>`, with
commas between several, then restart. Remove it and restart to turn it off. A key opens `/api/v1`
only, never a DM page. A key written into a web page can be read by anyone who opens that page.

**Adding an endpoint.** Put it under `src/routes/api/v1/`; the key check and cross-site headers
already cover that path. Build the answer from named player-safe fields, as `characters.js` and
`projection.js` do, and add it to the smoke test. Change `v1` answers only by adding fields.

## Where it is saved

In `app/data/`: `brackenwall.db` (sign-ins and the event log), `tracker.db` (discoveries) and
`party-location.json`. None of it is in git, and `git pull` leaves it alone. `npm run backup`
(nightly, once installed) copies all three to `app/data/backups/` and keeps the newest 14 of each.

## Change the outline

Edit [`outline/active.md`](outline/active.md), then press **Refresh** in the app. Only the
"Active plot outline" section is read: `### [HM-L1] Layer title`, then numbered discoveries
written `[HM-01] **Label:** detail`.

**An ID never changes and is never reused.** Ticks and notes are filed under it, so rewording and
reordering are safe. A discovery you remove is listed at the bottom of the screen with its ticks.
If the file has a mistake, the app says what it is and keeps showing the last good copy.

## For developers

```bash
npm install
npm test            # unit tests
npm run build
npm run smoke       # the built app end to end, on throwaway data (sign-in, locks, leaks, live updates)
npm start           # the built app on this machine only, http://127.0.0.1:4850
npm run dev         # http://127.0.0.1:4850
```

| Setting | Default |
| --- | --- |
| `BW_DM_PASSWORD` | none: no DM sign-in until it is set |
| `BW_HOST` | `127.0.0.1`; `0.0.0.0` for the home network |
| `PORT` | `4850` |
| `BW_OPEN_DISPLAY` | `1`; `0` puts `/display` behind the DM sign-in |
| `BW_PUBLIC_PORT` | none; a second port for an HTTPS proxy that lets in callers from outside, as [`deploy/home`](../deploy/home/README.md) sets it. On it, `/display` and `/play` need a sign-in |
| `BW_API_KEYS` | none: only the DM can use `/api/v1`; `name:key,name:key` |
| `BW_CONTENT_DIR` | `../content` |
| `BW_EXPORTS_DIR` | `../dnd_beyond_exports` |
| `BW_SAMPLES` | `0`; `1` also loads `content/samples/` to try the tracker |
| `BW_DATA_DIR` | `data` (never committed) |
| `BW_OUTLINE` | `outline/active.md` |
| `BW_PLAYER_MAP` | `../assets/Working/A-v4-brackenwall-illustrated.png` |
| `BW_ATLAS_COORDS` | `../assets/DM-Only/A-v4-street-atlas.coords.json` (read only to list places for the jump box) |

## Prep content

The tools' prep data (crawls, stat lines, tables, facts) lives in [`content/`](../content/README.md)
as JSON. `npm run check-content` validates it; `npm test` runs that check too.
