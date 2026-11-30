# Brackenwall at the table: local service, place prep, and the map as the console — design

Status: DRAFT, for Ian's approval. Written by Clyde, 2026-11-29, from the post-session review of
the first table session (2026-11-28).

## Why

**Ian's goal: no interruptions to play for looking things up.** At the first session the
interactive atlas was the tool he used most, because it kept him present at the table: it showed
where the party was. Things broke down when he had to leave it:

- **Digging through Notion chat.** He asked Noti for encounters and improvised content during
  play. The answers were good but stayed in the chat window, so finding them again meant
  scrolling history. "What was that note that was supposed to be found in this room? Now
  they're finally here."
- **Notion pages are walls of text.** Prep exists, but not in a form he can read at a glance.
- **People & Places in the HUD** mixed two kinds of card in no clear order, so he used Ctrl+F.

How Ian runs a game (his words, paraphrased): he is good at riffing off something concrete and at
improvising from what the players do, but not at inventing a whole situation and its connections
from nothing at the table. So the tools must hand him **prepared possibilities with seeds to
riff on**, never a script. "I don't want the system to run the game for me. I want it to support
me in making my decisions." The city is open: the party goes where it wants.

So the prep shifts from "what will happen" to "what could happen, here".

**What we are building (Ian, 2026-11-29): a campaign module, run interactively.** It is laid out
like a published adventure module: a keyed map, keyed entries per place, NPC and monster
appendices. But it is linked rather than cross-referenced, it shows what is relevant to where the
party is now, and its authors keep it current as play moves on. Its format borrows from published
modules across tabletop games; see `docs/2026-11-29-module-format-research.md`.

| In a printed module | Here |
| --- | --- |
| The keyed map | The interactive map, keyed from Place Prep |
| Keyed entries: read-aloud, what's here, checks, developments | The map's "what's here" panel |
| Monster appendix, NPC sidebars | The HUD, plus stat blocks on the card |
| The manuscript | Notion |
| The author | Noti before the session, Claude on Callisto during it |

## Roles (Ian, 2026-11-29)

- **Interactive map** (Codex's atlas): **where Ian runs the session.** It shows where the party
  is, what could happen around them by day or night, and travel between places. Ian marks and
  adds things here. It offers options; Ian decides what happens.
- **HUD** (Clyde): **lookup and reference** for everything: rules, spells, Wild Shapes, species,
  bestiary, people, places, cards. Ian reads it; he doesn't run the session from it.
- **Notion** (Noti): **the backend.** Canon, all data, prep. Noti oversees the databases and the
  prep. Ian doesn't open it at the table.
- **Local service** (Clyde, new): keeps one local copy of the data in sync with Notion in the
  background, and serves the map and the HUD. Notion stays canon.
- **Claude on Callisto:** Ian's coding agent beside him during play. It adds what comes up (a
  stat block for an invented NPC, a new "to find" row) so it appears on screen. It doesn't
  change canon pages.
- **Codex:** builds the map's panels, area circles, day/night and travel.

## Already built at the table (Claude on Callisto, 2026-11-28)

During the first session, Claude on Callisto added to the HUD on Ian's requests. This is the
"coding agent on the side" pattern working, and this design builds on it:

- **Investigation by zone** (`docs/2026-11-28-hud-investigation-zones-design.md`): an
  Investigation view in Encounters. Per location: opening beat, people and what they know,
  clues and where they point, a Day/Night view toggle, Surface and Below cards for the six
  ritual sites, colour-coded zones, a pinned live scene, and outcome flags (entrance found, clue
  found, connection understood) saved in this browser only. West Quay is written end to end.
  Its prep is hand-written in `hud/data/zones.js` with source tags, **not in Notion**.
