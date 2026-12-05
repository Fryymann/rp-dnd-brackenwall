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
crash, and adds **Brackenwall** to the app menu. It is also at <http://127.0.0.1:4850>.

The first time, tick what the party already knows, then press **Done setting up**. Everything
ticked before that is recorded as "before tracking".

## Update

```bash
git pull
bash app/scripts/install.sh
```

## At the table

- Ticking and typing save by themselves. The top right says **Saved**; a red **NOT SAVED** bar
  means the app is not answering, and it keeps retrying while the page stays open.
- There is no Start button. A change made more than 12 hours after the previous one starts a new
  session, dated that day.

## USB copy

Make a folder called `brackenwall-backup` on a USB stick and leave the stick plugged in. The app
keeps `tracker.db` there, refreshed after each change and every 30 seconds. The header shows when
it last copied.

It will not overwrite a copy that holds other data, that is newer than the laptop's, or that it
cannot read; the header says so instead. That protects the stick on a new or wiped laptop. If you
really mean to start over, rename or delete `tracker.db` on the stick.

## Restore from the stick

After a new or wiped laptop: install, then restore **before** ticking anything.

```bash
systemctl --user stop brackenwall
mkdir -p app/data
cp "/media/$USER/<stick>/brackenwall-backup/tracker.db" app/data/tracker.db
rm -f app/data/tracker.db-journal
systemctl --user start brackenwall
```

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
| `BW_BACKUP_ROOTS` | `/media/$USER` and `/run/media/$USER` |
