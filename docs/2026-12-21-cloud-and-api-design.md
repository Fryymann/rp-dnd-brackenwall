# Google Cloud and the player API: design

Author: Claude (Brackenwall project). The API part is what Ian asked for on Dec 21 and is built. The
hosting part is a **draft: nothing is built until Ian picks a setup**.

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

## Hosting (draft)

Ian asked for a new Google Cloud project (Dec 21). The app is one Node process that keeps its state in
SQLite files and holds connections open for live updates.

| Setup | For | Against |
| --- | --- | --- |
| **One small server** (Compute Engine `e2-micro`, Oregon). Proposed | Runs the app unchanged; server and disk are in the free tier | A Linux server to keep updated; the public address may be about $3.65 a month |
| Cloud Run for everything | No server; HTTPS address included | Local files vanish on restart, so SQLite must be copied to storage and restored; two copies can overlap during a deploy |
| Cloud Run for the API, app stays home | Game night works with the internet down | Later endpoints cannot read live state without a sync |

### The proposed setup

- The app in a container, built off the server (1 GB of memory is tight for the build).
- Caddy in front for HTTPS. It needs a hostname that points at the server.
- The database on the server's disk, with a nightly copy to a Cloud Storage bucket. Today's backup
  copies only `brackenwall.db`; it must also take `tracker.db` and `party-location.json`.
- `BW_DM_PASSWORD` and `BW_API_KEYS` in Secret Manager.

### What must change before the app is on the public internet

The app was written for the home network, over plain HTTP:

1. The sign-in cookie must be marked Secure, and the app must know it is behind HTTPS.
2. The wrong-password lockout must see the caller's real address. Behind a proxy every caller looks
   the same, so one stranger could lock the DM out.
3. `/play` and `/display` are open to anyone on the home Wi-Fi. On the internet that means anyone with
   the address, so they need a decision. Proposed: player sign-in for `/play`, DM sign-in for `/display`.

### Open for Ian

- Which setup.
- A domain or hostname, if it is the small server.
- Whether the Raspberry Pi stays as a fallback for a night without internet.

## Sources

[Free tier limits](https://docs.cloud.google.com/free/docs/free-cloud-features),
[external address price](https://cloud.google.com/vpc/pricing) (the page does not say whether the free
tier covers it), [Cloud Run instance limits](https://docs.cloud.google.com/run/docs/configuring/max-instances-limits),
[Cloud Storage mounts](https://docs.cloud.google.com/run/docs/configuring/services/cloud-storage-volume-mounts).
