# Brackenwall DM HUD

DM-only reference for running Brackenwall. Design: [../docs/2026-11-22-dm-hud-design.md](../docs/2026-11-22-dm-hud-design.md).
Build plan: [../docs/2026-11-28-dm-hud-v1-plan.md](../docs/2026-11-28-dm-hud-v1-plan.md).

## Use

- Open `index.html` in Chrome (double-click). No server needed.
- Keys: `1`–`6` story panels, `7` Encounters, `8` Rules, `9` Cards, `0` Damage, `w` Wild Shape; `/` search people and places, `Esc` clear search.
- **Encounters** has two views. **Investigation** runs the investigation by zone (pick a location, Day / Night, resume the pinned live scene, mark beats, clues and connections, ritual chambers). It saves only in this Chrome, writes nothing to Notion and never touches the clock. Design: [../docs/2026-11-28-hud-investigation-zones-design.md](../docs/2026-11-28-hud-investigation-zones-design.md). **City cards** shows Noti's City Encounters; **Roll d12** picks a roaming card and records nothing.
- **Rules** shows Spells (Unified Library), Items and Bestiary (Open5e) with full text.
- **Refresh** pulls live from Notion: story pages, clock, encounters, and the rules lists and stats
  (about 17 s). Rules text is reused for unchanged pages; a changed page loads its text when opened.
  The Party table (D&D Beyond exports) updates with `git pull`. The npm scripts are optional. It needs the token, pasted once with **Token**;
  it is stored in this Chrome's local storage, which all `file://` pages in this Chrome share.
- **Wild Shape** lists the beasts Barklar can become (CR ½ or lower, no fly or swim speed, plus exceptions listed in `sources.js`: Black Bear) with attacks, traits and the stat block, and holds the six he knows. The six are saved in this Chrome only.
- **Damage** tracks collateral damage the party causes (Notion database "Collateral Damage"). It adds incidents and changes their Status, with the same changed-in-Notion check and read-back as the clock.
- **Time → Advance day / Edit** saves the campaign clock to Notion. It checks for changes made
  in Notion first and shows "Saved" only after reading the row back. Besides the Damage panel, it is the HUD's only write.

## Build the snapshot (Jupiter)

    cd hud && npm run snapshot

Writes `data/snapshot.js` (committed, so a `git pull` brings the latest data) from Notion and `../dnd_beyond_exports/`, and
prints every panel slice as `ok` or `MISSING`. A `MISSING` line means a Notion heading changed;
update the heading in `sources.js`.

## Build the rules data

    cd hud && npm run rules

Writes `data/rules.js` (committed). The first run fetches about 1,000
page bodies (about 4 minutes); later runs re-fetch only pages edited since, in seconds.
`npm run rules -- --rows-only` refreshes lists and stats only; cards without text then load it
from Notion when opened online.

## Build the Wild Shape attacks

    cd hud && npm run wildshape

The Notion bestiary has no attacks, only a link to Open5e. This follows each eligible form's link and writes `data/wildshape.js` (committed). Rerun it after changing `wildShape.extraForms` in `sources.js` or rebuilding the rules.

## Test

    cd hud && npm test

## Where things are

- `sources.js`: source pages, which heading sections make each panel, known conflicts.
- `lib/`: shared by Node and the browser. `notion.js` refuses any write except the clock row.
- `app.js`: the page.

## Build the creature stat blocks

    cd hud && npm run creatures

The Notion bestiary has headline numbers only. This follows each entry's Open5e link and writes `data/creatures.js` (committed): every creature's AC, HP, abilities, traits and actions, for the atlas's encounter-creature panel. It checks CR and type against Notion, writes nothing if anything is off, and takes about a minute. Open5e SRD 5.2 is CC-BY-4.0; the file carries the attribution. Rerun it after rebuilding the rules. The city presets (ruffians and thugs, city watch, and so on) and the wilderness types are in `lib/creatures.js`; the build fails if a preset names a creature the bestiary lacks. Open5e lists no habitat data, so "wilderness" is a set of creature types. Giant Fly has no actions in Open5e's own data.
