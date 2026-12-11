# Necromantic lair generator: design

Status: **approved by Ian, 2026-12-10, staged plan. Stage 1 (layouts only) in progress.**
Author: Wren, 2026-12-10. Context: [research note](2026-12-10-lair-generator-research.md).

Ian's answers (2026-12-10):
1. Staged plan approved, including that Stage 1 may send us to the Donjon fallback.
2. 12 to 18 rooms is right, "as long as it's not too gnarly": the party can clear them. Layouts
   stay simple: straight corridors, rectangular rooms, few loops.
3. Party: two level-5 PCs (Ranger, Druid) plus Ian's level-5 Cleric NPC, who tags along. Encounter
   budgets use party level 5, size 3. Party size and level stay settings.
4. Time: a simple default, no per-lair tuning. Proposed default, **20 minutes of game time per
   room the party enters** (3 rooms an hour, a 15-room clear is about 5 hours). Ian may change it.
5. Bestiary: 5e-compatible sources only, for now.
6. **Mat (Ian, 2026-12-10):** 25 × 25 squares, with a 2-square margin kept clear all round for notes
   and the compass, so 21 × 21 usable. Ian can draw in portions and may buy a bigger mat.

### What the mat changed (measured, 2026-12-10)

A 12-room lair did not fit 21 × 21 at all (0 of 40 tries), and the first version's lairs averaged
465 floor squares against 441 squares on the usable mat, before any rock between rooms. So:

- **Sheets.** A lair is cut into sheets, each a connected group of rooms that fits the usable mat.
  Each sheet page shows the 25 × 25 mat with numbered columns and rows, and says which column and row
  to start each room on. Mat size and margin are settings: a bigger mat needs fewer sheets.
- **Crossing corridors.** A corridor that joins two sheets is drawn 3 squares past its door on each
  side, with a note of how many squares remain and which sheet it reaches.
- **Tighter lairs.** Corridors are now 1 to 3 squares and rooms are mostly 3 to 6 squares a side
  (a few 7 or 8), and each growth step keeps the placement that makes the whole lair least spread
  out, favouring a squarish outline. Result over 150 seeds: average **2.6 sheets** on the 25 × 25
  mat (was 5.6), about 24 × 23 squares overall (was 44 × 35), room counts unchanged (12 to 18).
  Cost: lairs are denser, with many 1-square corridors.

### Odd-shaped rooms (Ian, 2026-12-10: "they break up the monotony")

Each room is a rectangular **box** with a floor **mask** inside it. Shapes: plain rectangle, L, T,
cross, round and clipped-corner. Every shape is one piece, touches all four sides of its box and is
at least two squares wide everywhere, so a mini always fits (all three are tested over 300 seeds).
Doors are counted along the edges of the box, as before, and only sit where the room has floor.
The key draws each odd room as a picture (`#` floor, `.` rock). Other features may use a room's
empty corners, which packs lairs tighter.
Measured over 200 seeds: about **41% of rooms are odd-shaped** (the weights alone would give 60%;
the packing step favours plain rectangles, so the weights are set higher than the result). Cost:
the average lair now needs **3.1 sheets** on the 25 x 25 mat (2.6 before shapes), at most 5.

## The problem

The city is wide, but the inside of any building is shallow. When the party goes down under one of
the six ritual sites, Ian improvises. We want a prepared dungeon crawl for each site that can fill
most of a session and that makes the party spend game time, so six lairs against about five days
left forces choices.

## What Ian decided (2026-12-10)

- Six lairs, one under each ritual building. Each is a random dungeon, generated in prep.
- Lairs are tied to the city, not to a particular discovery. Any lair may hold discoveries that
  advance the plot.
- Ian draws the dungeon by hand on a **graph mat with wet-erase markers**, with minis. No virtual
  tabletop, no scenic art. He needs a layout and a key: doors, secret doors, traps, monsters,
  treasure.
- Build our own generator for Brackenwall. Donjon may serve as a skeleton or fallback, but our own
  generator is acceptable if Donjon is a problem.
