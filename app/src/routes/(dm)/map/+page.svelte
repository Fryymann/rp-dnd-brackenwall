<script>
  import { getContext, onMount } from 'svelte';

  // Ian's side of the player map: click the picture to put the party there.
  let party = $state(null);
  let places = $state([]);
  let label = $state('');
  let search = $state('');
  let message = $state('');
  let loaded = $state(false);
  const live = getContext('dm');
  const districts = $derived(live.dm?.districts ?? []);

  async function load() {
    try {
      const res = await fetch('/api/party-location', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
      const body = await res.json();
      party = body.party;
      places = body.places;
      label = body.party?.label ?? '';
      loaded = true;
    } catch {
      message = 'The app is not answering.';
    }
  }

  async function send(body) {
    message = '';
    try {
      const res = await fetch('/api/party-location', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000),
      });
      const answer = await res.json();
      if (!res.ok) throw new Error(answer.error ?? `The app answered ${res.status}`);
      party = answer.party;
      message = party ? 'Shown on the player screen.' : 'Marker removed from the player screen.';
    } catch (error) {
      message = `NOT SAVED: ${error.message}`;
    }
  }

  function place(event) {
    const box = event.currentTarget.getBoundingClientRect();
    send({ x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height, label });
  }

  const textOf = (p) => `${p.name} · ${p.id}`;
  function typed(event) {
    search = event.currentTarget.value;
    const found = places.find((p) => textOf(p) === search);
    if (found) { send({ x: found.x, y: found.y, label }); search = ''; }
  }

  onMount(load);
</script>

<svelte:head><title>Party map · Brackenwall</title></svelte:head>

<main>
  <header>
    <h1>City picture</h1>
    <div class="side">
      {#each districts as d (d.id)}<a href="/map/{d.id}">{d.name} map</a>{/each}
      <a href="/discoveries">Discoveries</a>
      <a href="/display" target="_blank" rel="noopener">Open player window</a>
    </div>
  </header>

  <p class="quiet">The illustrated city the table display shows between districts. Click the map to put the party there; the player window follows within a couple of seconds.</p>

  {#if message}<p class="banner" class:bad={message.startsWith('NOT SAVED')} role="status">{message}</p>{/if}

  <div class="controls">
    <label>Jump to a place
      <input list="places" value={search} oninput={typed} placeholder="Type a name or an address ID" disabled={!places.length} />
    </label>
    <datalist id="places">{#each places as p (p.id)}<option value={textOf(p)}></option>{/each}</datalist>
    <label>Label shown to players (optional)
      <input bind:value={label} maxlength="60" placeholder="e.g. Eastgate Carters' Hall" />
    </label>
    <button type="button" disabled={!party} onclick={() => send({ x: party.x, y: party.y, label })}>Update label</button>
    <button type="button" disabled={!party} onclick={() => send({ clear: true })}>Remove marker</button>
  </div>

  <p class="quiet">
    {#if party}On the player screen now{party.label ? `: “${party.label}”` : ''}.{:else if loaded}No marker on the player screen.{/if}
    A jump is approximate: if it lands off, click the right spot.
  </p>

  <div class="stage">
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
    <img src="/display/map.png" alt="Map of Brackenwall. Click to place the party." onclick={place} />
    {#if party}<span class="pin" style="left: {party.x * 100}%; top: {party.y * 100}%"></span>{/if}
  </div>
</main>

<style>
  :global(body) { margin: 0; background: #14110f; color: #e8dfcf; font: 16px/1.45 Inter, system-ui, sans-serif; }
  main { max-width: 72rem; margin: 0 auto; padding: 1rem; }
  header, .side { display: flex; align-items: center; gap: 0.75rem; }
  header { justify-content: space-between; }
  h1 { font-size: 1.25rem; margin: 0; }
  p { margin: 0.4rem 0; }
  .quiet { color: #a89c88; }
  a, button { font: inherit; color: inherit; background: #2a241d; border: 1px solid #3a3128; border-radius: 6px; padding: 0.3rem 0.7rem; cursor: pointer; text-decoration: none; }
  button:disabled { opacity: 0.45; cursor: default; }
  .banner { border: 1px solid #3a3128; border-radius: 6px; padding: 0.5rem 0.8rem; background: #1d1915; }
  .banner.bad { border-color: #e0655a; background: #4a1f1c; font-weight: 700; }
  .controls { display: flex; flex-wrap: wrap; align-items: end; gap: 0.75rem; margin: 0.6rem 0; }
  label { display: flex; flex-direction: column; gap: 0.2rem; font-size: 0.9rem; color: #a89c88; }
  input { font: inherit; color: #e8dfcf; background: #1d1915; border: 1px solid #3a3128; border-radius: 6px; padding: 0.35rem 0.5rem; min-width: 18rem; }
  .stage { position: relative; line-height: 0; }
  img { width: 100%; height: auto; border-radius: 6px; cursor: crosshair; user-select: none; -webkit-user-drag: none; }
  .pin { position: absolute; width: 1.1rem; height: 1.1rem; margin: -0.55rem 0 0 -0.55rem; border-radius: 50%; background: #ffd34d; border: 3px solid #7a1f12; box-shadow: 0 0 6px #000; pointer-events: none; }
</style>
