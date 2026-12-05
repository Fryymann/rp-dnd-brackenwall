<script>
  import { onMount, tick as rendered } from 'svelte';
  import { createSaver } from '#lib/saver.js';
  import { afterSave } from '#lib/draft.js';

  let { data } = $props();
  let latest = $state.raw(null);
  const view = $derived(latest ?? data.view);

  let status = $state('saved');
  let refusal = $state('');
  let drafts = $state({}); // field key → { text, session } while it is being edited
  let opened = $state({}); // layer id → open or closed, once Ian has clicked
  let adding = $state({}); // discovery id → note field shown
  let focused = null;
  let version = 0;

  const saver = createSaver({
    send,
    onStatus(next, message) {
      // Keep the warning up while a retry is under way or Ian is still typing.
      if (next === 'saving' && status === 'failed') return;
      status = next;
      refusal = message ?? '';
    },
  });

  const noteKey = (id) => `note:${id}`;
  const noteIn = (state, action) =>
    action.type === 'sessionNote'
      ? state.sessionNote
      : state.layers.flatMap((l) => l.discoveries).find((d) => d.id === action.id)?.note ?? '';

  function show(next) {
    version++;
    latest = next;
    // Fields not being edited go back to showing what the server holds.
    for (const key of Object.keys(drafts)) if (key !== focused && !saver.pending(key)) delete drafts[key];
  }

  async function send(action) {
    const body = JSON.stringify(action);
    const res = await fetch('/api/action', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body,
      keepalive: body.length < 60000, signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      const error = new Error((await res.json().catch(() => ({}))).error ?? `The app answered ${res.status}`);
      error.permanent = res.status >= 400 && res.status < 500;
      if (error.permanent) refetch(true);
      throw error;
    }
    const next = await res.json();
    if (action.type === 'note' || action.type === 'sessionNote') {
      const key = action.type === 'note' ? noteKey(action.id) : 'session';
      if (drafts[key]) drafts[key] = afterSave(drafts[key], action.text, noteIn(next, action), next.writable);
    }
    show(next);
  }

  async function refetch(force = false) {
    if (!force && saver.busy()) return;
    const asked = version;
    try {
      const res = await fetch('/api/state', { signal: AbortSignal.timeout(10000) });
      if (res.ok && asked === version) show(await res.json());
    } catch {
      // The next save will report that the app is unreachable.
    }
  }

  // The box shows what is saved: undo the browser's own toggle and wait for the server.
  function tick(event, discovery) {
    const found = event.currentTarget.checked;
    event.currentTarget.checked = discovery.found;
    saver.now({ type: 'found', id: discovery.id, found });
  }

  const draftText = (key, saved) => drafts[key]?.text ?? saved;
  function focus(key, saved) {
    focused = key;
    drafts[key] ??= { text: saved, session: view.writable };
  }
  function type(key, text, action) {
    drafts[key] = { ...(drafts[key] ?? { session: view.writable }), text };
    saver.later(key, { ...action, text, session: drafts[key].session });
  }
  function blur(key) {
    if (focused === key) focused = null;
    if (saver.pending(key)) saver.flush();
    else delete drafts[key];
  }

  // Opening a note field puts the cursor in it: Ian is mid-game.
  async function addNote(event, id) {
    const under = event.currentTarget.parentElement;
    adding[id] = true;
    await rendered();
    under.querySelector('textarea')?.focus();
  }

  // The server and the browser are the same laptop; a fixed locale keeps their text identical.
  function clockTime(at) {
    const when = new Date(at);
    const time = when.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    return when.toDateString() === new Date().toDateString() ? time : `${when.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${time}`;
  }
  const usb = $derived.by(() => {
    const { present, at, error } = view.backup;
    if (error) return `USB copy failed: ${error}`;
    if (present && at) return `USB copy ${clockTime(at)}`;
    return at ? `No USB stick (last copy ${clockTime(at)})` : 'No USB stick';
  });

  const anyCurrent = $derived(view.layers.some((l) => l.current));
  const isOpen = (layer, index) => opened[layer.id] ?? (layer.current || (!anyCurrent && index === 0));
  function makeCurrent(id) {
    opened = { [id]: true };
    saver.now({ type: 'currentLayer', id });
  }

  onMount(() => {
    const timer = setInterval(refetch, 60000);
    const visible = () => { if (document.visibilityState === 'visible') refetch(); };
    const hide = () => { saver.flush(); };
    const leaving = (event) => { if (saver.busy()) { saver.flush(); event.preventDefault(); } };
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('pagehide', hide);
    window.addEventListener('beforeunload', leaving);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', visible);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('beforeunload', leaving);
    };
  });
</script>

<svelte:head><title>Discoveries · {view.title}</title></svelte:head>

