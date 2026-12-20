# The table app

Ian's table tools, served from the Raspberry Pi 5 (or Callisto) to phones and laptops on the
home Wi-Fi over plain HTTP. It works with the internet off. Nothing is read from or sent to
Notion yet.

Build spec: [`docs/2026-12-19-table-tools-build-spec.md`](../docs/2026-12-19-table-tools-build-spec.md).

| Page | Who | What |
| --- | --- | --- |
| `/` Home | DM | clock and bell, party, what just happened (undo), crawls, content status, player sign-ins |
| `/discoveries` | DM | the discovery tracker |
| `/map` | DM | put the party marker on the city map |
| `/display` | open | the table display: the map and the marker (`BW_OPEN_DISPLAY=0` puts it behind the DM sign-in) |
| `/play` | open | the players' phone view: day, time, where the party is, places they have seen |

Everything is DM only unless [`src/lib/access.js`](src/lib/access.js) lists it as open. Player
screens are sent only what [`src/lib/server/projection.js`](src/lib/server/projection.js) allows.

## Install (Pi 5 or Callisto)

Needs Node 24 or newer. Make `app/.env` first (it is git-ignored; key names are in
[`../.env.example`](../.env.example)):

```bash
BW_DM_PASSWORD=<a password for the DM sign-in>
BW_HOST=0.0.0.0
```

```bash
bash app/scripts/install.sh
```

That builds the app, runs it as a service that starts at boot and after a crash, sets a nightly
database backup, checks it answers, and prints the addresses to open (and a QR code for the
player view if `qrencode` is installed). On the Pi the address is `http://<hostname>.local:4850`.
Leave `BW_HOST` out to keep it on that machine only.

Sign in as **DM** with the password. Changing `BW_DM_PASSWORD` and running the install again
changes the password. **Sign out everywhere** on Home ends every sign-in on every device.
Player sign-ins are optional; players see the same open view either way.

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

The table display, with a marker for where the party is.

1. In the app, press **Party map**. Click the map where the party is, or type a place into **Jump to a place** (a jump is close, not exact; click to fix it). A label is optional and is shown to the players.
2. Press **Open player window** (or **Display** in the top bar), or open `/display` on the TV or a second monitor. It follows at once, with no need to reload; so does `/play` on the players' phones.
3. **Remove marker** takes the marker off the players' screen.

The player window is sent only the picture and the marker (and its label). It never receives place names or IDs, the outline, or any DM text. The picture is `assets/Working/A-v4-brackenwall-illustrated.png`, set by `BW_PLAYER_MAP`. The marker is kept in `app/data/party-location.json`, so it survives a restart.

## The clock and undo

Home shows the campaign day and time and the days left to the bell. **+10 min**, **+1 hour** and
**+8 hours** move it on; **Set the clock…** and **Set the bell…** set them. Every change is an
entry in an append-only log (`app/data/brackenwall.db`), listed under **Just happened**: the
newest can be undone, and an undo is logged too, so nothing is ever erased.

## Where it is saved

In `app/data/`: `brackenwall.db` (sign-ins and the event log), `tracker.db` (discoveries) and
`party-location.json`. None of it is in git, and `git pull` leaves it alone. `npm run backup`
(nightly, once installed) copies `brackenwall.db` to `app/data/backups/` and keeps the newest 14.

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
npm run smoke       # the built app end to end, on throwaway data (sign-in, locks, leaks, live updates)
npm start           # the built app on this machine only, http://127.0.0.1:4850
npm run dev         # http://127.0.0.1:4850
```

| Setting | Default |
| --- | --- |
| `BW_DM_PASSWORD` | none: no DM sign-in until it is set |
| `BW_HOST` | `127.0.0.1`; `0.0.0.0` for the home network |
| `PORT` | `4850` |
| `BW_OPEN_DISPLAY` | `1`; `0` puts `/display` behind the DM sign-in |
| `BW_CONTENT_DIR` | `../content` |
| `BW_DATA_DIR` | `data` (never committed) |
| `BW_OUTLINE` | `outline/active.md` |
| `BW_PLAYER_MAP` | `../assets/Working/A-v4-brackenwall-illustrated.png` |
| `BW_ATLAS_COORDS` | `../assets/DM-Only/A-v4-street-atlas.coords.json` (read only to list places for the jump box) |

## Prep content

The tools' prep data (crawls, stat lines, tables, facts) lives in [`content/`](../content/README.md)
as JSON. `npm run check-content` validates it; `npm test` runs that check too.
