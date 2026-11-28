# Brackenwall DM HUD

DM-only reference for running Brackenwall. Design: [../docs/2026-11-22-dm-hud-design.md](../docs/2026-11-22-dm-hud-design.md).
Build plan: [../docs/2026-11-28-dm-hud-v1-plan.md](../docs/2026-11-28-dm-hud-v1-plan.md).

## Use

- Open `index.html` in Chrome (double-click). No server needed.
- Keys: `1`–`6` panels, `/` search people and places, `Esc` clear search.
- **Refresh** pulls the source pages from Notion. It needs the token, pasted once with **Token**;
  it is stored in this Chrome's local storage, which all `file://` pages in this Chrome share.
- **Time → Advance day / Edit** saves the campaign clock to Notion. It checks for changes made
  in Notion first and shows "Saved" only after reading the row back. It is the HUD's only write.

## Build the snapshot (Jupiter)

    cd hud && npm run snapshot

Writes `data/snapshot.js` (git-ignored, DM-only) from Notion and `../dnd_beyond_exports/`, and
prints every panel slice as `ok` or `MISSING`. A `MISSING` line means a Notion heading changed;
update the heading in `sources.js`.

## Test

    cd hud && npm test

## Where things are

- `sources.js`: source pages, which heading sections make each panel, known conflicts.
- `lib/`: shared by Node and the browser. `notion.js` refuses any write except the clock row.
- `app.js`: the page.
