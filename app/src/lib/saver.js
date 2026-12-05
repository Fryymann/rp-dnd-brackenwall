// Browser-side saving: typing is held briefly, everything is sent in order, and a send that
// fails is retried until it lands. "saved" is only reported when nothing is waiting.
export function createSaver({ send, delay = 500, retryDelay = 3000, onStatus = () => {} }) {
  const typing = new Map(); // key → { action, timer }
  const queue = []; // { key, action }, sent from the front
  let sending = false;
  let refused = null;
  let waiting = []; // flush() callers

  async function drain() {
    if (sending) return;
    sending = true;
    while (queue.length) {
      onStatus('saving');
      try {
        await send(queue[0].action);
        queue.shift();
      } catch (e) {
        if (e.permanent) {
          // The server refused it: sending it again cannot help.
          queue.shift();
          refused = e.message;
          onStatus('failed', e.message);
        } else {
          onStatus('failed');
          await new Promise((resolve) => setTimeout(resolve, retryDelay));
        }
      }
    }
    sending = false;
    if (typing.size) return;
    if (refused) onStatus('failed', refused);
    else onStatus('saved');
    refused = null;
    for (const resolve of waiting.splice(0)) resolve();
  }

  function release(key) {
    const held = typing.get(key);
    if (!held) return;
    clearTimeout(held.timer);
    typing.delete(key);
    // Newer text replaces an unsent older one, but never the item being sent right now.
    const queued = queue.findIndex((item, i) => item.key === key && !(sending && i === 0));
    if (queued < 0) queue.push({ key, action: held.action });
    else queue[queued].action = held.action;
    drain();
  }

  const releaseAll = () => { for (const key of [...typing.keys()]) release(key); };
  const busy = () => typing.size > 0 || queue.length > 0;

  return {
    now(action) {
      releaseAll();
      queue.push({ key: null, action });
      drain();
    },
    later(key, action) {
      clearTimeout(typing.get(key)?.timer);
      typing.set(key, { action, timer: setTimeout(() => release(key), delay) });
      onStatus('saving');
    },
    pending: (key) => typing.has(key) || queue.some((item) => item.key === key),
    busy,
    flush() {
      releaseAll();
      if (!busy()) return Promise.resolve();
      return new Promise((resolve) => { waiting.push(resolve); });
    },
  };
}
