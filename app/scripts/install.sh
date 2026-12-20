#!/usr/bin/env bash
# Builds the table app and runs it as a service on this machine (the Pi 5, or Callisto).
# Safe to run again after a `git pull`. Settings live in app/.env (see ../.env.example).
set -euo pipefail

app="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

node="$(command -v node || true)"
if [ -z "$node" ]; then echo "Node 24 or newer is needed, and there is no node on this machine." >&2; exit 1; fi
if [ "$("$node" -p 'Number(process.versions.node.split(".")[0])')" -lt 24 ]; then
  echo "Node 24 or newer is needed; this is $("$node" --version)." >&2
  exit 1
fi

cd "$app"
if [ ! -f .env ]; then
  echo "There is no app/.env yet. Make one with at least:" >&2
  echo "  BW_DM_PASSWORD=<a password for the DM sign-in>" >&2
  echo "  BW_HOST=0.0.0.0        (so phones on the home Wi-Fi can reach it)" >&2
  exit 1
fi
chmod 600 .env
# Read the settings without running the file as a script.
setting() { "$node" -e 'process.loadEnvFile(".env"); process.stdout.write(process.env[process.argv[1]] ?? "")' "$1"; }
if [ -z "$(setting BW_DM_PASSWORD)" ]; then echo "Set BW_DM_PASSWORD in app/.env first." >&2; exit 1; fi
host="$(setting BW_HOST)"; host="${host:-127.0.0.1}"
port="$(setting PORT)"; port="${port:-4850}"
url="http://127.0.0.1:$port"

npm ci
npm run build

units="$HOME/.config/systemd/user"
mkdir -p "$units"
cat > "$units/brackenwall.service" <<UNIT
[Unit]
Description=Brackenwall table app
After=network-online.target

[Service]
WorkingDirectory=$app
ExecStart="$node" scripts/serve.mjs
Restart=on-failure
RestartSec=2

[Install]
WantedBy=default.target
UNIT

# A copy of the database every night (data/backups/, newest 14 kept).
cat > "$units/brackenwall-backup.service" <<UNIT
[Unit]
Description=Brackenwall database backup

[Service]
Type=oneshot
WorkingDirectory=$app
ExecStart="$node" scripts/backup.mjs
UNIT
cat > "$units/brackenwall-backup.timer" <<UNIT
[Unit]
Description=Nightly Brackenwall database backup

[Timer]
OnCalendar=*-*-* 04:00
Persistent=true

[Install]
WantedBy=timers.target
UNIT

systemctl --user daemon-reload
systemctl --user enable --now brackenwall-backup.timer
systemctl --user enable brackenwall.service
systemctl --user restart brackenwall.service
# Keep it running after logout and start it at boot, without anyone signed in.
loginctl enable-linger "$USER" 2>/dev/null || echo "Note: run 'sudo loginctl enable-linger $USER' so the app starts at boot."

# Quick check: the app answers, it has a DM account, and the content loaded.
if ! "$node" -e '
  const url = process.argv[1];
  (async () => {
    for (let tries = 0; tries < 60; tries++) {
      try {
        const h = await (await fetch(url + "/api/health")).json();
        if (!h.hasDm) throw new Error("no DM account: set BW_DM_PASSWORD in app/.env");
        if (h.contentErrors) console.warn(`Warning: ${h.contentErrors} problem(s) in content/; run npm run check-content`);
        console.log(`Checked: running, ${h.records} content records loaded.`);
        return;
      } catch (error) {
        if (tries === 59) { console.error("Check failed: " + (error.cause?.code ?? error.message)); process.exit(1); }
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    }
  })();
' "$url"; then
  echo "See what the app said with: journalctl --user -u brackenwall -n 30" >&2
  exit 1
fi

echo
if [ "$host" = "0.0.0.0" ]; then
  name="$(hostname).local"
  echo "Brackenwall is ready on the home network:"
  echo "  http://$name:$port          (phones and laptops on the same Wi-Fi)"
  for ip in $(hostname -I 2>/dev/null); do case "$ip" in *:*) ;; *) echo "  http://$ip:$port" ;; esac; done
  echo "  Table display: http://$name:$port/display    Players: http://$name:$port/play"
  if command -v qrencode >/dev/null; then echo; qrencode -t ansiutf8 "http://$name:$port/play"; fi
else
  echo "Brackenwall is ready on this machine only: $url"
  echo "Set BW_HOST=0.0.0.0 in app/.env and run this again to reach it from phones."
fi