<main>
  <header>
    <div>
      <h1>Discoveries · {view.title}</h1>
      <p class="quiet">
        {#if view.sessionLabel}{view.sessionLabel} · {view.changes} {view.changes === 1 ? 'change' : 'changes'}{:else}No changes this session{/if}
      </p>
      <p class={view.backup.error ? 'usb failed' : 'usb quiet'}>{usb}</p>
    </div>
    <div class="side">
      <span class="quiet" role="status">{status === 'saving' ? 'Saving…' : status === 'saved' ? 'Saved' : ''}</span>
      <button type="button" onclick={() => saver.now({ type: 'refresh' })}>Refresh</button>
    </div>
  </header>

  {#if status === 'failed'}
    <p class="banner bad" role="alert">{refusal ? `NOT SAVED: ${refusal}` : 'NOT SAVED — is the app still running? Retrying.'}</p>
  {/if}

  {#if view.problems.length}
    <div class="banner warn">
      <strong>The outline file has a problem.</strong>{#if view.layers.length} Showing the last good copy.{/if}
      <ul>{#each view.problems as problem}<li>{problem}</li>{/each}</ul>
    </div>
  {/if}

  {#if !view.setupDone}
    <div class="banner">
      Tick what the party already knows.
      <button type="button" onclick={() => saver.now({ type: 'finishSetup' })}>Done setting up</button>
    </div>
  {/if}

  {#each view.layers as layer, index (layer.id)}
    <section class:current={layer.current}>
      <div class="layer">
        <button type="button" class="title" aria-expanded={isOpen(layer, index)} onclick={() => (opened[layer.id] = !isOpen(layer, index))}>
          <span>{isOpen(layer, index) ? '▾' : '▸'} {index + 1} &nbsp;{layer.title}</span>
          <span class="count">{layer.found}/{layer.total}</span>
        </button>
        {#if layer.current}
          <span class="mark">● current</span>
        {:else}
          <button type="button" onclick={() => makeCurrent(layer.id)}>make current</button>
        {/if}
      </div>

      {#if isOpen(layer, index)}
        <ul class="discoveries">
          {#each layer.discoveries as d (d.id)}
            <li class:found={d.found}>
              <label>
                <input type="checkbox" checked={d.found} onchange={(e) => tick(e, d)} />
                <span><strong>{d.label}</strong> {d.detail}</span>
              </label>
              <div class="under">
                {#if d.foundIn}<span class="mark">found: {d.foundIn}</span>{/if}
                {#each d.earlierNotes as note}<p class="earlier">{note.label}: {note.text}</p>{/each}
                {#if d.note || adding[d.id] || drafts[noteKey(d.id)]}
                  <textarea
                    rows="2"
                    aria-label="Note on {d.label}"
                    value={draftText(noteKey(d.id), d.note)}
                    onfocus={() => focus(noteKey(d.id), d.note)}
                    oninput={(e) => type(noteKey(d.id), e.currentTarget.value, { type: 'note', id: d.id })}
                    onblur={() => blur(noteKey(d.id))}
                  ></textarea>
                {:else}
                  <button type="button" class="add" onclick={(e) => addNote(e, d.id)}>+ note</button>
                {/if}
              </div>
            </li>
          {/each}
        </ul>
      {/if}
    </section>
  {/each}

  {#if view.setupDone}
    <section class="session">
      <label for="session-note">Session note</label>
      <textarea
        id="session-note"
        rows="3"
        value={draftText('session', view.sessionNote)}
        onfocus={() => focus('session', view.sessionNote)}
        oninput={(e) => type('session', e.currentTarget.value, { type: 'sessionNote' })}
        onblur={() => blur('session')}
      ></textarea>
      {#each [...view.earlierSessionNotes].reverse() as note}<p class="earlier">{note.label}: {note.text}</p>{/each}
    </section>
  {/if}

  {#if view.orphans.length}
    <section>
      <h2>No longer in the outline</h2>
      <ul class="discoveries">
        {#each view.orphans as orphan (orphan.id)}
          <li>
            <strong>{orphan.label}</strong> <span class="quiet">{orphan.id}</span>
            {#if orphan.foundIn}<span class="mark">found: {orphan.foundIn}</span>{/if}
            {#each orphan.earlierNotes as note}<p class="earlier">{note.label}: {note.text}</p>{/each}
          </li>
        {/each}
      </ul>
    </section>
  {/if}
</main>

<style>
  :global(body) { margin: 0; background: #17161a; color: #e9e5dc; font: 16px/1.45 system-ui, sans-serif; }
  main { max-width: 56rem; margin: 0 auto; padding: 1rem; }
  header, .layer, .side { display: flex; align-items: center; gap: 0.75rem; }
  header { justify-content: space-between; }
  h1 { font-size: 1.25rem; margin: 0; }
  h2 { font-size: 1rem; }
  p { margin: 0.25rem 0; }
  .quiet, .earlier { color: #a29d92; }
  .earlier { white-space: pre-wrap; }
  button { font: inherit; color: inherit; background: #2a2830; border: 1px solid #45424d; border-radius: 6px; padding: 0.3rem 0.7rem; cursor: pointer; }
  .banner { border: 1px solid #45424d; border-radius: 6px; padding: 0.6rem 0.8rem; background: #222027; }
  .banner.warn { border-color: #b98a2f; }
  .banner.bad { border-color: #e0655a; background: #4a1f1c; font-weight: 700; }
  section { border: 1px solid #34313b; border-radius: 8px; margin: 0.75rem 0; padding: 0.5rem 0.75rem; }
  section.current { border-color: #6fae7f; }
  .title { flex: 1; display: flex; justify-content: space-between; gap: 1rem; text-align: left; background: none; border: 0; padding: 0.3rem 0; font-weight: 600; }
  .count { color: #a29d92; }
  .usb { font-size: 0.85rem; }
  .usb.failed { color: #f0a097; }
  .mark { color: #8fd0a0; white-space: nowrap; }
  .discoveries { list-style: none; padding: 0; margin: 0.25rem 0; }
  .discoveries li { padding: 0.5rem 0; border-top: 1px solid #2c2a32; }
  .discoveries label { display: flex; gap: 0.7rem; cursor: pointer; }
  input[type='checkbox'] { width: 1.35rem; height: 1.35rem; flex: none; margin: 0.1rem 0 0; accent-color: #6fae7f; }
  .under { margin-left: 2.05rem; }
  textarea { width: 100%; box-sizing: border-box; font: inherit; color: inherit; background: #222027; border: 1px solid #45424d; border-radius: 6px; padding: 0.4rem 0.5rem; resize: vertical; }
  .add { font-size: 0.85rem; padding: 0.1rem 0.5rem; margin-top: 0.25rem; }
</style>