- **Collateral Damage** database and HUD panel: a second, narrowly scoped HUD write.
- **Wild Shape panel** for Barklar (Josh's druid), from `hud/data/wildshape.js`.

How they fold in:

- **zones.js is Place Prep in prototype form.** Its beats, clues ("where they point" = Ties
  to), people ("what they know") and Day/Night map directly onto Place Prep rows. In phase 1 Noti
  moves its content into Place Prep (West Quay first; the Proposed items go in as Draft for Ian
  to adopt or drop), and the Investigation view reads Place Prep. Its zone colours become Areas
  or a tag, and its ring overlay becomes a DM-only map layer (Codex).
- **The service's Notion writes are the HUD's writes today:** the clock row and Collateral
  Damage rows, each with the existing guards. Nothing else.
- Wild Shape and Collateral Damage stay HUD panels.
- Its outcome flags become the single "used at table" tick set from the map, and its pinned
  live scene is the map's party marker.

## Goals

1. At the table, Ian never opens Notion. Everything prepped for where the party is sits **one
   click away on the map**.
2. Prep is organised **by place**: what can be found, what could happen, who is around, each as
   a short table row with a hook to riff on.
3. Travelling from A to B on the map offers **options** (story-linked and random, combat and
   not), filtered by the time of day. Ian picks one or none.
4. Opening an option shows its **stat blocks** right there.
5. Something Claude on Callisto adds to Notion mid-game **appears on the open map and HUD within
   seconds, with no refresh**.
6. The HUD and the map read **one local copy** of the data, not separate Notion pulls.
7. Groundwork for a later **player page** on the home Wi-Fi, without building it now.

## Non-goals (for now)

- Player pages on the LAN. Only the groundwork in "Visibility" below.
- A full session tracker. Notion's session logs remain the record of play. The one play state
  is a single "used at table" tick per prep row, set from the map (section 4).
- Building out the city and the story's connective tissue. That is Ian and Noti's work; this
  design gives it a place to land.
- Moving NPCs from the NPC Cards page into a database. Possible later; Noti's call.
- A hosted (internet) deployment.

## Anti-goals (a failure even if it works)

- The system picks or rolls what happens without Ian asking.
- One road: prep phrased as "when they get here, X happens".
- DM-only material reaching a player screen, or being hidden only with CSS.
- The service becoming a second source of truth that drifts from Notion.
- Ian having to start, babysit or fix infrastructure mid-session.

## Approaches considered

**Where the data lives at the table** (Ian chose A, 2026-11-29):

- **A. Local service (chosen).** A small program on the machine Ian DMs from keeps one local
  copy, syncs it with Notion in the background, serves the HUD and the map, and pushes changes to
  open pages. Mid-game additions appear by themselves. Costs one start-up step and retires the
  "no server" rule. Also the base for player pages on the home Wi-Fi later, which Ian wants.
- **B. One shared data file, no service.** One sync command writes a file both pages read.
  Simpler, keeps double-click, but every mid-game addition needs a sync plus a Refresh in both
  windows: exactly the interruption Ian wants gone.
- **C. Each page pulls Notion itself (today).** Two copies that drift, two token copies in the
  browser, and a 17 s Refresh.

**How prep is stored in Notion** (Ian chose one database, 2026-11-29):

- **One "Place Prep" database (chosen).** Every row is something to find, something that could
  happen, or someone who's around, linked to a building or an area. One place for Noti to prep,
  one place for the map to read.
- **Spread across existing databases** (encounters, items, NPCs, each given building links).
  Rejected: NPCs are headings on one page, not rows, so the map could not place them, and the
  map would join four sources.

## Design

### 1. The local service

- **Where:** a new top-level `server/` folder, owned by Clyde. Node 24, no dependencies, like
  `hud/`. It reuses `hud/lib/` (the Notion client, block and row readers, loaders) rather than
  copying it.
- **Start:** `npm start` in `server/`, plus a desktop shortcut on Callisto and Jupiter. It binds
  to `127.0.0.1` only (see Visibility for the later LAN mode).
- **Serves:** the HUD at `/hud/`, the map at `/map/`, and a JSON API. Both pages keep working
  from relative paths so the same files also open by double-click (fallback below).
- **Token:** read from the repo's `.env` on the machine. It never reaches the browser while the
  service runs.
- **The store:** one in-memory model of everything the HUD and map read (story page slices,
  NPC Cards, the clock, Place Prep rows, Areas, Building Index rows that prep refers to, Custom
  Cards, rules lists, D&D Beyond party data), persisted to a gitignored cache folder so a restart
  is instant and works offline.
- **Background sync:**
  - On start: load the cache, then a full pull.
  - Every ~10 s: query each prep-related database for rows edited since the last sync. Notion's
    `last_edited_time` is rounded to the minute, so the query window overlaps by two minutes and
    rows are compared before an update is announced.
  - Every ~30 s: check `last_edited_time` of the story pages; re-fetch a page only when it
    changed.
  - Rules libraries (about 1,000 rows): on start and every ~10 min, reusing unchanged text as
    `npm run rules` does now.
  - Respect Notion's rate limit (the existing client is sequential with 429 retry). If Notion is
    unreachable, keep serving the cache and show "offline since HH:MM" on both pages.
- **Live push:** pages subscribe to a server-sent event stream and redraw what changed. No
  reload, and the HUD keeps its open panel and search.
- **Writes:** the service writes to Notion only these, each guarded in code like the HUD's
  writes today:
  - the campaign clock row (conflict check, read-back);
  - Collateral Damage rows (guarded to that database);
  - **Place Prep, narrowly:** create a row from the map's Add form (Source = Table), set or
    clear a row's **Used at table** and **Table note**, and accept a Suggested row (Prep Status
    Draft → Ready). It never edits a row's prep text, never deletes, and never writes any other
    database or page;
  - **Leads, narrowly:** set a lead's Status to Reached or back to Open;
  - **Fronts, narrowly:** set a front's Status (Active, Stopped, Done). Ticking a portent is the
    Place Prep "Used at table" write above.

  Claude on Callisto writes larger prep with its own Notion tools; the service just notices.
