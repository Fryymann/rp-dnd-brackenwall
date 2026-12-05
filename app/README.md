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
