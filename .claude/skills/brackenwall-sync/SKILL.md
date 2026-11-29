---
name: brackenwall-sync
description: Use when Ian has dropped new or re-exported D&D Beyond character sheets into dnd_beyond_exports/, or asks to sync, resync or update the HUD's party or character data, or to pull Brackenwall data from Notion into the repo.
---

# Brackenwall sync

Ian exports characters from D&D Beyond and drops the JSON files into `dnd_beyond_exports/`.
They are player characters or on-hand characters (stand-by NPCs and helpers he may bring in).
Re-exporting a character adds a new dated file; the HUD shows the newest export per character.
This skill rebuilds the HUD data, sorts out new characters with Ian, and commits everything.

Read `AGENTS.md` first if you have not this session. Everything goes in this public repo on
purpose, including DM-only content; only tokens and credentials (`.env`) stay out. Do not raise
privacy concerns about campaign content.

## Steps

1. **Get current.** From the repo root, run `git pull --rebase --autostash`.
2. **Check the files.** Run `git status --short dnd_beyond_exports/` and confirm the new files are
   there. They are raw inputs, so never edit, rename or strip them. Leave older exports of the
   same character in place unless Ian asks you to remove them.
3. **Rebuild.** Run `cd hud && npm run sync`. It reads `NOTION_TOKEN` from `.env`; never print,
   echo or cat the token or `.env`. If the token is missing, ask Ian to add `NOTION_TOKEN=` to
   `.env` himself.
4. **Read the report.** Each character is marked `NEW`, `UPDATED` or `unchanged`, and as a
   `player character` or `on-hand`.
   - **NEW** characters default to on-hand. Ask Ian whether each new one is a player character.
     If it is, add its id as a string to `playerCharacterIds` in `hud/sources.js`, with a comment
     naming the character and player, then run `npm run sync` again.
   - **ERROR** on a file means the JSON could not be read. Tell Ian; do not edit the file.
   - **MISSING** or **ERROR** lines from the Notion part mean a source heading or page changed.
     The snapshot is still written with what loaded. Report it to Ian; do not edit Notion to fix
     it, and do not edit `hud/sources.js` headings unless Ian asks.
5. **Commit and push.** Stage only what changed:

   ```
   git add dnd_beyond_exports/ hud/data/snapshot.js hud/sources.js
   git commit -m "claude: sync D&D Beyond exports (<character names>)"
   git push
   ```

   Never `git add -A` or `git add .`. Never stage `.env`. If the push is rejected, run
   `git pull --rebase --autostash` and push again.
6. **Tell Ian** what changed (new, updated, PC or on-hand), and that reloading the HUD page
   shows it. On another machine, `git pull` brings it.

## Optional

- **Rules data** (spells, items, bestiary) does not need this skill: the HUD's Refresh button
  pulls it live. To also refresh the offline copy, run `npm run rules` in `hud/` (seconds when
  little changed) and commit `hud/data/rules.js`.
- Run the tests with `cd hud && npm test` if you changed any code (you should not need to).