- The creature list may draw on other D&D editions and other fantasy tabletop sources, if we can
  use them the same way as the current bestiary.

## Recommendation

**Build our own generator, in stages, and stop after the first stage for Ian to judge.** Reasons,
including the ones that count against it:

1. For: Donjon's Undead motif gave 3 undead in 23 monster rooms, and Medium size gave 59 rooms.
   Both are knobs we would rather own than work around.
2. For: it must know about Brackenwall: three captives, a raised ancestor, discovery slots, a clock
   cost. Donjon cannot, so a post-pass would end up rewriting most of its output anyway.
3. For: a seed we control stays reproducible. Donjon's output could change if the site updates.
4. Against: layout quality is the risk. Donjon has 15+ years of tuning; ours may produce dull or
   awkward maps. Stage 1 exists to find that out cheaply. If Ian dislikes the layouts, we fall back
   to Donjon's map and run only the Brackenwall content pass over it.
5. Against: more work. Stage 1 is small; later stages are cut if Ian doesn't like Stage 1.

## What Ian gets for each lair

One lair = one seed = one reproducible record, committed to the repo and printable.

1. **Layout page.** Grid squares of 5 ft each; each room as a rectangle with its size in squares
   ("Room 4: 6 x 4 squares"), each corridor with length in squares, and each door's position given as
   an offset from a corner ("north wall, 2 squares from the west corner"). Ian can copy it onto
   the mat room by room as the party opens doors. A small overview diagram on a grid shows how
   rooms connect and which rooms the party can bypass.
2. **Room key.** Per room: features, doors (locked or stuck, DC), secret doors (find DC), trap
   (find and disable DC, damage, save), monsters (name, count, difficulty, stat-block link),
   treasure, and read-aloud text. Room features are templated, so they make sense in a crypt.
3. **Lair sheet.** Theme, entrance from the building above, the three captives and where they are
   held, the raised ancestor, the discovery slots, the time costs, and the overall encounter
   budget.

## What the generator does

- **Inputs:** seed, party level, party size, site ID, target room count, theme. All have defaults;
  the party's level and size come from the HUD's party data, so a tool, not Ian, supplies them.
- **Layout:** rooms and corridors placed on a 5 ft grid. Target 12 to 18 rooms, with loops and
  a few dead ends. Size is a setting, never a surprise.
- **Fixed pieces for every lair:** an entrance from above, three living captives (together or split),
  one raised ancestor whose working all three captives feed ([HM-06]), at least two discovery slots left
  blank for Ian to fill, one secret door minimum, and a way back.
