# Host the table app at home

Runs the app with Docker on a machine that stays on, beside whatever else runs there. The home network
keeps using it as before; a public HTTPS address for Ryan's character sheet is optional.

Use a Linux machine (a Raspberry Pi 5 is fine) with
[Docker and Compose](https://docs.docker.com/engine/install/).

## Start it

```bash
git clone https://github.com/Fryymann/rp-dnd-brackenwall.git
cd rp-dnd-brackenwall
bash deploy/home/up.sh
```

It prints the address to open at home. The DM password and Ryan's API key are in `deploy/home/.env`,
made on the first run; change them there and run `up.sh` again.

**Port taken?** Change `BW_HOME_PORT` in that file (and `BW_PROXY_PORT=4852` or similar if 4851 is
taken too), then run `up.sh` again.

**The app already runs here or elsewhere?** Its data is the `app/data` folder. On the same machine, turn
the old service off first (`up.sh` says how) and the data is used as it is. From another machine, stop
the app there and copy its whole `app/data` folder here before starting.

## Let callers in from outside

You need a name that points at your home, and one router port.

1. **A name.** Make a free one at [duckdns.org](https://www.duckdns.org). Put it in `deploy/home/.env` as
   `BW_SITE=<name>.duckdns.org`, with the token from that site as `DUCKDNS_TOKEN=`. The name then
   follows your home address when it changes. With your own domain, set only `BW_SITE` and keep its
   record up to date yourself.
2. **The router.** Give this machine a fixed address, then forward outside TCP port **443** to port
   **8443** on it (`BW_HTTPS_PORT` changes the 8443). The outside port has to be 443, because the
   certificate check uses it.
3. Run `bash deploy/home/up.sh` again. The certificate takes a minute.

**Never forward the home port (4850).** It has no encryption, and its player pages are open.

Test from a phone with Wi-Fi off: `https://<name>.duckdns.org/api/health`. At home, keep using the home
address; many routers cannot reach their own public name from inside.

Outside, every page needs a sign-in. Add Josh and Ryan under **Player sign-ins** on Home. Ryan's
program sends its key: see [the API](../../app/README.md#the-api).

### Something here already answers port 443

Leave `BW_SITE` empty and add the app to that reverse proxy, pointing at port **4851** on this machine. If
the proxy is on another machine or in a container, set `BW_PROXY_BIND=0.0.0.0` so it can reach the
port. The proxy must serve HTTPS, pass the `Host` header on, and put the caller's address last in
`X-Forwarded-For`. In nginx, inside the `server` block for the new name:

```nginx
location / {
    proxy_pass http://127.0.0.1:4851;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_buffering off;       # live updates
    proxy_read_timeout 1h;
}
```

### It does not answer from outside

- Compare the address your router shows for its internet side with the one a "what is my IP" page shows.
  If they differ, your provider shares one address between homes and port forwarding cannot work.
- See what happened: `docker compose -f deploy/home/compose.yaml logs https duckdns` (add
  `--profile https --profile duckdns` after the file name if it lists nothing).

## Update

```bash
git pull && bash deploy/home/up.sh
```

New content or D&D Beyond exports alone need only `git pull` and **Read content again** on Home.

## Backups

A dated copy of the data goes to `app/data/backups` when it starts and every 24 hours, and the newest 14
of each file are kept. They are on the same machine, so copy that folder somewhere else now and then.
