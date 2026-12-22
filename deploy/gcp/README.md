# The table app on Google Cloud

One small server in a Google Cloud project of its own, with HTTPS. `deploy.sh` makes everything the
first time and updates it after that.

## Set it up

You need a Google account with a [billing account](https://console.cloud.google.com/billing). Open
[Cloud Shell](https://shell.cloud.google.com), which has everything the script uses, and run:

```bash
git clone https://github.com/Fryymann/rp-dnd-brackenwall.git
cd rp-dnd-brackenwall
bash deploy/gcp/deploy.sh
```

The first run can take 15 minutes or so. It ends with the address and two commands: one shows
the DM password, the other Ryan's API key. The address is `https://<numbers>.sslip.io`, a free name
that points at the server, so no domain is needed.

Then sign in as **DM** and add Josh and Ryan under **Player sign-ins** on Home. On the public address
the players' view needs a sign-in, and the table display needs the DM's.

## Update it

```bash
cd rp-dnd-brackenwall && git pull && bash deploy/gcp/deploy.sh
```

Content and new D&D Beyond exports are part of the app, so they arrive this way too. The app is
offline for a minute or two; do not run it during a game.

## Cost

The server, its two disks (20 GB) and the backups fit Google's
[free tier](https://docs.cloud.google.com/free/docs/free-cloud-features), if nothing else on the
billing account uses it. Google lists
[$0.005 an hour](https://cloud.google.com/vpc/pricing) for the public address, about $3.65 a month,
and does not say there whether the free tier covers it. Data sent beyond 1 GB a month is charged.

## Your own domain

Run the first command with the name to use; it stays set for later updates. The script waits at the
end for the new name to answer, so give the name an A record first. This shows the address:

```bash
gcloud compute addresses describe brackenwall --region us-west1 --project <project> --format 'value(address)'
BW_SITE=table.example.com bash deploy/gcp/deploy.sh
```

## Change the DM password or the API keys

```bash
printf %s 'a new password, 12 or more characters' | gcloud secrets versions add brackenwall-dm-password --data-file=- --project <project>
printf %s 'ryan:<key>,josh:<key>' | gcloud secrets versions add brackenwall-api-keys --data-file=- --project <project>
```

Then restart: `gcloud compute instances reset brackenwall --zone us-west1-b --project <project>`.

## Bring the data over from home

The clock, sign-ins, discoveries and map marker on the Pi or Callisto are separate. To move them:

1. At home, run `npm run backup` in `app/`. Upload the newest `brackenwall-…db`, `tracker-…db` and
   `party-location-…json` from `app/data/backups/` to Cloud Shell, renamed without the dates.
2. In Cloud Shell:

   ```bash
   gcloud config set project <project>
   gcloud compute scp --tunnel-through-iap --zone us-west1-b brackenwall.db tracker.db party-location.json brackenwall:/tmp/
   gcloud compute ssh brackenwall --tunnel-through-iap --zone us-west1-b
   ```

3. On the server (this replaces what is there):

   ```bash
   sudo systemctl stop brackenwall-app
   cd /mnt/brackenwall/app
   sudo rm -f *.db-wal *.db-shm
   sudo install -o 1000 -g 1000 -m 644 /tmp/{brackenwall.db,tracker.db,party-location.json} .
   sudo systemctl start brackenwall-app
   ```

## Backups

Every night the server copies its data to the bucket `<project>-backups`, kept for 60 days. To put one
back, download it and follow the steps above.

## When something is wrong

```bash
gcloud compute instances get-serial-port-output brackenwall --zone us-west1-b --project <project> | tail -50
```

On the server: `sudo journalctl -u brackenwall-app -n 50` and `sudo journalctl -u brackenwall-caddy -n 50`.

## Take it all down

Deleting the project deletes the server, the data and the backups:
`gcloud projects delete <project>`.
