#!/usr/bin/env bash
# Builds the table app and sets it to run on this laptop. Safe to run again after a `git pull`.
set -euo pipefail

app="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
url="http://127.0.0.1:4850"

node="$(command -v node || true)"
if [ -z "$node" ]; then echo "Node 24 or newer is needed, and there is no node on this machine." >&2; exit 1; fi
if [ "$("$node" -p 'Number(process.versions.node.split(".")[0])')" -lt 24 ]; then
  echo "Node 24 or newer is needed; this is $("$node" --version)." >&2
  exit 1
fi

cd "$app"
npm ci
npm run build

units="$HOME/.config/systemd/user"
mkdir -p "$units"
cat > "$units/brackenwall.service" <<UNIT
[Unit]
Description=Brackenwall table app

[Service]
WorkingDirectory=$app
Environment=HOST=127.0.0.1
Environment=PORT=4850
Environment=ORIGIN=$url
ExecStart="$node" build/index.js
Restart=on-failure
RestartSec=1

[Install]
WantedBy=default.target
UNIT

systemctl --user daemon-reload
systemctl --user enable brackenwall.service
systemctl --user restart brackenwall.service

menu="$HOME/.local/share/applications"
mkdir -p "$menu"
cat > "$menu/brackenwall.desktop" <<ENTRY
[Desktop Entry]
Type=Application
Name=Brackenwall
Comment=The table app
Exec=xdg-open $url
Terminal=false
Categories=Game;
ENTRY

echo "Brackenwall is running. Open it from the app menu, or at $url"
