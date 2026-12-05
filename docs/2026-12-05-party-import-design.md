# Table app: importing D&D Beyond characters, and the party view — design

Status: **DRAFT, written by Wren 2026-12-05 for Ian to go through. Nothing is built.** It becomes
a slice of [the table app design](2026-12-04-table-app-design.md) (that design lists "party
information from D&D Beyond exports" as a later wish). Ian decides where it sits in the slice
order.

Marks: unmarked points are Ian's words or facts I checked. **(Wren's call)** marks a choice I
made for Ian to confirm or change.

## Why

Ian asked for a tool that imports the D&D Beyond exports in `dnd_beyond_exports/`, so the
characters are in the app and usable there. What he wants from them (Ian, via Clyde's handoff): for
the DM only; who has which spells, feats, equipment and inventory, plus quick stats, so Ian can
plan chances for players to use their characters in creative ways. For glancing, not for tracking.
The test is the app's usual one: does it help Ian improvise.

## What exists

- Three raw exports, each `{ exportedAt, source: "dndbeyond-character-v5", characterId, character }`:
  Merriweather the Socially Oblivious (Ryan, a player character), "Copy of Hollenjo's Character"
  (Barklar, Josh's druid, a player character), and Fryinious's Character (on-hand).
- `hud/lib/party.js` summarizes name, class and HP only. It is CommonJS and does no bonus math.
- **`dnd-core` v0.1.0** (Clyde's, public): `characterView(envelope)` returns identity, stats (AC,
  saves, skills, passives, initiative, speed, HP maximum, spell DC and attack), spells, feats,
  features, items, currency, plus `checks` and a `preparedNote` where the export is doubtful. I ran
  it on all three real exports today and it returned a view for each. Its numbers are still waiting
  on Ian's check against D&D Beyond; corrections he approves ship as v0.2.0.
- The app (`app/`) has a SQLite store for ticks and notes, a JSON page and one action endpoint. It
  has nothing about characters.

## Goals

1. Ian drops or pulls new exports into `dnd_beyond_exports/`, presses one button, and sees what
   was added or updated, per character.
2. A **Party** page shows each character at a glance, DM-only: quick stats, spells, feats,
   features, equipment and inventory.
3. Every number on that page comes from `dnd-core`. The app adds no bonus math.
4. Nothing is lost or silently changed: a bad file is named and skipped, and the other files still
   import.

## Non-goals

- Editing characters, or syncing anything back to D&D Beyond (characters stay there).
- Live hit points, conditions or spell-slot tracking. The export is a snapshot; Ian's whiteboard
  keeps the live numbers.
- A player view of characters. Party data never goes into anything a player screen receives.
- Bonus math, rules corrections, or copying `dnd-core`'s parsing into the app.
- An upload page in the browser. It can be added later; see "Left open".
- Replacing the HUD's Party panel. The HUD keeps working unchanged until the app can replace it.

## Anti-goals (a failure even if it works)

- The app shows a number that `dnd-core` did not produce.
- A re-import quietly changes which export is current, or a character's role.
- A bad export stops the others importing, or fails without saying which file and why.
- Data that is only a guess is shown as certain. `checks` and `preparedNote` are shown to Ian, not
  hidden.

## How it works

**Source of truth.** The files in `dnd_beyond_exports/` stay raw inputs, committed to git as
`AGENTS.md` says. The app never edits, renames or deletes them. Its database is derived and can be
rebuilt by importing again.

**Import.** The app reads the exports folder (`../dnd_beyond_exports` from `app/`, or
`BW_EXPORTS_DIR`) when it starts and when Ian presses **Import exports**. For each `.json` file:

1. Parse it. It must have `source` equal to `dndbeyond-character-v5`, a `characterId`, an
   `exportedAt` and a `character` object, and `characterView` must run on it without throwing.
   Otherwise the file is reported as **ERROR** with the file name and the reason, and skipped.
2. Compare with what is stored for that `characterId`, by `exportedAt` and a hash of the file:
   - **NEW**: no export stored for that character.
   - **UPDATED**: this export is newer than the current one.
   - **unchanged**: the same file as one already stored.
   - **older**: an export older than the current one. It is kept on file and not made current.
3. Keep the whole envelope as it was read. Every export stays on file as its own row, so nothing
   is overwritten and the history is there if a re-export turns out worse.

The same file twice changes nothing. The current export for a character is the one with the
newest `exportedAt`, the same rule `hud/lib/party.js` uses.

**Numbers are computed when shown, not stored.** The page calls `characterView` on the current
export. When `dnd-core` ships corrections, bumping its pinned version changes the numbers with no
re-import. **(Wren's call)**

**Role.** Each character is **player character** or **on-hand**. A new character defaults to
on-hand, and Ian sets the role once, on the Party page. It is kept across re-imports and restarts.
This replaces the `playerCharacterIds` list in `hud/sources.js` for the app. Ian sets Merriweather
and Barklar as player characters; Fryinious stays on-hand.

**Display name.** Barklar's export is still named "Copy of Hollenjo's Character". Ian may set a
display name per character; the export's own name is kept underneath. **(Wren's call)**

**Where it is stored.** A second file, `app/data/party.db`, apart from `tracker.db`. The ticks
database holds the only copy of Ian's ticks; this one can be rebuilt from the exports, so a bug or
a bad import in it cannot harm the ticks. **(Wren's call)**

**The Party page.** A DM-only page in the same app, one card per character, player characters
first, then on-hand. Each card opens in sections, in the order Ian said matters:

1. Spells, grouped by level, with prepared, always-prepared, free and at-will marks as
   `dnd-core` gives them.
2. Feats and features.
3. Equipment and inventory: quantity, equipped, attuned, and currency.
4. Quick stats: AC, hit point maximum, speed, initiative, passive Perception, Insight and
   Investigation, spell save DC and attack, saves and skills.

Each card shows "exported on <date>" and the `dnd-core` version in use. Every `checks` entry and
the `preparedNote` is shown on the card, in plain words. Fryinious's export has nothing equipped,
so his AC reads 9; that is the export, and `dnd-core` says so.

**The dependency.** `dnd-core` is pinned to `v0.1.0`. I recommend the release tarball address
(`https://github.com/Fryymann/dnd-core/archive/refs/tags/v0.1.0.tar.gz`) over the `github:`
shortcut Clyde named. Both pin the same tag; the tarball needs no `git` on the machine that
installs, and today `npm install github:…` fails on Jupiter without a workaround because npm cannot
launch the `git` Node finds first. I installed it from the tarball into a scratch folder and ran
`characterView` on the three exports. **(Wren's call)** Nothing loads from the internet once the
app is installed.

**Code (for the builder; left to the builder where not stated).** `app/src/lib/server/party.js`
for import and storage, `app/src/lib/party-view.js` for shaping what the page shows, a `/party`
route, and import and set-role actions added to the existing action endpoint with the same JSON
checks. The app is JavaScript and runs on Node 24 or newer.

## Definition of done (proposed, for Ian and Wren to settle)

1. **Import works.** From an empty database, pressing **Import exports** against the real folder
   reports three characters as NEW, with their names. Pressing it again reports all three as
   unchanged. A copy of one export with a later `exportedAt`, made in a scratch folder and never in
   the real one, reports UPDATED and becomes current. An older copy reports older and does not
   become current.
2. **Bad files are loud.** A file with invalid JSON, a wrong `source`, or no `characterId` is
   listed by name with its reason, and the good files still import.
3. **Party page.** It shows all three characters with role, exported date and the `dnd-core`
   version. Spells, feats, features, inventory, currency and quick stats are all there. The numbers
   equal what `characterView` returns for the same file, checked by a test against the function
   and not against typed-in values, because the numbers are still under Ian's check.
4. **Doubt is visible.** Each character's `checks` and `preparedNote` appear on the page.
5. **Role and display name stick** across a re-import and a restart.
6. **Safety.** No Notion call, no change to any file in `dnd_beyond_exports/`, no change to
   `tracker.db`, and nothing from the Party page in any response other than the DM pages.
7. **Checks.** All of today's tests still pass (27 app tests), new tests cover items 1 to 5, the
   build passes, and the smoke check also covers the party endpoint.
8. **Watched working.** I open the built app in the browser tool on Jupiter against the real
   exports, with throwaway data, and look at the page. I also run tests, build and smoke on
   Callisto over SSH in a scratch folder under Node 26. Installing it as the real service on
   Callisto is Ian's, and Ian looks at the page there.
9. **Written down.** `app/README.md` says how to import and where the files are. The handoff note
   and this document have their status updated. A Juno note tells Noti, Clyde and C-Two what
   changed.

## Left open for Ian

1. **Standing approval for new exports.** When Ian drops a new or re-exported file in
   `dnd_beyond_exports/`, may the build team commit and push it (`wren: add D&D Beyond export
   (<names>)`), pull it on Callisto, and tell him? Today that is a manual step with the
   `brackenwall-sync` skill.
2. **Barklar's name.** What display name should his card carry?
3. **Order and shape of the card.** Is spells, then feats and features, then inventory, then quick
   stats the right order, or does Ian reach for the numbers first?
4. **A browser upload page.** Wanted later, or never? It writes a new file into a git-tracked
   folder on whichever machine runs the app, so I would add it only if Ian wants it.
5. **A character that should stop appearing** (a dropped test character, a retired PC). Not in this
   slice unless Ian wants it; there is no delete, only the history of exports.
6. **Where it sits in the slice order**, relative to the stat block work Ian asked for.

## Risks

- `dnd-core`'s numbers are unchecked against D&D Beyond, and some bonuses are known limits (for
  example Aura of Protection reads as the modifier alone). The page labels the version, and Ian's
  corrections arrive as a version bump.
- `characterView` is only tested here on the three real exports. A fourth character with something
  unusual may report an error. The importer reports that file and carries on.
- Running on Node 26 on Callisto, not Node 24 as the app was built on: tests, build and smoke pass
  there today, and I will repeat them for this slice.
