# Brackenwall Table: a map-first web app for running the campaign module — design

**SUPERSEDED 2026-12-04** by [the table app design](2026-12-04-table-app-design.md). Never
approved; kept as history. Do not build from it.

Status when written: DRAFT, for Ian's approval after Noti and Codex review. Written by Clyde, 2026-11-29, from
the post-session review of the first table session (2026-11-28). Rewritten the same day around
Ian's decision to build **one map-first web app**.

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

**The test for every feature: does it empower Ian's improv?** (Ian, 2026-11-29: run the table
"from the focal point of that interactive map… and empowering the improv".) A feature earns its
place if it hands Ian something concrete to riff on at the moment he needs it (a hook, a twist,
an atmosphere prompt, a person who wants something, a secret to drop, a suggested next beat) or
takes a lookup off his plate. It fails the test if it asks him to follow a script, fill in a
form, or stop playing to manage the tool.

**What we are building (Ian, 2026-11-29): a campaign module, run interactively.** It is laid out
like a published adventure module: a keyed map, keyed entries per place, NPC and monster
appendices. But it is linked rather than cross-referenced, it shows what is relevant to where the
party is now, and its authors keep it current as play moves on. Its format borrows from published
modules across tabletop games; see `docs/2026-11-29-module-format-research.md`.