- **Committed fallback snapshot:** `hud/data/snapshot.js` and `rules.js` stay committed so a
  `git pull` brings data to a machine. The service rewrites them only on an explicit
  `npm run snapshot`, not continuously, so the working tree stays clean.
- **Double-click fallback:** if the service isn't running, the HUD and the map open by
  double-click as today, from the committed snapshot. The HUD keeps its in-browser Refresh for
  this mode during the transition. The map shows streets and buildings without prep data and
  says "start the Brackenwall service for prep".

### 2. Place Prep database (Noti creates and owns)

"Brackenwall — Place Prep", under DM Headquarters. Proposed properties; Noti may adjust names,
and the contract is whatever she publishes:

| Property | Type | Meaning |
| --- | --- | --- |
| Name | title | Short name: "Lower stores key", "Vale runner tries the back door" |
| Kind | select | **Find**, **Could happen**, **Person**, **Secret** (no fixed place: drop it wherever it fits), **Now** (something now true here, after play), **Portent** (a step a front takes; section 2c), **Atmosphere** (a short sensory prompt for a place or floor), **Feature** (something to interact with: an object, exit or ordinary thing worth poking at), **Template** |
| Front | relation → Fronts | For a Portent: the front it belongs to |
| Step | number | For a Portent: its order within the front (1, 2, 3…) |
| Building | relation → Building Index | The exact building, when it has one |
| Area | relation → Areas | The area, for street-level rows and travel. Building and Area both blank = citywide |
| When | select | Day, Night, Any |
| Thread | select | Story (moves the plot) or Random |
| Plays as | multi-select | Combat, Social, Stealth, Investigation, Exploration, Skill check |
| Floor | text | For buildings with interior maps: the floor or scene-map ID it belongs to (e.g. `J`, `K`, "Floor 3") |
| Spot | text | Where inside the place, or what action reveals it: "clerk's desk", "coat on the hook" |
| Check | text | Skill or ability: "Investigation", "Perception", "in plain sight" |
| DC | number | |
| Result | text | For a Find: what the party learns or gets |
| Hook | text | What the players see or hear, as a prompt to riff on (Ian describes it himself; not boxed narration) |
| Ties to | text | The connections, worked out in prep: people, factions, other clues |
| Points to | relation → Leads | The lead(s) this clue, person or event points the party toward |
| Core | checkbox | A core clue, shown as **No roll**: found by anyone who takes a fitting action here; no roll can block it (GUMSHOE's rule). Check and DC then only decide how much extra they learn |
| Twist | text | Optional escalation |
| Wants | text | For a Person: what they want right now, so they act on the party |
| Creatures | relation → Open5e Bestiary | Stock stat blocks |
| Custom creatures | relation → Custom Cards | Homebrew stat blocks |
| Creature notes | text | Counts and tweaks: "3 bandits, 1 thug (the foreman)" |
| Layout | text | Scene-map ID from the asset index, e.g. `J`, `K` |
| Situation | text | DM-only notes and prep choices |
| Roaming d12 | number | Its number on the citywide roaming table, if any |
| Card ID | text | Stable key, never changed on rename |
| Prep Status | select | Draft, Ready, **No longer possible** (set when play has made it moot; hidden at the table) |
| Source | select | Prep, Table (added during play from the map), or Suggested (drafted by Claude on Callisto after something happened; Draft until Ian accepts it) |
| Used at table | checkbox | Ticked from the map: found, happened or met. The only play state |
| Table note | text | Optional one line from the map when ticking, e.g. "Merriweather pocketed it" |
| Player-safe | checkbox | Groundwork: this row's Hook (and, for a Find, its handout) may be shown to players |

- **The page body** holds long text: the handout as found ("the note says…"), read-aloud text,
  or tactics.
- **Templates:** rows of Kind Template (a quick NPC, a street event, a "what's in the drawer"
  find, stat-block stand-ins by CR) that Claude on Callisto or Noti duplicates and fills in.
  They never appear on the map.
- **Migration:** Noti moves the 24 City Encounters into Place Prep as Could happen rows, keeping
  Card IDs and the roaming d12 numbers, and converts the relevant entries of the Mystery
  Spine's "Optional clue network" into Find rows. The old database is marked superseded but kept.
  The HUD's Encounters panel switches to Place Prep.
- **People:** Person rows say where and when someone is around and what they want. Their full
  card stays on NPC Cards; the HUD matches by name.
- **Secrets** (from *Return of the Lazy Dungeon Master*): about ten per session, with no place.
  The map keeps a short "Secrets to drop" list visible, so a clue the party missed in one place
  can surface wherever they are.
- **Now** rows record what play changed ("back office burned, night 3", "Tavi owes the party a
  favour"). They sit at the top of the place's panel and on the person's HUD card.

### 2a. Leads (Noti creates and owns)

The plot's connective tissue: the conclusions the party can reach, each a node in the story.
Ian's first-session problem was exactly this: how the plot links together and how the players
find the events had got messy.

"Brackenwall — Leads", a small database:

| Property | Type | Meaning |
| --- | --- | --- |
| Lead | title | The conclusion, as the party would state it: "Vale Logistics moves people through the river landing" |
| Question | text | What the party is trying to find out: "Where do the missing go?" |
| Status | select | Open, Reached (ticked from the map's Leads list or by Claude on Callisto) |
| Opens | relation → Leads | Leads that make sense to pursue once this one is reached. Information, not a gate |
| Plays out at | relations → Building Index, Areas | Where acting on it takes the party |
| Truth | text | DM-only: what is really going on |

- **Clues point to leads** through Place Prep's *Points to*. A lead's clues are found anywhere:
  places, people, events, secrets.
- **The three-clue check** (the Alexandrian's Three Clue Rule): every Open lead should have at
  least three Ready, unused rows pointing to it, ideally in different places. The service
  computes this and the HUD shows a **Prep check** list before a session ("Who hired Stephen?
  1 clue left"). It is a prep aid for Ian and Noti, not shown during play.
- **At the table** the map shows the Open leads in a side list with their remaining clues, so
  Ian can see which threads are live and steer clues toward them.

### 2b. Closing the loop during play (Ian chose 1 + 3, 2026-11-29)

So that the map accounts for what just happened, without pre-wired branches:

1. **Ian records what changed:** ticks (found, happened, met), a one-line note, a **Now** row from
   the quick form, or a lead marked Reached.
2. **Claude on Callisto keeps the module current:** it sees those changes through the service (or
   Ian says what happened in a sentence), then marks rows that no longer make sense as **No
   longer possible**, adds **Now** rows, and drafts **one to three Suggested rows** that build on
   what just happened and point at open leads. They appear on the map in a **Suggested next**
   strip, marked as drafts. Ian accepts one with a click (it becomes Ready) or ignores it.
3. **After the session** Noti uses the ticks, Now rows, accepted suggestions and leads to write
   the session log and restock the prep.

Rejected: prep rows that open or close each other automatically (a choose-your-own-adventure
book). It railroads, and it only works where the outcome was predicted.

### 2c. Fronts (Ian, 2026-11-29: in this version)

From *Apocalypse World* fronts and *Blades in the Dark* clocks: the threats that move whether or
not the party deals with them, so the city acts on its own and NPCs come to the party. Clocks
are "a bid on the future, not a script": Ian advances them, and drops one when play derails it.

"Brackenwall — Fronts", a small database (Noti):

| Property | Type | Meaning |
| --- | --- | --- |
| Front | title | The threat: "Voss's ritual", "Vale Logistics", "Stephen" |
| Impulse | text | What it wants, in one line |
| Doom | text | What happens if every portent comes to pass |
| Status | select | Active, Stopped (the party derailed it), Done (the doom arrived) |
| Cast | text | Who acts for it |
| Truth | text | DM-only |

- **Portents are Place Prep rows** (Kind Portent, with Front and Step), three to six per front.
  So a portent can have a place or area, a hook, creatures and leads like any other row, and it
  lives in the same one prep database.
- **The current portent** is the lowest Step not yet ticked. Ticking it (Used at table, labelled
  **Happened**) advances the front. A portent that play has made moot is set No longer possible,
  and the next one becomes current.
- **On the map:** a **Fronts** side list shows each Active front with its progress (●●○○○) and
  its current portent. A current portent with a place also appears in that place's Could happen
  table, marked with its front, so the party can run into it.
- **Advancing is Ian's choice, prompted:** when Ian advances the clock (a new time of day or a
  new day), the map shows the Active fronts' current portents and asks which, if any, happened
  while the party was busy. Nothing advances on its own.
- **The festival countdown** on the campaign clock is the doom timer of Voss's ritual front; the
  Fronts list shows it beside that front.
- **Claude on Callisto** may suggest ticking a portent when play makes it likely ("they left the
  warehouse unguarded overnight"), and drafts Suggested rows from fronts too. It never ticks one.
- **After the session** Noti reviews fronts as part of restocking: rewrite upcoming portents
  that play has overtaken, stop or add fronts.

### 2d. Prep standard (Noti)

Before each session, prep is complete when it covers the eight steps of *Return of the Lazy
Dungeon Master*: review the characters, strong start, possible scenes, secrets and clues (about
ten), fantastic locations, important NPCs, relevant monsters, rewards. Each step has a home here:
Secrets and Find rows, Place Prep by area, Person rows, Creatures, and the Leads check.

### 3. Areas: a new stable-ID contract

- A small **"Brackenwall — Areas"** database (Noti): Area ID (`AR-01`…, never reused), Name,
  Bank, a one-line feel, and a **landmark**. Areas work like the districts of an urban crawl:
  each has its own table of Could happen rows, mixing generic city scenes, the area's notable
  people, and spill-over from neighbouring areas. Used rows drop out, so the Prep check also
  lists areas with fewer than three unused Could happen rows for Noti to restock.
- **Codex** gives each Area ID its geometry in the atlas data (a circle: centre and radius in
  map pixels, or a polygon later), as with building IDs today. Area IDs follow the AGENTS.md
  map-ID rules: stable, never reused, a redraw is a new version.
- Which areas exist is Ian and Noti's call during city build-out. Until then, there are none, and
  the map simply shows buildings and citywide rows.
- **A building belongs to every area whose shape contains its entrance point** (Clyde's call).
  Membership comes from the map geometry, so Noti needs no Building → Area relation and redrawing
  a circle needs no Notion edits. A building in two overlapping circles belongs to both.

### 4. The map as the console (Codex builds; Clyde supplies data and the HUD link)

Shaped with Noti's "table workflow proposal" (HUD Comms thread, 2026-11-29), adopted by Ian the
same day: the map shows what's here and lets Ian act; **full cards and stat blocks open in the
HUD window**, so the two stay separate windows Ian Alt-Tabs between.

- **Party marker and time of day** as now, plus the clock's time of day shown from the service.
  A **Day/Night preview** toggle lets Ian look at the night without changing the clock; changing
  the actual time goes through the clock control (the one write).
- **Area circles** are shaded when they hold Ready rows for the time being viewed.
- **"What's here" panel** for a selected building or area, laid out like a published keyed
  entry and ordered by what comes up first at the table:
  1. **Now** (what has changed here);
  2. **Atmosphere:** two to four short prompts (light, sound, layout, something distinctive).
     Not boxed narration: Ian describes places himself;
  3. **Things to interact with:** visible objects, people, exits, ordinary things worth poking
     at, not only plot clues;
  4. **Finds:** *Clue or item | where, or what action reveals it | check and DC, or **No roll** |
     result*, with exact handout text one click away. Core clues show **No roll** when a fitting
     action is enough; a DC decides extra detail;
  5. **People here** and **Could happen**.

  Filtered by the time being viewed; each row shows its hook, Story/Random and Plays-as marks,
  with key words in bold. **Open in HUD** on any row jumps the HUD window to its full card with
  stat blocks. The panel fits one screen without scrolling where possible.
- **Enter a building** that has interior maps (scene-map IDs from the asset index): the map
  switches to the interior, with **floor up/down** or a direct floor choice, and the "what's
  here" panel follows the floor shown. **Back to city** returns to the street atlas. For the
  warehouse, map J is the ground floor and map K the tunnel and workshop below.
- **Side lists, always available:** **Fronts** (section 2c), **Secrets to drop**, **Open
  leads**, and **Suggested next** (section 2b).
- **Travel:** after the route is chosen, **Go** (or "Travel options") lists:
  - **At the destination:** the building's and its area's Could happen rows.
  - **On the way:** Could happen rows of areas the route passes through, plus citywide rows.

  Grouped, filtered by time of day, Story rows marked; story beats only where they fit the
  party's actual progress (their leads). Combat rows show a difficulty estimate for the party's
  level and size, from the creatures' CR and the HUD's party data. **Travel uneventfully** is
  always the first choice. A **Roll** button picks one at random only when Ian presses it; he may
  also roll his own die or choose freely. **Run encounter** opens its card in the HUD. Previewing
  or opening an option never moves the party, advances time, starts combat or marks anything
  played. HP and initiative stay on Ian's whiteboard.
- **Live:** when the service pushes a change, the open panel updates in place.
- Layout, styling and interaction details are Codex's.

**Marking and adding at the map** (Ian, 2026-11-29: "more power at the interactive map to see
what's at an area and to add what's in an area… mark things as found"):

- **Mark:** one tick per row, labelled for its kind: **Found** (Find), **Happened** (Could
  happen), **Met** (Person), with an optional one-line note. Un-ticking clears it. A marked row
  stays visible, dimmed, and leaves the Roll. This is the whole tracker: no chains of flags, no
  quest states.
- **Add:** a quick form on the "what's here" panel for the selected building or area: Kind,
  Name, Hook, and optionally Check, DC, When (defaults to the time being viewed). It creates a
  Place Prep row with Source = Table and Prep Status Ready, linked to that building or area, and
  it shows at once. Bigger additions (a stat block, a handout) stay with Claude on Callisto.
- Both go through the service to Notion, so Noti sees them and tidies Table rows afterwards.

**Division of work between the map and the service** (Clyde's call):

- `/map/` serves Codex's built atlas file as it is. Codex keeps owning it and its build script.
- **The map does the geometry.** It already computes routes from the street graph. It works out
  the destination building, the building's areas (entrance inside the shape) and the areas the
  route passes through. It then asks the service for prep rows by those building and area IDs.
  The service knows nothing about streets or shapes.
- **Clyde supplies a small client script** (`shared/bw-client.js`, name is the builder's) for
  the map and the HUD: fetch prep rows by IDs, subscribe to live updates, show the offline or
  "service not running" banner, and **open a card in the HUD**. Codex includes it and calls it.
- **The map-to-HUD link:** "Open in HUD" sends the card's ID; the HUD window jumps to that card.
  With the service running, the service relays it over the live-update stream. Before the
  service exists (the first slice, see Phases), both files opened by double-click in the **same
  Chrome** share browser storage: the map writes an "open card" entry and the HUD reacts to the
  browser's storage event. To verify on Callisto first; it fails if the map and HUD are open in
  different browsers (the atlas was tested in Edge).
- **Draft rows** (Clyde's call): shown, labelled "draft", so migrated or half-finished prep never
  silently disappears; **Roll** draws only from Ready rows. Area shading counts Ready rows.

### 5. The prep card, in the HUD (Clyde)

The HUD renders a Place Prep row as a full card: hook, spot, check and DC or No roll, result,
ties to, twist, wants, situation (marked DM only), page body and handout, and **the stat blocks**
of its Creatures and Custom creatures inline. A combat card shows creature counts and **one stat
block per creature type**; a short scene shows hook, choices and payoff. The map never renders
full cards; it opens them here. One renderer, so a stat block looks the same everywhere.

### 6. HUD changes

- **People and Places as separate lists, each A–Z.** One panel with sections People, Places,
  Place notes; `/` search still covers all. Each row of the two place tables (Settlement spec
  "Existing locations", Mystery Spine "Approved outer sites") is now its own place card; the rest
  of those sections stays as Place notes. (Approved in conversation and **built 2026-11-29**.)
- **Rules filters easier to find.** The bestiary already filters by Type (14 types, clean data)
  and "CR up to"; spells by Level and Class. Ian didn't find them at the table, so: show them as
  one-click chips instead of dropdowns. Exact form agreed with Ian when built.
- **Encounters panel** (City cards and Investigation views) reads Place Prep and uses the
  prep card. It also opens any card the map sends ("Open in HUD").
- **Bestiary and spell filters already exist** (Type, CR up to; Level, Class), and Claude on
  Callisto added a Wild Shape panel for Barklar. What is left is making the filters easy to see
  at a glance, confirmed with Ian when built.
- **On the service:** data from the API, live updates, no token prompt. Double-click fallback
  unchanged.

### 7. Claude on Callisto during play

A project skill, `brackenwall-table`, for the Claude session beside Ian:

- Add what comes up as **Place Prep rows** (Source = Table, Prep Status Ready) or **Custom
  Cards** (a stat block for an invented NPC), starting from a Template where one fits, linked to
  the building or area. The service shows them within seconds.
- **Close the loop** (section 2b): watch the service's recent table activity, record Now rows,
  mark moot rows No longer possible, and draft one to three Suggested rows that build on what
  just happened and point at open leads. Never mark anything Ready on Ian's behalf.
- Never edit canon pages, the Run Sheet, NPC Cards or other agents' text during play. Noti
  turns Table rows into proper prep afterwards.
- Answer lookups from the local service, not by searching Notion, when it is running.

### 8. Visibility: groundwork for player pages

- Every item in the store carries a visibility: **dm** by default; **player** only where Notion
  says so (Player-safe, or a player-safe asset per the asset index).
- The API is split now: `/api/dm/…` and `/api/player/…`. The player API builds its responses
  by **copying only player-safe fields**, never by filtering on the page. It returns little
  today (the player-safe illustrated map, Player-safe hooks), but the split exists from day one.
- **LAN mode, later:** binding to the home network is a deliberate switch, and when it is on,
  DM routes answer only to the DM machine (or a passcode). Not built now.

### 9. Changes to the repo rules

- AGENTS.md: the tools now run on the local service. The "opens from the folder with no
  server" rule becomes "also opens from the folder with no server, as a fallback". `server/`
  is Clyde's. Areas join the stable-ID contracts.
- `hud/README.md` and a new `server/README.md` say how to start it.

## Decided by Ian (2026-11-29)

1. **Day and night stay simple.** Dawn, Morning and Afternoon show Day rows; Evening and Night
   show Night rows; "Any" always shows; an Unknown clock time shows everything. Prep rows keep
   Day / Night / Any. "If we get too crazy with it, too video game-like, I end up looking things
   up a lot again."
2. **The map is where Ian marks and adds things.** He DMs from the map, so marking and adding
   happen there; the HUD stays the information shelf. See "Marking and adding at the map" in
   section 4. Clyde's call on where marks save: **Notion, through the service**, so Noti sees
   them and they survive any machine or browser.

3. **Noti's table workflow proposal is folded in** (2026-11-29): full cards and stat blocks open
   in the HUD from the map; buildings with interior maps can be entered floor by floor; the
   panel uses atmosphere prompts, things to interact with, and a finds table with No roll and
   results; travel offers Travel uneventfully and party-scaled combat; and the work starts with
   a small slice on the warehouse before any new database or service.

## Phases

| # | Phase | Who | Depends on |
| --- | --- | --- | --- |
| 0 | HUD: People/Places A–Z (done); rules filter chips | Clyde | nothing |
| 1 | **First slice, the warehouse** (Noti's "smallest test", moved from Carters' Hall because only the warehouse has interior maps today): Enter the warehouse from the atlas, switch between J and K, see the panel follow the floor, preview one trip with Travel uneventfully or a quick city beat, and Open in HUD one card without searching. Uses a small, clearly labelled sample of prep taken from existing Notion text (the Run Sheet's warehouse prep), the committed snapshot, and the same-Chrome storage link. No new databases or write-back. Verified on Callisto | Codex (enter, floors, travel), Clyde (sample data, HUD link, card), Noti (checks the sample against canon) | Ian approves this design |
| 2 | Place Prep, Leads, Fronts and Areas databases; migrate City Encounters and `hud/data/zones.js`; map the existing mystery into Leads and its threats into Fronts with portents; replace the slice's sample with real rows | Noti (Clyde writes the request) | 1 shows the shape works |
| 3 | Local service: store, background sync, live push, writes, HUD on the service, `/map/` served, link over the service | Clyde | 2 for prep data; can start with existing data |
| 4 | Prep card for all kinds; HUD Encounters on Place Prep | Clyde | 2, 3 |
| 5 | Map: full what's-here panel, area circles, side lists, mark and add, day/night preview, travel options, fronts prompt | Codex | 3, 4 |
| 6 | `brackenwall-table` skill and templates; first session run on it | Clyde, Noti | 2–5 |
| later | Player pages on the home Wi-Fi | | 3 |

## Success looks like

- In a session, Ian doesn't open Notion or a chat history to find prep.
- From the party's position on the map, anything prepped for that place is one click away, and
  travel offers options without choosing for him.
- Something Claude on Callisto adds mid-game appears on the open map and HUD in under ~15 s.
- With the service stopped, both tools still open by double-click with the last committed data.

## Left to the builder

Port, poll intervals, cache format, folder names inside `server/`, the event-stream protocol,
how the HUD module code is shared between `hud/` and `server/`, and how the map loads the shared
card (script tag or module). Codex decides the map's panel layout and interactions.

## Verification (each phase)

- Unit tests for the write guards (only the allowed Place Prep properties and new Table rows;
  anything else refused), the store, the sync's change detection (including the minute-rounded
  timestamps), the visibility split, the rows-by-ID query with its time-of-day and Draft rules,
  and the client script. Codex tests the route-to-area geometry in the map.
- On **Callisto**, not only Jupiter: service start from the shortcut, both pages served, a row
  added in Notion appearing on both pages without reload, Notion unreachable (cache served,
  offline banner), service stopped (double-click fallback).
- The player API returns no field that isn't marked player-safe (test with a DM-only row).
