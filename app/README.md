# The table app

Ian's DM screen on Callisto. This first slice is the discovery tracker: the plotline's layers,
what the party has found and when, and notes. It runs on the laptop only and works with Wi-Fi
off. Nothing is read from or sent to Notion yet.

Design: [`docs/2026-12-04-table-app-design.md`](../docs/2026-12-04-table-app-design.md).

## Install

Needs Node 24 or newer.

```bash
bash app/scripts/install.sh
```

That builds the app, starts it as a background service that comes back after a login or a
crash, and adds **Brackenwall** to the app menu. It is also at <http://127.0.0.1:4850>. It ends
with a check: `Checked: running, … discoveries loaded, saving to …`.

The first time, tick what the party already knows, then press **Done setting up**. Everything
ticked before that is recorded as "before tracking".

## Update

```bash
git pull
bash app/scripts/install.sh
```

## At the table

- Open it and pick up where you left off. There is nothing to start or end.
- Only the box ticks a discovery.
- Ticking and typing save by themselves. The top right says **Saved**; a red **NOT SAVED** bar
  means the app is not answering, and it keeps retrying while the page stays open.
- Changes are dated so you can see when something was learned. A change more than 12 hours after
  the previous one counts as a new day of play.

## The player map

A second window for the players, with a marker for where the party is.

1. In the app, press **Party map**. Click the map where the party is, or type a place into **Jump to a place** (a jump is close, not exact; click to fix it). A label is optional and is shown to the players.
2. Press **Open player window**, or open <http://127.0.0.1:4850/player> in a second browser window and drag it to the second monitor. It follows within a couple of seconds, with no need to reload.
3. **Remove marker** takes the marker off the players' screen.

The player window is sent only the picture and the marker (and its label). It never receives place names or IDs, the outline, or any DM text. The picture is `assets/Working/A-v4-brackenwall-illustrated.png`, set by `BW_PLAYER_MAP`. The marker is kept in `app/data/party-location.json`, so it survives a restart.

## Where it is saved

On the laptop's drive, in `app/data/tracker.db`. It is not in git, and `git pull` leaves it
alone. There is no second copy yet.

## Change the outline

Edit [`outline/active.md`](outline/active.md), then press **Refresh** in the app. Only the
"Active plot outline" section is read: `### [HM-L1] Layer title`, then numbered discoveries
written `[HM-01] **Label:** detail`.

**An ID never changes and is never reused.** Ticks and notes are filed under it, so rewording and
reordering are safe. A discovery you remove is listed at the bottom of the screen with its ticks.
If the file has a mistake, the app says what it is and keeps showing the last good copy.

## For developers

```bash
npm install
npm test            # unit tests
npm run build
npm run smoke       # the built app end to end, on throwaway data
npm start           # the built app, http://127.0.0.1:4850
npm run dev         # http://127.0.0.1:4850
```

| Setting | Default |
| --- | --- |
| `BW_DATA_DIR` | `data` (never committed) |
| `BW_OUTLINE` | `outline/active.md` |
| `BW_PLAYER_MAP` | `../assets/Working/A-v4-brackenwall-illustrated.png` |
| `BW_ATLAS_COORDS` | `../assets/DM-Only/A-v4-street-atlas.coords.json` (read only to list places for the jump box) |

## Prep content

The tools' prep data (crawls, stat lines, tables, facts) lives in [`content/`](../content/README.md)
as JSON. `npm run check-content` validates it; `npm test` runs that check too.