| In a printed module | Here |
| --- | --- |
| The keyed map | The app's map, keyed from Place Prep |
| Keyed entries: what's here, checks, developments | The map's "what's here" panel |
| Monster appendix, NPC sidebars | The reference drawer (today's HUD), with stat blocks on the card |
| The manuscript | Notion |
| The author | Noti before the session, Claude on Callisto during it |

**Map first (Ian, 2026-11-29).** "The interactive map, that's how I run the game… I really want
that back and forth between the interactive map… I don't want it to be isolated. The web app
should be based around that map concept." So the app is built around the map: Ian runs the
table from it, the system answers back, and everything else (reference, cards, player view)
hangs off it.

**Not a virtual tabletop (Ian, 2026-11-29).** No tokens, no combat grid, no player-controlled
pieces. The table and its whiteboard stay the table; HP and initiative stay on the whiteboard.
The app digitises and enhances what a DM guide or campaign book provides.

## Roles

- **The app's map: where Ian runs the session.** Where the party is, what could happen around
  them by day or night, travel between places, entering buildings, marking and adding things,
  answering the app's quick follow-up questions. It offers options; Ian decides what happens.
- **The reference drawer (today's HUD): lookup** for everything: rules, spells, Wild Shapes,
  species, bestiary, people, places, cards, full prep cards with stat blocks. A drawer beside
  the map, or the same app in a second window for Alt-Tab.
- **Notion (Noti): the backend.** Canon, all data, prep. Noti oversees the databases and the
  prep. Ian doesn't open it at the table.
- **The app's server:** keeps one local copy of the data in sync with Notion in the background,
  serves the DM and (later) player views, pushes live updates, makes the few allowed Notion
  writes, and keeps the table log.
- **Claude on Callisto:** Ian's coding agent beside him during play. It adds what comes up and
  drafts "Suggested next" options after something happens. It doesn't change canon pages.
- **Codex:** the map's data and geometry (unchanged contracts) and the map drawing and routing
  inside the app. **Clyde:** the app shell, server, sync, panels, reference drawer, cards, table
  log and player view. (Split proposed; to be confirmed with Codex.)

## Already built at the table (Claude on Callisto, 2026-11-28)

During the first session, Claude on Callisto added to the HUD on Ian's requests: an
**Investigation by zone** view with hand-written prep in `hud/data/zones.js`
(`docs/2026-11-28-hud-investigation-zones-design.md`), a **Collateral Damage** database and
panel (a narrowly guarded HUD write), and a **Wild Shape** panel for Barklar (Josh's druid).

How they fold in:

- **zones.js is Place Prep in prototype form.** Its beats, clues ("where they point" = Ties to),
  people ("what they know") and Day/Night map onto Place Prep rows. Noti moves its content into
  Place Prep (West Quay first; the Proposed items go in as Draft for Ian to adopt or drop). Its
  zone colours become Areas or a tag, and its ring overlay becomes a DM-only map layer.
- Its outcome flags become the "used at table" tick and the table log; its pinned live scene is
  the party marker.
- Wild Shape and Collateral Damage move into the reference drawer with the other HUD panels.

## Goals

1. At the table, Ian never opens Notion. Everything prepped for where the party is sits **one
   click away on the map**.
2. Prep is organised **by place**: what can be found, what could happen, who is around, each as
   a short table row with a hook to riff on.
3. Travelling from A to B offers **options** (story-linked and random, combat and not), filtered
   by the time of day. Ian picks one or none, and the app records his choice.
4. **Back and forth:** choosing or marking something tells the app what happened; the app asks
   at most one or two quick follow-ups and keeps the module current.
5. Something Claude on Callisto adds to Notion mid-game **appears on the open map within
   seconds, with no refresh**.
6. One app, one local copy of the data, one place to start.
7. A **player view** on the home Wi-Fi that follows what Ian shares, built on the same app.

## Non-goals (for now)

- A virtual tabletop: tokens, grids, initiative or HP tracking.
- A full session tracker. Notion's session logs remain the record of play; the app keeps a light
  table log as raw material for them.
- Building out the city and the story's connective tissue. That is Ian and Noti's work; this
  design gives it a place to land.
- Moving NPCs from the NPC Cards page into a database. Possible later; Noti's call.
- A hosted (internet) deployment, accounts or logins.

## Anti-goals (a failure even if it works)

- The system picks or rolls what happens without Ian asking.
- One road: prep phrased as "when they get here, X happens".
- Follow-up questions that feel like paperwork: more than two, or any that must be answered.
- DM-only material reaching a player screen, or being hidden only with CSS.
- The app becoming a second source of truth that drifts from Notion.
- Ian having to start, babysit or fix infrastructure mid-session.
- Losing what works today: the current atlas and HUD stay usable until the app can do what
  they do.

## Approaches considered

**Where the data lives at the table** (Ian chose A, 2026-11-29): **A. a local server** that keeps
one copy in sync with Notion and pushes changes (chosen); B. one shared data file with no server
(every mid-game addition needs a sync and a refresh); C. each page pulls Notion itself (today:
two copies that drift, a 17 s Refresh).

**How prep is stored in Notion** (Ian chose one database, 2026-11-29): **one "Place Prep"
database** (chosen), rather than spreading prep across encounters, items and NPC pages.

**How the front end is built** (Ian chose map-first SvelteKit, 2026-11-29):

- **Server-built pages with htmx, the map as a plain-JavaScript island.** Simplest, and most of
  the HUD's rendering already runs in Node. Rejected once Ian made the map the centre of the
  app: a two-way, stateful console patched onto a plain-JavaScript island gets messy, and Ian
  did not want the map isolated.
- **Keep the two separate pages behind a server.** Least change; the same isolation problem.
- **A map-first web app with a reactive front end (chosen): SvelteKit.** One codebase for
  server-built pages, reactive components, server endpoints and live updates. Svelte is light
  and handles SVG maps naturally. React would also work but is heavier, with no advantage here.
  Character sheets later (the `dnd-sheets` engine) fit as one more view.
- **A virtual tabletop.** Rejected by Ian: the whiteboard stays the table.

## Design

### 1. The app

- **Stack:** SvelteKit with the Node adapter, Node 24. A short list of well-known dependencies
  replaces the "no dependencies" rule for the app (it stays for `hud/` while that lives on).
  Every script, style and font is bundled locally: **nothing loads from the internet**, so it
  works at the table with no connection.
- **Where:** a new top-level `app/` folder. Ownership inside it:
  - Codex: the map's drawing, interaction and routing (`app/src/lib/map/`, name is the
    builder's), built from the existing atlas data files in `assets/`, whose contracts do not
    change (building IDs, entrances, streets, route network, scene-map IDs).
  - Clyde: everything else: shell, server, sync, panels, reference drawer, cards, table log,
    player view, tests.
- **Start:** one command, plus starting automatically when Callisto logs in, so Ian never has to
  think about it. It binds to `127.0.0.1` until LAN mode (section 8).
- **Token:** read from the repo's `.env` on the machine; it never reaches a browser.
- **Reuse:** the HUD's tested modules (`hud/lib/`: the guarded Notion client, block and row
  readers, loaders, rules, cards, clock, damage) move into the app's server side with their
  tests, rather than being rewritten.
- **The store:** one in-memory model of everything the views read (story slices, NPC Cards, the
  clock, Place Prep, Leads, Fronts, Areas, Building Index rows, Custom Cards, rules lists, D&D
  Beyond party data, atlas data), persisted to a gitignored cache so a restart is instant and
  works offline.
- **Background sync:**
  - On start: load the cache, then a full pull.
  - Every ~10 s: query the prep-related databases for rows edited since the last sync. Notion's
    `last_edited_time` is rounded to the minute, so the window overlaps by two minutes and rows
    are compared before an update is announced.
  - Every ~30 s: check the story pages' `last_edited_time`; re-fetch only pages that changed.
  - Rules libraries (about 1,000 rows): on start and every ~10 min, reusing unchanged text.
  - Respect Notion's rate limit. If Notion is unreachable, keep serving the cache and show
    "offline since HH:MM".
- **Live updates:** the server pushes changes to every open view over server-sent events; Ian's
  actions go to the server as ordinary requests. WebSockets are not needed while players only
  watch (no tokens).
- **Writes to Notion,** each guarded in code like the HUD's writes today, and nothing else:
  - the campaign clock row (conflict check, read-back);
  - Collateral Damage rows (guarded to that database);
  - **Place Prep, narrowly:** create a row from the map's quick-add (Source = Table), set or
    clear **Used at table** and **Table note**, accept a Suggested row (Draft → Ready). Never
    edits prep text, never deletes;
  - **Leads:** set Status (Open, Reached);
  - **Fronts:** set Status (Active, Stopped, Done);
  - **the table log page** at the end of a session (section 4b).

  Claude on Callisto writes larger prep with its own Notion tools; the server notices.
- **Committed snapshot:** a committed data snapshot stays, so a `git pull` brings data to a
  machine and the app can start with no network. Rewritten only by an explicit command.
- **Until the app reaches parity,** the current atlas (`assets/Working/A-v4-interactive-map.html`)
  and HUD (`hud/`) stay working as they are. They retire as daily tools only when the app does
  everything they do (section 4c).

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
  The reference drawer's Encounters view reads Place Prep.
- **People:** Person rows say where and when someone is around and what they want. Their full
  card stays on NPC Cards; the reference drawer matches by name.
- **Secrets** (from *Return of the Lazy Dungeon Master*): about ten per session, with no place.
  The map keeps a short "Secrets to drop" list visible, so a clue the party missed in one place
  can surface wherever they are.
- **Now** rows record what play changed ("back office burned, night 3", "Tavi owes the party a
  favour"). They sit at the top of the place's panel and on the person's card in the reference drawer.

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
  least three Ready, unused rows pointing to it, ideally in different places. The app's server
  computes this and the reference drawer shows a **Prep check** list before a session ("Who hired Stephen?
  1 clue left"). It is a prep aid for Ian and Noti, not shown during play.
- **At the table** the map shows the Open leads in a side list with their remaining clues, so
  Ian can see which threads are live and steer clues toward them.

### 2b. Closing the loop during play (Ian chose 1 + 3, 2026-11-29)

So that the map accounts for what just happened, without pre-wired branches:

1. **Ian records what changed:** ticks (found, happened, met), a one-line note, a **Now** row from
   the quick form, or a lead marked Reached.
2. **Claude on Callisto keeps the module current:** it sees those changes through the app's table log (or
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

### 4. The map: the console Ian runs the table from

Shaped with Noti's "table workflow proposal" (HUD Comms thread, 2026-11-29), adopted by Ian.

- **Party marker and time of day.** The clock's time of day is always visible. A **Day/Night
  preview** lets Ian look at the night without changing the clock; changing the actual time goes
  through the clock control.
- **Area circles** are shaded when they hold Ready rows for the time being viewed.
- **"What's here" panel** for a selected building or area, laid out like a published keyed entry
  and ordered by what comes up first at the table:
  1. **Now** (what has changed here);
  2. **Atmosphere:** two to four short prompts (light, sound, layout, something distinctive). Not
     boxed narration: Ian describes places himself;
  3. **Things to interact with:** visible objects, people, exits, ordinary things worth poking
     at, not only plot clues;
  4. **Finds:** *clue or item | where, or what action reveals it | check and DC, or **No roll** |
     result*, with exact handout text one click away;
  5. **People here** and **Could happen**.

  Filtered by the time being viewed; each row shows its hook, Story/Random and Plays-as marks,
  key words in bold. Opening a row shows its **full card with stat blocks in the reference
  drawer**. The panel fits one screen without scrolling where possible.
- **Enter a building** that has interior maps (scene-map IDs from the asset index): the map shows
  the interior with **floor up/down** or a direct floor choice, and the panel follows the floor.
  **Back to city** returns to the street map. For the warehouse, J is the ground floor and K the
  tunnel and workshop below.
- **Side lists, always available:** **Fronts** (2c), **Secrets to drop**, **Open leads**, and
  **Suggested next** (2b).
- **Travel:** after choosing a destination, **Go** lists:
  - **At the destination:** the building's and its area's Could happen rows.
  - **On the way:** Could happen rows of areas the route passes through, plus citywide rows.

  **Travel uneventfully** is always the first choice. Grouped, filtered by time of day, Story
  rows marked and shown only where they fit the party's leads; combat rows show a difficulty
  estimate for the party's level and size. A **Roll** button picks one only when Ian presses it;
  he may roll his own die or choose freely. Previewing never moves the party, advances time or
  marks anything played.
- **Live:** changes pushed by the server update the open panel and lists in place.
- **Geometry stays in the map code** (Codex): routes from the street graph, which areas a route
  passes through, which areas contain a building's entrance. The server asks for nothing about
  streets or shapes.
- **Draft rows** are shown labelled "draft", so half-finished prep never silently disappears;
  **Roll** draws only from Ready rows; area shading counts Ready rows.

### 4a. Back and forth: choosing, marking, adding, follow-ups

- **Choose:** picking a travel option or a Could happen row and pressing **Run it** tells the app
  "this is happening". The card opens in the reference drawer.
- **Mark:** one tick per row, labelled for its kind: **Found**, **Happened**, **Met**. A marked
  row stays visible, dimmed, and leaves the Roll.
- **Follow-up:** after Ian marks something Happened (or a travel encounter ends), the map asks
  **at most two** quick questions, always skippable, each a tap or one line. For example:
  "How did it end?" (*resolved · they left · still going* + an optional line), and "Anything
  that's now true?" (one line, which becomes a **Now** row at that place). Nothing is required.
- **Add:** a quick form on the panel: Kind, Name, Hook, and optionally Check, DC, When. It
  creates a Place Prep row (Source = Table, Ready) and shows at once. Bigger additions (a stat
  block, a handout) stay with Claude on Callisto.
- All of it goes through the server to Notion and the table log, so Claude on Callisto and Noti
  see it.

### 4b. The table log

- The server keeps a running log of the session: party moves, options chosen, ticks, follow-up
  answers, Now rows, leads reached, front portents ticked, clock changes, each with the in-world
  time.
- **Claude on Callisto** reads it through the server to keep the module current (2b).
- At the end of a session Ian presses **End session**, and the server writes the log as **one
  page** for Noti (a new, narrow write; Noti chooses where it lives, e.g. beside the session
  logs). Noti writes the real session log from it.

### 4c. Parity before retiring the old tools

The app's map replaces the current atlas only when it does everything Ian uses today: search by
name and address, select a building, party marker (move, place, remembered), walking routes with
distance and rounds at 30 ft, favourites, the party homes, the amenity pins. The reference drawer
replaces `hud/` only when it has every HUD panel, including Wild Shape, Collateral Damage,
Investigation and the clock.

### 5. The reference drawer and the prep card (Clyde)

- Today's HUD panels, rebuilt as views of the app: Resume, Time, Party, People & Places (A–Z),
  Clues, History, Encounters, Rules, Cards, Wild Shape, Collateral Damage. Shown as a drawer
  beside the map, or opened as the same app in a second window for Alt-Tab.
- **The prep card** renders a Place Prep row in full: hook, spot, check and DC or No roll, result,
  ties to, twist, wants, situation (marked DM only), page body and handout, and **the stat
  blocks** of its creatures inline. A combat card shows creature counts and one stat block per
  creature type; a short scene shows hook, choices and payoff.
- **Rules filters** (bestiary by Type and CR, spells by Level and Class) already exist; in the
  drawer they are one-click chips instead of dropdowns.
- **A Prep check view** before a session: leads with fewer than three unused clues, areas with
  fewer than three unused Could happen rows (2a, 3).

### 6. Claude on Callisto during play

A project skill, `brackenwall-table`, for the Claude session beside Ian:

- Add what comes up as **Place Prep rows** (Source = Table, Ready) or **Custom Cards** (a stat
  block for an invented NPC), starting from a Template where one fits. The app shows them within
  seconds.
- **Close the loop** (2b): read the table log, record Now rows, mark moot rows No longer possible,
  draft one to three Suggested rows that build on what just happened and point at open leads,
  and suggest front portents to tick. Never mark anything Ready or ticked on Ian's behalf.
- Never edit canon pages, the Run Sheet, NPC Cards or other agents' text during play.
- Answer lookups from the app's server, not by searching Notion.

### 7. Character sheets, later

The `dnd-sheets` engine already separates the sheet from where its data lives (a Notion store and
a local store). It can join the app as one more view with a store that talks to the app's
server, so players could open their own sheet on their phone. Not built now; noted so the
architecture leaves room for it.

### 8. Player view and visibility

- **Player view** (`/player`): the illustrated, player-safe city map with the party's position
  and the places the players know about, plus handouts Ian has revealed, updated live as Ian
  moves the party. No DM layers, no prep, no tokens.
- Every item in the store carries a visibility: **dm** by default, **player** only where Notion
  or the asset index says so. The player side is built by **copying only player-safe fields on
  the server**, never by hiding things on the page.
- **LAN mode** is a deliberate switch. When it is on, the app listens on the home Wi-Fi; **DM
  pages answer only the DM laptop**, player pages answer anyone on the network. No logins.
- Built after the DM side works (Phases), but the split exists from the first slice.

### 9. Changes to the repo rules

- AGENTS.md: the table tools are one app in `app/`, started once. The "opens from the folder
  with no server" rule applies to `hud/` and the current atlas only while they live on. Inside
  `app/`, Codex owns the map code, Clyde the rest. Areas join the stable-ID contracts. The app may
  use a short list of dependencies, all bundled locally.
- `app/README.md` says how to start it and how it starts itself on Callisto.

## Decided by Ian (2026-11-29)

1. **Day and night stay simple.** Dawn, Morning and Afternoon show Day rows; Evening and Night
   show Night rows; "Any" always shows; an Unknown clock time shows everything. "If we get too
   crazy with it, too video game-like, I end up looking things up a lot again."
2. **The map is where Ian marks and adds things**, and marks save to Notion through the server
   (Clyde's call), so Noti sees them.
3. **Noti's table workflow proposal is folded in:** full cards open from the map in the reference
   view; enter buildings floor by floor; atmosphere prompts, things to interact with, and a finds
   table with No roll and results; Travel uneventfully and party-scaled combat; start with a
   small slice on the warehouse.
4. **Fronts in this version.**
5. **One map-first web app, built with SvelteKit,** rebuilt around Codex's existing map data.
   Not a virtual tabletop.

## Phases

| # | Phase | Who | Depends on |
| --- | --- | --- | --- |
| 0 | HUD: People/Places A–Z | Clyde | done (`facb5f8`) |
| 1 | **App skeleton and the warehouse slice.** The app starts on Callisto; the map draws the city from the atlas data with pan, zoom and the party marker; select the warehouse, **Enter**, switch J ↔ K, the panel follows the floor; preview one trip (Travel uneventfully or a quick city beat); **Run it** opens the card in the reference drawer; one follow-up question; the table log records it. Data: the committed snapshot plus a small, labelled sample of prep from the Run Sheet's warehouse text. No Notion writes. | Codex (map drawing, enter and floors, routing), Clyde (app, server, panel, drawer, card, log), Noti (checks the sample against canon) | Ian approves this design |
| 2 | Place Prep, Leads, Fronts and Areas databases; migrate City Encounters and `hud/data/zones.js`; mystery into Leads and Fronts; replace the sample with real rows | Noti (Clyde writes the request) | 1 shows the shape works |
| 3 | Background sync, live updates, the guarded writes, End session log page | Clyde | 2 |
| 4 | **Parity** (4c): the app's map does everything the atlas does; the drawer has every HUD panel. Then the old atlas and `hud/` retire as daily tools | Codex (map), Clyde (drawer) | 1, 3 |
| 5 | The full console: area circles, side lists, fronts prompt, mark and add, follow-ups everywhere, Suggested next, Prep check | Codex, Clyde | 2–4 |
| 6 | `brackenwall-table` skill and templates for Claude on Callisto; first session run on the app | Clyde, Noti | 5 |
| 7 | Player view and LAN mode | Clyde (Codex for the player map's look) | 4 |
| later | Character sheets in the app (`dnd-sheets` engine) | | 3 |

## Success looks like

- Ian says the tools made his improv easier: there was always something to riff on.
- In a session, Ian doesn't open Notion or a chat history to find prep.
- From the party's position on the map, anything prepped for that place is one click away;
  travel offers options without choosing for him.
- Choosing or marking something takes one click and at most two skippable questions, and the
  module reflects it at once.
- Something Claude on Callisto adds mid-game appears on the open map in under ~15 s.
- The app starts by itself on Callisto and runs with no internet connection.
- Players' phones show only what Ian shares (once phase 7 lands).

## Left to the builder

Port, poll intervals, cache format, folder names inside `app/`, TypeScript or JavaScript, the
event-stream protocol, how the `hud/lib` modules move into the app, how the map's SVG is
rendered and layered. Codex decides the map's look and interactions; Clyde the drawer's.

## Verification (each phase)

- Unit tests for the write guards (only the allowed properties and new Table rows; anything else
  refused), the store, the sync's change detection (including minute-rounded timestamps), the
  visibility split, the prep queries with their time-of-day and Draft rules, and the table log.
  The existing HUD tests move with their modules. Codex tests the routing and area geometry.
- On **Callisto**, not only Jupiter: the app starting at login, the map and drawer in one window
  and in two, a row added in Notion appearing without reload, Notion unreachable (cache served,
  offline banner), no internet at all.
- The player side returns no field that isn't marked player-safe (tested with a DM-only row).
