#!/usr/bin/env bash
# Puts the table app on Google Cloud: one small server in a project of its own. Run it again to
# update; it keeps the data, the passwords and the address. Steps and costs: deploy/gcp/README.md
#
#   bash deploy/gcp/deploy.sh
#
# Settings (optional, from the environment):
#   BW_PROJECT   the project ID (default: the project this script made before, or a new one)
#   BW_BILLING   the billing account ID, needed only if you have more than one
#   BW_SITE      your own host name; default is <address>.sslip.io, which needs no domain
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."

REGION=us-west1
ZONE=us-west1-b
NAME=brackenwall

say() { printf '\n== %s\n' "$*"; }
die() { echo "$*" >&2; exit 1; }
quiet() { "$@" >/dev/null 2>&1; }

command -v gcloud >/dev/null || die "This needs gcloud. The easy way is Cloud Shell: https://shell.cloud.google.com"
quiet docker info || die "This needs Docker running. Cloud Shell has it: https://shell.cloud.google.com"
[ -n "$(gcloud config get-value account 2>/dev/null)" ] || die "Sign in first: gcloud auth login"

say "Project"
PROJECT="${BW_PROJECT:-}"
if [ -z "$PROJECT" ]; then
  PROJECT="$(gcloud projects list --filter="labels.app=$NAME AND lifecycleState=ACTIVE" --format='value(projectId)')"
  [ "$(wc -w <<<"$PROJECT")" -le 1 ] || die "More than one project is labelled app=$NAME. Set BW_PROJECT to the right one."
  [ -n "$PROJECT" ] || PROJECT="$NAME-$(od -An -N3 -tx1 /dev/urandom | tr -d ' \n')"
fi
if quiet gcloud projects describe "$PROJECT"; then
  echo "Using $PROJECT"
else
  gcloud projects create "$PROJECT" --name="Brackenwall" --labels="app=$NAME"
fi

if [ "$(gcloud billing projects describe "$PROJECT" --format='value(billingEnabled)' 2>/dev/null)" != "True" ]; then
  BILLING="${BW_BILLING:-$(gcloud billing accounts list --filter=open=true --format='value(name.basename())')}"
  [ -n "$BILLING" ] || die "There is no open billing account. Make one at https://console.cloud.google.com/billing and run this again."
  [ "$(wc -w <<<"$BILLING")" -eq 1 ] || die "You have several billing accounts. Set BW_BILLING to one of: $(tr '\n' ' ' <<<"$BILLING")"
  gcloud billing projects link "$PROJECT" --billing-account="$BILLING"
fi

g() { gcloud --project="$PROJECT" --quiet "$@"; }

say "Google services"
g services enable compute.googleapis.com secretmanager.googleapis.com artifactregistry.googleapis.com storage.googleapis.com iap.googleapis.com iam.googleapis.com

say "The server's own account, and what it may read"
SA="$NAME-server@$PROJECT.iam.gserviceaccount.com"
if ! quiet g iam service-accounts describe "$SA"; then
  g iam service-accounts create "$NAME-server" --display-name="Brackenwall server"
  sleep 10 # a new account takes a moment to be known everywhere
fi

random() { od -An -N"$1" -tx1 /dev/urandom | tr -d ' \n'; }
secret() { # name, first value (kept as it is on later runs)
  quiet g secrets describe "$1" || g secrets create "$1" --replication-policy=automatic
  [ -n "$(g secrets versions list "$1" --limit=1 --format='value(name)')" ] || printf %s "$2" | g secrets versions add "$1" --data-file=-
  g secrets add-iam-policy-binding "$1" --member="serviceAccount:$SA" --role=roles/secretmanager.secretAccessor >/dev/null
}
secret "$NAME-dm-password" "$(random 12)"
secret "$NAME-api-keys" "ryan:$(random 24)"

quiet g artifacts repositories describe "$NAME" --location="$REGION" ||
  g artifacts repositories create "$NAME" --location="$REGION" --repository-format=docker
g artifacts repositories add-iam-policy-binding "$NAME" --location="$REGION" --member="serviceAccount:$SA" --role=roles/artifactregistry.reader >/dev/null
# Old versions of the app are deleted, so storage stays inside the free allowance.
g artifacts repositories set-cleanup-policies "$NAME" --location="$REGION" --policy=deploy/gcp/image-cleanup.json >/dev/null