- **Theme per site.** Each of the six buildings gets a flavour from its surface (Cistern floods,
  Library has archives, Carters' Hall has a cart tunnel, and so on). Proposals only: Ian approves
  each one. The creature pools and room-feature lines follow the theme.
- **Encounters:** a budget from party level and size (DMG XP thresholds), spread across rooms
  with a mix of fights, hazards and empty rooms. Monsters come from the pool below.
- **Treasure:** our own small tables by CR and tier (coins, gems and art, a few magic items).
  I have **not** verified that the DMG's hoard tables can be copied, so we write our own. Magic items
  come from Open5e's lists, filtered by rarity.
- **Traps and doors:** our own tables with DCs scaled to level.
- **Time:** every room has a "turns to explore" value, and the lair sheet shows a running total of
  hours. Ian marks rooms done, and the HUD clock advances by the total when the party leaves.
  The default rate is mine to propose and Ian's to change.

## Monsters: widening the bestiary

Today the HUD bakes 331 SRD creatures from Open5e, of which only 19 are undead and about 15 fall in
CR 1/2 to 8. A level-5 party needs far more variety than that.

What I checked (2026-12-10, Open5e v2 API): Open5e serves 301 undead creatures from the SRD
(2014 and 2024) plus Kobold Press (Tome of Beasts 1, 2 and 3, Creature Codex, Black Flag SRD)
and EN Publishing (A5E Monstrous Menagerie). In CR 1/2 to 8 that is **214 entries versus about 15**
(roughly 150 distinct names; the two Tome of Beasts editions and the two SRDs overlap).
They share one stat-block format, which is the same Open5e v2 format the existing bake handles.

Rules I propose:

- **Same Open5e v2 API, same bake script**, extended with an allowlist of source documents. Use
  the 5e-compatible documents first (SRD 5.1 and 5.2, Black Flag, Tome of Beasts, Creature Codex,
  A5E Monstrous Menagerie). "Same way" means a stat block that plays at a 5e table with no
  conversion.
- **Pathfinder, OSR and other systems stay out for now.** Their stat blocks would need conversion
  by hand, which breaks "same way". Ian can overrule.
- **Licensing:** all of these are CC-BY 4.0 or OGL 1.0a. Both need attribution. The repo is public,
  so the bake must carry an attribution line per source (CC-BY) and the OGL Section 15 notices.
  Not done yet; part of Stage 2.
- **Dedupe** the overlapping editions; prefer the newest.
- **Not checked:** that traits, actions, legendary actions and spellcasting from the non-SRD
  documents come through the bake as cleanly as the SRD ones. Stage 2 includes a test on a sample.
- Humanoid enemies (cultists, necromancer-type casters) are thin in the SRD, and I have not yet
  searched the other documents for them.

## Staging, with a definition of done

**Stage 1: layouts only.** Seeded generator that makes the layout, the grid sizes and the door
offsets. No monsters, traps or treasure yet.
Done when: (a) tests pass with the same seed giving the same layout; (b) every room is reachable
and no rooms overlap; (c) I print three sample lairs and Ian says whether he would run them. **If
he says no, we stop and revisit the Donjon fallback.** I'll say plainly if I think the output is
poor.

**Stage 2: contents.** Wider bestiary with attribution, monster, trap, treasure and room-feature
tables, encounter budget, the three captives, the raised ancestor, discovery slots.
Done when: each of the six sites has a committed lair record; Ian reads one cold and agrees it
is runnable; the HUD's stat-block links resolve for every creature used; the smoke test shows
no placeholder text.

**Stage 3: at the table.** A printable page per lair (layout, key, lair sheet), time tracking tied
to the HUD clock, and a hook into whatever "one DM screen" becomes.
Done when: Ian has run one lair at the real table, and I have watched it work on his machine
(Callisto).

## Where it lives

- Generator: `hud/lib/lair.js`, plain JS with no dependencies, usable in Node and the browser like
  the other `hud/lib/` files. Tests in `hud/test/`.
- Committed output: `hud/data/lairs/<site-id>.json` plus a printable HTML page per lair.
- Bestiary change: extends `hud/scripts/build-creatures.js`, with a separate data file.
- It would not write to Notion at any stage. The lair records are prep, not canon.

## Canon points for Noti (Notion wins)

- The Mystery Spine says no chamber is a required step. Lairs the clock pushes the party toward do not
  *require* one, but they change how much of the plot lives underground. Noti should hear that.
- Open in Notion: which raised ancestor is at which site, who guards the lairs (Voss's people,
  Garrick's workers, or both), and the way down at each building (only West Quay has a proposal).
  I will not fill those in; the generator leaves them as marked unknowns.
- The theme for each building is my proposal. Nothing is canon until Noti and Ian say so.

## Not doing

Scenic maps, VTT export, 3D, AI image generation, multi-level mega-dungeons, anything that writes to
Notion, the party-facing view of a lair (players see only what Ian draws on the mat).

## Questions for Ian

1. **Approve the staged plan?** In particular, accept that Stage 1 may end the generator and send us
   to the Donjon fallback.
2. **Length.** I proposed 12 to 18 rooms. Does that fit "most of a session"? I don't know how fast
   your table clears a room.
3. **Party.** The three exports on file are all level 5 (Druid, Cleric, Ranger). Is that the whole
   party, and what level will they be?
4. **Time cost.** Do you want a default (say, 1 hour per 2 to 3 rooms) or a number you set per lair?
5. **Bestiary scope.** Stay with 5e-compatible sources for now?
