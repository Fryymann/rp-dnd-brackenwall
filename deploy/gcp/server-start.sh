#!/usr/bin/env bash
# Runs on the Google Cloud server as root at every boot (deploy.sh installs it as the startup script).
# Mounts the data disk, fetches the passwords, and starts the app with Caddy in front for HTTPS.
# Its output: gcloud compute instances get-serial-port-output brackenwall --zone us-west1-b
set -euo pipefail
export HOME=/root DEBIAN_FRONTEND=noninteractive

DISK="${BW_DISK:-/dev/disk/by-id/google-brackenwall-data}"
DATA=/mnt/brackenwall
UNITS=/etc/systemd/system

meta() { curl -fsS -H 'Metadata-Flavor: Google' "http://metadata.google.internal/computeMetadata/v1/instance/attributes/$1"; }
# New permissions can take a few minutes to reach a new server.
retry() { for _ in $(seq 1 20); do "$@" && return 0; echo "Trying again in 15 s: $*"; sleep 15; done; return 1; }

IMAGE="$(meta bw-image)"
SITE="$(meta bw-site)"
BUCKET="$(meta bw-bucket)"

# The smallest server has 1 GB of memory; a swap file keeps updates from running it out.
if [ ! -f /swapfile ]; then
  fallocate -l 1G /swapfile && chmod 600 /swapfile && mkswap /swapfile
fi
grep -q '^/swapfile ' /proc/swaps || swapon /swapfile

# The data disk outlives the server. It is formatted only when it has nothing on it at all.
if [ -z "$(lsblk -no FSTYPE "$DISK")" ] && ! blkid "$DISK"; then mkfs.ext4 -q "$DISK"; fi
mkdir -p "$DATA"
mountpoint -q "$DATA" || mount "$DISK" "$DATA"
mkdir -p "$DATA/app" "$DATA/caddy"
chown 1000:1000 "$DATA/app" # the app's user in the image

# Security updates install themselves (unattended-upgrades, part of Google's image); the image never
# restarts for them, so allow it at 4:30 am Pacific standard time.
cat > /etc/apt/apt.conf.d/60brackenwall <<'CONF'
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "12:30";
CONF

if ! command -v docker >/dev/null; then
  retry apt-get update -q
  packages=(docker.io)
  # Newer Debian versions ship the docker command separately.
  if apt-cache show docker-cli >/dev/null 2>&1; then packages+=(docker-cli); fi
  retry apt-get install -y -q "${packages[@]}"
fi

# Passwords and keys live in Secret Manager; here they are only in memory (/run).
mkdir -p /etc/brackenwall
install -d -m 700 /run/brackenwall
secret() { gcloud secrets versions access latest --secret="$1"; }
fetch_secrets() {
  local dm keys
  dm="$(secret brackenwall-dm-password)" && keys="$(secret brackenwall-api-keys)" || return 1
  (umask 077; printf 'BW_PUBLIC=1\nBW_DM_PASSWORD=%s\nBW_API_KEYS=%s\n' "$dm" "$keys" > /run/brackenwall/app.env)
}
retry fetch_secrets

pull() {
  gcloud auth print-access-token | docker login -u oauth2accesstoken --password-stdin "https://${1%%/*}" && docker pull -q "$1"
}
retry pull "$IMAGE"
retry docker pull -q caddy:2
docker network inspect brackenwall >/dev/null 2>&1 || docker network create brackenwall

cat > /etc/brackenwall/Caddyfile <<CONF
$SITE {
	header Strict-Transport-Security "max-age=31536000"
	@text path *.js *.css *.svg /api/v1/*
	encode @text gzip
	reverse_proxy app:4850
}
CONF

# systemd runs the containers, so they wait for the data disk and come back after a crash.
# --mount (not -v) refuses to start if the data folder is missing, rather than starting empty.
unit() { # name, docker arguments
  cat > "$UNITS/$1.service" <<CONF
[Unit]
Description=Brackenwall: $1
After=docker.service network-online.target
RequiresMountsFor=$DATA
StartLimitIntervalSec=0

[Service]
ExecStartPre=-/usr/bin/docker rm -f $1
ExecStart=/usr/bin/docker run --rm --name $1 --network brackenwall --log-opt max-size=10m --log-opt max-file=3 $2
ExecStop=/usr/bin/docker stop $1
Restart=always
RestartSec=5
CONF
}
unit brackenwall-app "--network-alias app --env-file /run/brackenwall/app.env --mount type=bind,src=$DATA/app,dst=/data $IMAGE"
unit brackenwall-caddy "-p 80:80 -p 443:443 -p 443:443/udp --mount type=bind,src=/etc/brackenwall/Caddyfile,dst=/etc/caddy/Caddyfile,readonly --mount type=bind,src=$DATA/caddy,dst=/data caddy:2"

# Every night: copy the data, then send the copies to the bucket, which keeps them 60 days.
cat > /usr/local/bin/brackenwall-backup <<CONF
#!/usr/bin/env bash
set -euo pipefail
docker exec brackenwall-app node scripts/backup.mjs
gcloud storage cp --no-clobber "$DATA/app/backups/*" "gs://$BUCKET/"
CONF
chmod 755 /usr/local/bin/brackenwall-backup
cat > "$UNITS/brackenwall-backup.service" <<'CONF'
[Unit]
Description=Brackenwall backup
[Service]
Type=oneshot
Environment=HOME=/root
ExecStart=/usr/local/bin/brackenwall-backup
CONF
cat > "$UNITS/brackenwall-backup.timer" <<'CONF'
[Unit]
Description=Nightly Brackenwall backup
[Timer]
OnCalendar=*-*-* 12:00 UTC
[Install]
WantedBy=timers.target
CONF

systemctl daemon-reload
systemctl restart brackenwall-app brackenwall-caddy
systemctl enable --now brackenwall-backup.timer
docker image prune -af >/dev/null || true
echo "Brackenwall started: https://$SITE"
