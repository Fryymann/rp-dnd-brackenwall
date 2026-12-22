// Keeps a duckdns.org name pointed at the home address, which the internet provider may change.
// Runs beside the app in deploy/home. Settings: BW_SITE (<name>.duckdns.org) and DUCKDNS_TOKEN.
import { setTimeout as sleep } from 'node:timers/promises';

const url = new URL(process.env.DUCKDNS_URL || 'https://www.duckdns.org/update');
url.searchParams.set('domains', (process.env.BW_SITE ?? '').replace(/\.duckdns\.org$/, ''));
url.searchParams.set('token', process.env.DUCKDNS_TOKEN ?? '');
url.searchParams.set('ip', ''); // blank: duckdns.org uses the address the request comes from

let last = null;
for (;;) {
  let said;
  try {
    said = (await (await fetch(url, { signal: AbortSignal.timeout(30_000) })).text()).trim();
  } catch (e) {
    said = e.cause?.code ?? e.name; // never the address: it holds the token
  }
  if (said !== last) console.log(said === 'OK' ? `${process.env.BW_SITE} points here.` : `duckdns.org did not take the update: ${said}`);
  last = said;
  await sleep(300_000);
}