BUCKET="$PROJECT-backups"
if ! quiet g storage buckets describe "gs://$BUCKET"; then
  g storage buckets create "gs://$BUCKET" --location="$REGION" --uniform-bucket-level-access --public-access-prevention
fi
g storage buckets update "gs://$BUCKET" --lifecycle-file=deploy/gcp/backup-lifecycle.json
# It may add and read copies, not change or delete them.
for role in objectCreator objectViewer; do
  g storage buckets add-iam-policy-binding "gs://$BUCKET" --member="serviceAccount:$SA" --role="roles/storage.$role" >/dev/null
done

say "Address and network"
quiet g compute networks describe "$NAME" || g compute networks create "$NAME" --subnet-mode=custom
quiet g compute networks subnets describe "$NAME" --region="$REGION" ||
  g compute networks subnets create "$NAME" --network="$NAME" --region="$REGION" --range=10.10.0.0/24
quiet g compute firewall-rules describe "$NAME-web" ||
  g compute firewall-rules create "$NAME-web" --network="$NAME" --allow=tcp:80,tcp:443,udp:443
# Remote sign-in to the server only through Google's own gateway, never straight from the internet.
quiet g compute firewall-rules describe "$NAME-ssh" ||
  g compute firewall-rules create "$NAME-ssh" --network="$NAME" --allow=tcp:22 --source-ranges=35.235.240.0/20
quiet g compute addresses describe "$NAME" --region="$REGION" || g compute addresses create "$NAME" --region="$REGION"
IP="$(g compute addresses describe "$NAME" --region="$REGION" --format='value(address)')"
[ -n "$IP" ] || die "Google gave no address for the server."
SITE="${BW_SITE:-}"
if [ -z "$SITE" ]; then # keep the name set on an earlier run
  SITE="$(g compute instances describe "$NAME" --zone="$ZONE" --format='value(metadata.items.extract("bw-site"))' 2>/dev/null || true)"
fi
SITE="${SITE:-${IP//./-}.sslip.io}"
[[ "$SITE" =~ ^[A-Za-z0-9.-]+$ ]] || die "BW_SITE should be a host name such as table.example.com, not: $SITE"

say "Building the app"
REGISTRY="$REGION-docker.pkg.dev"
IMAGE="$REGISTRY/$PROJECT/$NAME/app:$(git rev-parse --short HEAD)-$(date -u +%Y%m%d%H%M%S)"
docker build --platform=linux/amd64 -f deploy/Dockerfile -t "$IMAGE" .
g auth configure-docker "$REGISTRY"
docker push "$IMAGE"

META="bw-image=$IMAGE,bw-site=$SITE,bw-bucket=$BUCKET"
if quiet g compute instances describe "$NAME" --zone="$ZONE"; then
  say "Restarting the server on the new version (a minute or two offline)"
  g compute instances add-metadata "$NAME" --zone="$ZONE" --metadata="$META" --metadata-from-file=startup-script=deploy/gcp/server-start.sh
  g compute instances stop "$NAME" --zone="$ZONE"
  g compute instances start "$NAME" --zone="$ZONE"
else
  say "Making the server"
  quiet g compute disks describe "$NAME-data" --zone="$ZONE" ||
    g compute disks create "$NAME-data" --zone="$ZONE" --size=10GB --type=pd-standard
  g compute instances create "$NAME" --zone="$ZONE" --machine-type=e2-micro \
    --image-family=debian-13 --image-project=debian-cloud --boot-disk-size=10GB --boot-disk-type=pd-standard \
    --disk="name=$NAME-data,device-name=$NAME-data,auto-delete=no" \
    --subnet="$NAME" --address="$IP" --service-account="$SA" --scopes=cloud-platform --shielded-secure-boot \
    --metadata="$META" --metadata-from-file=startup-script=deploy/gcp/server-start.sh
fi

say "Waiting for https://$SITE (up to 15 minutes the first time)"
for _ in $(seq 1 90); do
  if curl -fsS -m 10 "https://$SITE/api/health" 2>/dev/null; then
    printf '\n\nBrackenwall is up: https://%s\n' "$SITE"
    echo "DM password:  gcloud secrets versions access latest --secret=$NAME-dm-password --project=$PROJECT"
    echo "Ryan's key:   gcloud secrets versions access latest --secret=$NAME-api-keys --project=$PROJECT   (the part after ryan:)"
    exit 0
  fi
  sleep 10
done
die "No answer yet. See what the server said: gcloud compute instances get-serial-port-output $NAME --zone=$ZONE --project=$PROJECT | tail -50"
