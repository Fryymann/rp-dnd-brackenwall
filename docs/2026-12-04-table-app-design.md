# Brackenwall table app: DM support and discovery tracking — design

Status: **APPROVED by Ian, 2026-12-04**, with his changes to slices 3 to 6 folded in. Written by
Clyde. **Amended 2026-12-04 after slice 1 was built:** Ian dropped the USB copy for now, and
does not want to start or end sessions in the app. It replaces
[the 2026-11-29 table system design](2026-11-29-table-system-design.md). The two formats offered
to Noti (plotline and session record) are proposals until Noti agrees them.

Marks used below: unmarked points are Ian's decisions or things already agreed in Juno Comms.
**(Clyde's call)** marks a choice I made; Ian approved the document with it in.

## Why

Ian runs the story. The app helps him look things up while DMing and helps everyone remember
where they are between weekly sessions.

The specific gap: a plotline has layers of things the party can learn, about three **discoveries**
each. If they learn one of three in a session, a week later Ian may not remember which. So the DM
side of the app keeps the discoveries on hand and tracks which have been learned.

What Ian wants at the table:

- Tick things off as they happen, and optionally type a short note.
- No typing prompts mid-play to explain a situation, update the story or find a stat block.
- Stat blocks and lookups a few clicks away.
- One AI agent at the table at most (Claude on Callisto), plus the app. No bouncing between three.
- Notion records in the background. Ian builds discoveries there with Noti, and now and then asks
  Noti to check a recording.
- Small. **If a session needs the app changed to cope with it, the app is doing too much.**

## What changed since 2026-11-29

- The interactive map is **decoupled from the plotline**. It describes the city and works for any
  plot.
- Dropped: the "interactive campaign module" idea, the Place Prep, Leads, Fronts and Areas
  databases, Suggested next, follow-up questions, the table log, and the warehouse slice.
- Kept: one local web app built with SvelteKit, running on Ian's laptop with no internet needed,
  the Notion token on the server side only, a player view later, and no virtual tabletop (no
  tokens, grid, HP or initiative).

## Goals

1. Ian can see at a glance which layer the party is in and which discoveries they have learned,
   and when.
2. Marking one takes one click. A note is optional.
3. No tick is lost: not to a closed browser, a crashed app, a flat battery or no internet.
4. After a session the ticks and notes reach Notion, where Noti can add what the recording shows.
5. The next plotline is a change of content, not a rebuild.

## Non-goals

- Writing or editing discoveries in the app. They are authored in Notion. Something new that
  comes up at the table goes in a note. **(Clyde's call)**
- Live sync during play.
- Binding discoveries to places, map pins or rooms.
- Encounter running, clocks, fronts, or any AI inside the app.

## Anti-goals (a failure even if it works)

- Anything unlocks, advances, blocks or moves because of a tick.
- The app asks Ian a question he has to answer before he can carry on.
- The app quietly overwrites something Noti corrected, or quietly drops a tick.
- DM-only data reaches a player screen.

## Approaches considered

**How to build the tracker**

| Approach | Trade-off |
| --- | --- |
| **A. Start the new web app in `app/`, tracker first (recommended)** | A little more setup than adding a panel. Nothing is thrown away: map, lookup and player view join the same app later |
| B. A Discoveries panel in the current HUD | Quickest to see. The HUD keeps such things in browser storage, with no database or backup copy, and the work would be redone in the app |
| C. Track on a Notion page | No code. Needs internet at the table and Ian working in Notion, which he ruled out |

**When ticks reach Notion:** after the session, not live (Ian's choice: live updates would be
nicer, but not enough to pay for the complexity). There is no End session button; see
"Sessions".

**Where the session record lives:** see "The session record" below.

## The tracker

```
Discoveries · The Hermit & the Mayor      Dec 5 · 2 changes not sent

▸ 1  Garrick is involved in the kidnappings              3/3
▾ 2  The kidnappings feed a necromantic ritual           2/3   ● current
     [x] When        Gunther's note ...                  before tracking
     [x] Where       A ritual diagram or equivalent ...  Dec 5
                     "pieced it together from the clerk"
     [ ] How to stop a point    At one holding site ...  + note
▸ 3  Voss is running it                                  0/3   [make current]

Session note: ______________________________________________
```

- Layers show in the outline's order with a found count. The current layer is open; the others
  are one click away. Any discovery in any layer can be ticked or unticked at any time.
- Each discovery shows its label, its detail, whether it is found, in which session, and its
  notes, including earlier ones.
- **Ian moves the current-layer marker.** The app never does.
- A discovery can take a note without being ticked ("they got half of this").
- One free **session note** for anything not tied to a discovery. **(Clyde's call)**
- Every tick and note saves as it is made (notes as Ian types), with a visible "saved" mark.
- **First run:** Ian ticks what the party already knows. Those show as "before tracking" and
  count as older than any session; he presses **Done setting up** once. In Notion they become a
  record of their own, titled `Brackenwall — Table record — before tracking`. **(Clyde's call)**
- A note belongs to the session it was typed in. Earlier notes are read-only. **(Clyde's call)**

### Sessions

**Ian does not start or end sessions in the app** (Ian, 2026-12-04). He sits down and picks up
where things were. The recordings are what mark a session. The app only dates changes, so it can
show when something was learned: a change made more than 12 hours after the previous change
counts as a new session, dated the day of its first change, so a game running past midnight stays
one.

**Sending, slice 2 (Clyde's proposal, for Ian to confirm with that slice):** once nothing has
changed for an hour and there is internet, the app sends that session's record by itself. A later
change updates the same record. The header says whether anything is unsent.

## Plotline format in Notion (proposed to Noti)

The active outline stays where it is, on the Mystery Spine page, with an ID added to each layer
and discovery:

```
## Active plot outline — keep this at the table

### [HM-L2] The kidnappings feed a necromantic ritual
1. [HM-04] **When:** Gunther's note, already found, says to bring people in alive ...
2. [HM-05] **Where:** A ritual diagram or equivalent evidence connects ...
3. [HM-06] **How to stop a point:** At one holding site, the party can learn ...
```

- The app reads only the section headed "Active plot outline". A `###` heading starting with a
  layer ID is a layer. A list item starting with an ID is a discovery: the bold words are its
  label, the rest is its detail.
- Everything else on the page is for people. The app ignores it.
- **IDs never change and are never reused.** Rename, reword and reorder freely. A new discovery
  takes the next unused number, wherever it sits.
- A layer may hold any number of discoveries. No location is needed.
- The current outline would be numbered `HM-L1` to `HM-L3` and `HM-01` to `HM-09`.
- A new plotline gets its own prefix. The app is pointed at its page.

If a refresh finds a duplicate ID, a line in a layer with no ID, or no outline section, the app
says what is wrong and **keeps the last good copy**. A discovery removed from the outline keeps
its ticks and notes and is listed under "No longer in the outline".

## The session record (proposed to Noti)

One record per play session, as Ian approved. **Proposed place (Clyde's call):** a page
"Brackenwall — Table Records" under One-shot — DM Headquarters, with one child page per session.
That headquarters already holds the Mystery Spine, so it must be private already; Ian confirms no
player has access. Rejected: a section on the D&D Session Logs page (a database shared across
campaigns whose sharing is unverified, with a player-safe recap beside DM material) and a new
database (a schema to build for a handful of rows).

Page title: `Brackenwall — Table record — 2026-12-05`

```
## From the table
Current layer: [HM-L2]
- [HM-05] Found (Where): pieced it together from the clerk
- [HM-06] Note (How to stop a point): asked about the cistern
Session note: burned the back office on the way out

## From the recording
- [HM-04] Found: 01:12:30, the note read aloud
```

- **The app writes only "From the table". Noti writes only "From the recording".** Neither
  touches the other's section or anything else on the page.
- Lines are `[ID] Found`, `[ID] Not found` or `[ID] Note`, then free text. The app reads IDs and
  those three words. Noti adds `Found` or `Not found` only when the recording is clear; unclear
  cases stay out of the list.
- "From the table" holds the net result of the session: something ticked and then unticked in
  the same session, with no note, is not listed.
- **What counts:** a later session beats an earlier one. Within a session the recording beats
  the table.
- **Conflicts:** if the two sections of one record disagree, the app shows both and asks Ian to
  pick one, whenever he likes. His pick is written to "From the table" marked
  `(confirmed after review)` and then wins. A late send can therefore never overwrite a
  correction. **(Clyde's call on how the pick is made)**
- **Retries make no duplicates:** the app remembers each record's page, and before creating one
  looks for a child page with that title. If Noti made the page first, the app adds its section
  to it.
- Offline, the record waits on the laptop and the header says it is not sent.

## Refresh

Before a session, **Refresh** pulls the outline and the session records. It runs when the app
starts if there is internet, and on demand. Without internet the app uses its last copy. On a new
or replaced laptop, a refresh rebuilds the tracked state from the records.

## Keeping the data safe

- The app's own SQLite database on the laptop is written on every change. It is not committed to
  git.
- **No second copy for now** (Ian, 2026-12-04: saving to the drive is enough). A USB copy was
  built and then removed; it is in git history at `ecb1db6`. Until slice 2, the laptop's drive
  holds the only copy.
- Only the table laptop sends records. A copy of the app running elsewhere can read, and sending
  is switched off unless that machine is set up for it. **(Clyde's call)**

## The app

- A new top-level folder, `app/`: SvelteKit on Node 24, SQLite for the app's own data. A short
  list of dependencies, all bundled; nothing loads from the internet.
- One command or icon to start it, and it starts when Callisto logs in. It listens only on the
  laptop itself until a player view exists.
- The Notion token is read from `.env` by the server and never reaches the browser.
- Notion writes are guarded in code, reusing the HUD's tested client (`hud/lib/notion.js`): the
  app may create child pages under Table Records and change its own section on them. Anything
  else is refused. Ian shares that one page with the integration.
- The current HUD and atlas keep working unchanged until the app can replace them.

## Who does what

| Who | Does |
| --- | --- |
| Ian | Builds discoveries with Noti; ticks, notes and moves the layer marker |
| Noti | Keeps the outline and its IDs; adds recording findings to the session record |
| Clyde | The app, tracker, sync, lookup and later player view; `docs/` |
| Codex | The map inside the app, in its slice; nothing in the first two slices |
| Claude on Callisto | Ian's one agent at the table. Tracking needs nothing from it, and it does not tick for him **(Clyde's call)** |

## Slices

| # | Slice | Done when |
| --- | --- | --- |
| 1 | **Tracker on the laptop.** The screen above, sessions, the database, autostart. The outline is loaded from a text file holding the section in the format above, copied from Notion by hand. No Notion reading or writing | Ian can run a session with it, close and reopen it, and see what was learned |
| 2 | **Notion.** Refresh reads the outline and records; the app writes each session's record; conflicts | A session's record appears once in Notion, and Noti's correction shows after a refresh |
| 3 | **Stronger bestiary search and filtering.** Stat-block lookup already exists in the HUD's bestiary, so this improves it and does not rebuild it. Today it searches names and stat lines, not traits or actions, and filters only by type and maximum CR. The work is done as the bestiary moves into the app, so it is done once **(Clyde's call)** | Ian narrows to the stat block he wants in a few clicks |
| 4 | **City map in the app** (Codex): the existing atlas, which already routes from A to B, joins the app | Ian no longer needs the standalone atlas |
| 5 | **Encounter suggestions by zone.** The new part is only suggesting random encounters that thematically fit the zones a route passes through: up to three, fitting the place and not the plot, with "no encounter"; a combat one opens the opponents' stat blocks. The atlas data already tags city blocks with a zone, though most read "residential or mixed use" | A trip offers suggestions that suit where it goes |
| 6 | **Player view** on tablets over the home Wi-Fi: player-safe map and recap, stripped on the server | Players see the map and recap, and nothing DM-only |

Slices 3 to 6 are only outlined. Each gets its own short design before it is built, including the
earlier wishes for loot history in the player view and party information from D&D Beyond exports.

Slice 1 needs only the IDs agreed with Noti, so that ticks carry over. Slice 2 needs Noti's
agreement to both formats, the IDs added to the Mystery Spine, and the Table Records page.

## Left to the builder

Database layout, how the outline text file is named, port, styling,
TypeScript or JavaScript, and how the app's section is replaced on a Notion page.

## Verification

- Tests: reading the outline (good, duplicate ID, missing ID, missing section); ticks surviving
  rename and reorder; removed discoveries; session boundaries including past midnight; what counts
  between sessions, table and recording; conflicts; a repeated or interrupted send leaving exactly
  one record and one table section; the write guard refusing everything else.
- On **Callisto**, run there by Ian or Claude: start at login; kill the app mid-session and lose
  nothing; no internet at all; a record sent after being offline.

## Still open

- Ian to confirm that no player has access to One-shot — DM Headquarters, before slice 2.
- Noti to agree the plotline format, the IDs and the session record.
