import { send } from '#lib/live.js';

// Posts an action for a DM page and keeps the banner: { busy, message, bad }. A reply that carries
// the DM state replaces live.dm at once, so the page does not wait for the live stream.
export function createActor(live) {
  const s = $state({ busy: false, message: '', bad: false });
  async function act(url, body, done = '') {
    s.busy = true;
    s.message = '';
    try {
      const answer = await send(url, body);
      if (answer.state) live.dm = answer;
      s.bad = false;
      s.message = done;
      return answer;
    } catch (e) {
      s.bad = true;
      s.message = `Not saved: ${e.message}`;
      return null;
    } finally {
      s.busy = false;
    }
  }
  return { status: s, act };
}
