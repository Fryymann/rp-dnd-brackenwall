# Hosting and the player API: design

Author: Claude (Brackenwall project). The API part is what Ian asked for on Dec 21. The
hosting part follows what he chose on Dec 22.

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

## Hosting (at home, Ian Dec 22)

Ian first asked for Google Cloud. It needs a billing account even for the free tier, so he chose to
host on a machine at home that already runs other services, with a router port forwarded for outside
use. How to set it up is in [`deploy/home/README.md`](../deploy/home/README.md).

- **One app, two doors.** The home network uses plain HTTP on one port, exactly as before. Callers from
  outside come through an HTTPS front to a second port, where every page needs a sign-in and the API
  needs a key. Both see the same live game.
- **The router forwards only the HTTPS front**, never the home port.
- **Containers**, so it sits beside other services; every port can be changed. An existing reverse
  proxy can be the front instead.
- **A name that follows the home address.** A free duckdns.org name is kept up to date, or Ian's own.
- **Outside, the app also** marks the sign-in cookie HTTPS only and counts wrong passwords by the
  caller's own address. The DM password needs 12 characters and player passwords 8.

### Limits

- Ryan's API works only while the machine and the home internet are up.
- If the provider shares one public address between homes (CGNAT), port forwarding cannot work.
- Backups sit on the same machine as the data.

## Sources

[Google's free tier needs a billing account](https://docs.cloud.google.com/free),
[duckdns.org's update address](https://www.duckdns.org/spec.jsp).
