// Follows a server-sent event stream. onData gets each payload; onStatus gets true or false as the
// connection comes and goes (the browser reconnects by itself). Returns a function that stops it.
export function follow(url, onData, onStatus = () => {}) {
  const source = new EventSource(url);
  source.onmessage = (e) => { try { onData(JSON.parse(e.data)); onStatus(true); } catch {} };
  source.onopen = () => onStatus(true);
  source.onerror = () => onStatus(false);
  return () => source.close();
}

// Posts JSON to a DM API route. Resolves with the answer, or throws an Error with the server's words.
export async function send(url, body) {
  let res;
  try {
    res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(10000) });
  } catch {
    throw new Error('The app is not answering.');
  }
  const answer = await res.json().catch(() => ({}));
  if (res.status === 401) throw new Error('Signed out. Sign in again.');
  if (!res.ok) throw new Error(answer.error ?? `The app answered ${res.status}.`);
  return answer;
}
