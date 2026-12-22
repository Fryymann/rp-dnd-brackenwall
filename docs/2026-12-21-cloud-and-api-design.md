# Google Cloud and the player API: design

Author: Claude (Brackenwall project). The API part is what Ian asked for on Dec 21. The
hosting part follows the setup he picked on Dec 22.

## The API (built)

Ryan is building his own digital character sheet. The first endpoint gives it a character's D&D
Beyond export; many more will follow. How to call it is in [`app/README.md`](../app/README.md#the-api).

- **Part of the table app**, under `/api/v1`, so later endpoints can read the live clock, fights and
  map the app already holds.
- **The saved export, not a fresh pull.** It returns the newest file in `dnd_beyond_exports/`,
  unchanged. A character levelled up on D&D Beyond shows after Ian exports it again.
- **One key per person**, set in `BW_API_KEYS`. A key opens `/api/v1` and nothing else.
- **Player characters only.** Both are open to any key holder. The DM's on-hand characters are not
  listed or served.
- **Callable from a web page on any site**, since the sheet's address is not known yet.

## Hosting (one small server, picked by Ian Dec 22)

The app is one Node process that keeps its state in SQLite files and holds connections open for live
updates, so it runs unchanged on one small server. How to set it up is in
[`deploy/gcp/README.md`](../deploy/gcp/README.md).

| Setup | For | Against |
| --- | --- | --- |
| **One small server** (Compute Engine `e2-micro`, Oregon). **Picked** | Runs the app unchanged; server and disk are in the free tier | A Linux server; the public address may be about $3.65 a month |
| Cloud Run for everything | No server; HTTPS address included | Local files vanish on restart, so SQLite must be copied to storage and restored; two copies can overlap during a deploy |
| Cloud Run for the API, app stays home | Game night works with the internet down | Later endpoints cannot read live state without a sync |

- **A new project of its own**, made by `deploy/gcp/deploy.sh`. The same script updates it.
- **The app in a container, Caddy in front** for HTTPS. The image is built off the server and kept in
  a private registry, because it holds DM-only content.
- **Its data on a disk that outlives the server**, copied to a bucket every night.
- **Passwords and keys in Secret Manager**, made by the script and never printed.

What changed in the app for a public address (`BW_PUBLIC=1`; the home setup is unchanged):

1. The sign-in cookie is HTTPS only.
2. The wrong-password lockout sees the caller's own address, not the proxy's.
3. `/play` needs a player or DM sign-in and `/display` needs the DM's. **(Claude's call)**
   `BW_OPEN_PLAY=1` and `BW_OPEN_DISPLAY=1` open them.
4. The DM password needs 12 characters and player passwords 8.

### Open for Ian

- Whether the Raspberry Pi stays as a fallback for a night without internet. The two do not share data.

## Sources

[Free tier limits](https://docs.cloud.google.com/free/docs/free-cloud-features),
[external address price](https://cloud.google.com/vpc/pricing) (the page does not say whether the free
tier covers it), [Cloud Run instance limits](https://docs.cloud.google.com/run/docs/configuring/max-instances-limits),
[Cloud Storage mounts](https://docs.cloud.google.com/run/docs/configuring/services/cloud-storage-volume-mounts).
