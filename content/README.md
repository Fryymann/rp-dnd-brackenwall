# content/: prep data for the table tools

The table tools in `app/` read their prep from here: crawls, districts, stat lines, facts, quests,
random tables and items, as JSON. Notion stays canon for story; records link to Notion by `notion`
where a page exists, and what happens in play goes back to the Run Sheet. Spec:
[docs/2026-12-19-table-tools-build-spec.md](../docs/2026-12-19-table-tools-build-spec.md) (Data model).

```
library/statlines.json   homebrew stat lines (SL-) and the chassis they are built from
library/statlines.md     the same stat lines as printable cards (generated: npm run cards)
library/tables.json      shared random tables (T-): reaction, who heard that, curios
library/items.json       items used in more than one place (IT-)
library/people.json      people who appear in more than one place (P-)
story/facts.json         HM plot facts (mirror app/outline/active.md) and shared world facts (LF-)
story/quests.json        quests (Q-), seeded from the Run Sheet at milestone 8
crawls/<site>.json       one crawl each: places, encounters, local tables, lore deck, items
districts/<name>.json    one district each: streets, buildings, local people and tables
samples/                 examples for the checker; never loaded by the app
schema/                  JSON Schema for every record type and for a file
```

## Checking

```bash
cd app
npm run check-content     # validates everything and prints spines, menu counts, XP per preset
npm run cards             # rewrites library/statlines.md after a stat line changes
npm test                  # runs both checks (and fails if statlines.md is stale), then the tests
```

`check-content` fails on errors and passes with warnings. Errors: a file that breaks its schema, an
ID used twice, a reference to nothing (or to the wrong kind of record, or from real content to a
sample), a door not listed on both sides or not in the wall between its rooms, overlapping rooms, a
crawl with no spine path from an entrance to its goal, a table that misses or double-covers a roll, a
stat line that breaks the Combat Toolkit rules. Warnings: a crawl off the build spec's menu (rooms,
floors, fights, traps, hazards, secrets, shortcuts, talkers, puzzles, problems), a spine outside 6 to
8 rooms, a plot fact with fewer than three carriers, a stat line off its chassis without a note.

## Files

Every file has a `meta` block (`title`, `status`, optional `notion`, `sources`, `notes`, `party`)
and any of these lists: `places`, `people`, `statlines`, `encounters`, `facts`, `quests`, `tables`,
`items` (and `chassis` in the stat-line library). A record can live in any file; IDs are unique
across all of them and never reused, so ticks and notes stay filed under them while wording changes.

`status` is `draft`, `approved`, `superseded` or `sample`. Only Ian approves. Story that Ian has
not reviewed stays `draft`.

## The eight records

| Record | ID | Notes |
| --- | --- | --- |
| Place | `CH`, `CH-F1`, `CH-F1-R03`; atlas `BW-N03-01` for buildings | `kind` city, district, street, building, home, crawl, floor, room, passage. Rooms have a grid `shape` (`#` floor, `.` outside; one character is 5 ft), `exits` (both rooms list the same door ID and wall cell `at`), `layers` (Notice, Study, Find), `features` (trap, hazard, secret, cache, shortcut, puzzle, problem, rest, loop, keepsake). A crawl names `entrances`, `goal` and an optional `guide`; its wander table is `T-<crawl id>-WANDER` (for Carters' Hall, `T-CH-WANDER`), and a floor's search table is `T-<floor id>-SEARCH` (else `T-<crawl id>-SEARCH`, else `T-CURIO`). Give a secret or shortcut feature an `id` so the level checklist can tick it. |
| Person | `P-` | Look, manner, want, voice, offers, what wins them over, starting `step`, personal question, `statline` if they fight, `guide: true` if they can be the guide NPC. A player character has a `pc` block: `player`, `dndBeyond` (the character ID in the export's file name) and optional `level`, `ac`, `hp`, `initiative`, which replace what the tracker reads or estimates from the newest export. |
| Stat line | `SL-` | Built from a chassis. Final numbers written out; at most one special move; only a solo attacks twice or has lair actions. XP is estimated from the numbers unless `xp` is set with a reason. |
| Encounter | `EN-` | `who` (stat line × count), `doing`, `reaction`, `preset` (quick, standard, hard), `loot`, `ways` through. `random: true` for wandering results. |
| Fact | `HM-01`, `LF-CH-01` | `kind` plot, world or character; `supports` HM facts; `carriers` (places, people, items). |
| Quest | `Q-` | Title, goal, steps, pins, giver, clock. |
| Table | `T-` | `dice` and `rows` by `range`. `kind: "overloaded"` is the 3d6 wander roll: the total picks the row, doubles mean near, triples mean surprise, the `middle` die picks the reaction. Always `suggestOnly: true`. |
| Item | `IT-` | Kind, value in gp, what it does, where found. |

Every Place, Person and Encounter can also carry the shared card fields: `what`, `prompts` (3 to 5
hooks), `offers`, `checks` (skill, DC, success, and what failing costs), `links`, `question`,
`spotlight`, `guideLine` (shown only while the guide is with the party) and `notes`.

## Player-safe fields

Only a record's `player` block may ever be sent to the table display or the players' phones; each
schema lists the fields allowed in it. Everything else is DM-only. The app builds player views by
copying `player` blocks on the server, never by hiding DM text (AGENTS.md contract 3).

## Stat lines and difficulty

Encounters are budgeted for two level 6 characters by default (2024 rules: Low 1,200, Moderate 2,000,
High 2,800 XP). Each encounter can be run with a preset or free multipliers: HP and damage multiply
(damage folds into the bonus so the line can still be rolled), to-hit, save DCs and AC shift, and
count multiplies the number in each group. Presets: Quick (HP ×0.75), Standard, Hard (HP and damage
×1.25, +1 to hit, DCs and AC).
