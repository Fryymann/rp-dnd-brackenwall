# Random dungeon generators for the six necromantic lairs: research

Status: **research note, not a design.** Nothing built. Ian has not approved an approach.
Author: Wren, 2026-12-10. Written from Ian's brief in the Hermes session of that date.

## What Ian asked for

- Each of the six ritual buildings has a necromantic lair beneath it. Each lair is a random
  dungeon the party can crawl for most or all of a session.
- Generated ahead of time in prep, so Ian can pull one up when the party finds the way down.
- Lairs are tied to the city, not to specific discoveries. Any lair may hold discoveries that
  move the plot on.
- Time pressure: hours spent underground advance the clock. Six lairs and about five days left
  means the party has to choose.
- Problem being solved: the city is wide, but a building the party enters is shallow.

The six buildings (from `hud/data/zones.js`, which is hand-written prep, not canon):
West Quay Exchange (BW-N31-01), Brackenwall Public Library (BW-N04-02), Eastgate Carters' Hall
(BW-N40-02), Woodgate Aid House (BW-S39-03), Well Lane Cistern (BW-S55-05), South Market Shelter
(BW-S32-01).

## Canon already on file that this touches (check with Noti; Notion wins)

Per `zones.js`, citing the Mystery Spine in Notion: three living captives are held deep beneath
each outer site (18 in all) until the final sacrifice; the chambers are not joined by walkable
tunnels; "the catacomb layout is open"; no chamber is a required step. Six separate lairs fit
all of that. A lair the party is *pushed* toward by the clock would loosen "not a required
step" in spirit, so Noti should hear about it.

## What I verified by using it (2026-12-10)

**Donjon 5e Random Dungeon Generator** (donjon.bin.sh/5e/dungeon). I built a dungeon with
level 5, party of 4, motif Undead, seed 20261210.

- Inputs: name, level, party size, motif (None, Abandoned, Aberrant, Giant, Undead, Vermin,
  Aquatic, Desert, Underdark, Arcane, Fire, Cold, Abyssal, Infernal), **random seed**, size
  (Fine to Colossal, Custom), layout shape, room layout/size, doors, corridors, dead ends,
  stairs, map style, grid.
- Output: a numbered map PNG (817x1041) and a keyed list per room: doors with DCs and HP,
  secret doors, monsters with CR, mm page and XP difficulty, coin and gem treasure, trap with
  find/disable DCs, hidden chests, room features.
- **Size problem.** Medium gave **59 rooms** and a maze-like map. Too big for one table session
  without cutting. Size has to be tuned down and measured.
- **Motif problem.** The Undead motif gave 23 monster rooms; only three were undead (Shadow,
  Specter, Ogre Zombie). The rest were kobolds, darkmantles, gray oozes, orcs, cultists and the
  like. Not a necromancer's lair without a replacement pass.
- Flavour is generic. Good feature lines ("broken magic circle", "ghostly wailing") but nothing
  ties a room to a city, a ritual or an NPC.
- Treasure is plain: coins, gems, a few scrolls and potions. Fine as a base.
- **Not verified:** the JSON export. A search snippet says it exists; I did not find the link on
  the page I used. Donjon's terms of reuse for generated maps were not read.

**Donjon 5e Five Room Dungeon Generator.** Gives five described rooms (entrance, puzzle, trick,
climax, reward). Shorter and more narrative; probably the right scale for a single lair, or for
side branches. Seen on the page only; not tested in depth.

**Donjon 5e Random Generator** (encounters, traps, treasure, NPCs, trinkets, magic items) and
**Random Encounter / Treasure generators.** Encounter generator takes party size, level,
difficulty, environment and treasure setting. The treasure page takes CR and hoard/individual
type. Seen, not exercised.

## Found only through search snippets (not exercised; treat as leads)

- **Watabou One Page Dungeon** (watabou.github.io/dungeon.html): small dungeon with short keyed
  descriptions. Itch page says its images can be used and modified freely, including in
  commercial adventures; exports PNG, SVG, Markdown, JSON.
- **Dungeon Scrawl** (random dungeon tool + editor): free in a browser; an editable map is its
  selling point. Dungeon Scrawl is also a target for Watabou JSON.
- **Roll20's new procedural dungeon generator** (press, May 2026, "0% AI"): not looked at.
- **Dungeon Alchemist / DungeonFog**: paid mapmakers, polished maps. Not looked at.
- Treasure: **5etools Loot Generator** (Fizban's rules), **I Loot the Body** (DMG ch. 7 method),
  **RPGBOT** treasure generator, **Donjon treasure** (DMG tables).
- Books: **DMG (2014) Appendix A, Random Dungeons** (dice tables for passages, chambers, doors,
  stairs); **Tome of Adventure Design** (Frog God Games / Mythmere; mostly random tables, written
  for Swords & Wizardry and Pathfinder, so stats need converting).

## Open points for Ian (see the chat for the questions)

1. Raw generator output versus a necromantic-lair pass on top of it (monster swap, per-lair
   identity, captives, discovery slots).
2. Target size and play length for one lair.
3. How much of each lair is generated vs written, and who does the finishing.
4. Where the files live and how Ian opens one at the table (HUD, atlas, or app).
5. Reuse terms for generator output, since this repo is public.
