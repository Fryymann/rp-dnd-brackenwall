#!/usr/bin/env bash
# Starts the table app on this machine, or updates it after a git pull. Safe to run again.
# The first run makes deploy/home/.env with a DM password and a key for Ryan. Steps: README.md here.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

die() { echo "$*" >&2; exit 1; }
random() { od -An -N"$1" -tx1 /dev/urandom | tr -d ' \n'; }
setting() { sed -n "s/^$1=//p" .env | tail -1; }

docker compose version >/dev/null 2>&1 || die "This needs Docker with Compose: https://docs.docker.com/engine/install/"
docker info >/dev/null 2>&1 || die "Docker is not running, or this user may not use it."

if [ ! -f .env ]; then
  (umask 077; cat > .env) <<ENV
# Settings for deploy/home. Git ignores this file: never commit it.
# The DM sign-in, 12 characters or more.
BW_DM_PASSWORD=$(random 8)
# Keys for the API, as name:key,name:key.
BW_API_KEYS=ryan:$(random 24)

# The port on the home network. Change it if something else uses it.
BW_HOME_PORT=4850

# Outside access. Leave BW_SITE empty to stay on the home network only.
# The public name, such as brackenwall.duckdns.org
BW_SITE=
# The port on this machine that the router sends outside port 443 to.
BW_HTTPS_PORT=8443
# For a duckdns.org name: the token from that site keeps the name on your home address.
DUCKDNS_TOKEN=
ENV
  echo "Made deploy/home/.env with a new DM password and a key for Ryan. Open it to see or change them."
fi

password="$(setting BW_DM_PASSWORD)"
[ "${#password}" -ge 12 ] || die "BW_DM_PASSWORD in deploy/home/.env needs at least 12 characters."

# The data folder belongs to whoever runs this, and so does the app inside its container.
mkdir -p ../../app/data
BW_UID="$(id -u)"
BW_GID="$(id -g)"
export BW_UID BW_GID

site="$(setting BW_SITE)"
port="$(setting BW_HOME_PORT)"
port="${port:-4850}"
profiles=()
if [ -n "$site" ]; then
  [[ "$site" =~ ^[A-Za-z0-9.-]+$ ]] || die "BW_SITE should be a name such as brackenwall.duckdns.org, not: $site"
  profiles+=(--profile https)
  if [ -n "$(setting DUCKDNS_TOKEN)" ]; then
    [[ "$site" == *.duckdns.org ]] || die "DUCKDNS_TOKEN is set, but BW_SITE is not a duckdns.org name."
    profiles+=(--profile duckdns)
  fi
fi

if systemctl --user is-active --quiet brackenwall.service 2>/dev/null; then
  die "The app already runs here as a service (app/scripts/install.sh). Two copies must not share the data. Stop it first:
  systemctl --user disable --now brackenwall.service brackenwall-backup.timer"
fi

docker compose --profile https --profile duckdns stop https duckdns >/dev/null 2>&1 || true
docker compose ${profiles[@]+"${profiles[@]}"} up -d --build --remove-orphans

for _ in $(seq 1 30); do
  if docker compose exec -T app node -e 'fetch("http://127.0.0.1:4850/api/health").then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))' 2>/dev/null; then
    echo
    echo "At home:  http://$(hostname):$port   or this machine's address with :$port"
    if [ -n "$site" ]; then echo "Outside:  https://$site   (once the router forwards port 443 to port $(setting BW_HTTPS_PORT) here)"; fi
    exit 0
  fi
  sleep 1
done
die "The app did not answer. See what it said: docker compose -f deploy/home/compose.yaml logs app"
