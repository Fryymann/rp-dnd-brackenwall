<script>
  import { getContext } from 'svelte';
  import { clockOf, minuteOf, isOpen } from '#lib/clock.js';
  import { send } from '#lib/live.js';

  // Home: the clock, where the party is, what just happened (with undo), the crawls, and the
  // housekeeping (content reload, player accounts). Everything follows the live stream.
  const live = getContext('dm');
  const dm = $derived(live.dm);
  const clock = $derived(dm.state.clock);

  let message = $state('');
  let bad = $state(false);
  let busy = $state(false);

  async function act(url, body, done = '') {
    busy = true;
    message = '';
    try {
      const answer = await send(url, body);
      if (answer.state) live.dm = answer;
      bad = false;
      message = done;
      return answer;
    } catch (e) {
      bad = true;
      message = `Not saved: ${e.message}`;
    } finally {
      busy = false;
    }
  }
  const event = (type, data, done) => act('/api/events', { type, data }, done);

  // Clock
  const STEPS = [
    { minutes: 10, label: '+10 min', why: 'a short scene' },
    { minutes: 60, label: '+1 hour', why: 'short rest' },
    { minutes: 480, label: '+8 hours', why: 'long rest' },
  ];
  let setDay = $state('');
  let setTime = $state('');
  let bellDay = $state('');
  let bellTime = $state('');
  let editClock = $state(false);
  let editBell = $state(false);
  function openClock() { setDay = String(clock.day); setTime = clock.time; editClock = true; }
  function openBell() {
    const b = clock.bell === null ? null : clockOf(clock.bell);
    bellDay = String(b?.day ?? clock.day + 4);
    bellTime = b?.time ?? '12:00 am';
    editBell = true;
  }
  async function saveClock(e) {
    e.preventDefault();
    const minute = minuteOf(setDay, setTime);
    if (minute === null) { bad = true; message = 'Not saved: write the time like 9:40 pm or 21:40.'; return; }
    if (await event('clock.set', { minute }, 'Clock set.')) editClock = false;
  }
  async function saveBell(e) {
    e.preventDefault();
    const minute = minuteOf(bellDay, bellTime);
    if (minute === null) { bad = true; message = 'Not saved: write the time like 12:00 am or 00:00.'; return; }
    if (await event('bell.set', { minute }, 'Bell set.')) editBell = false;
  }

  // Undo
  const newest = $derived(dm.recent[0]);
  const ago = (at) => {
    const s = Math.round((Date.now() - at) / 1000);
    return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  };

  // Players
  let pName = $state('');
  let pCharacter = $state('');
  let pPassword = $state('');
  async function addPlayer(e) {
    e.preventDefault();
    if (await act('/api/accounts', { name: pName, character: pCharacter, password: pPassword }, `${pName} can sign in now.`)) { pName = ''; pCharacter = ''; pPassword = ''; }
  }
  let confirmOut = $state(false);
  async function signOutEverywhere() {
    if (await act('/api/accounts', { signOutEverywhere: true })) location.href = '/login';
  }

  const report = $derived(dm.content);
</script>

<svelte:head><title>Home · Brackenwall</title></svelte:head>

<main>
  {#if message}<p class="banner" class:bad role="status">{message}</p>{/if}

  <div class="grid">
    <section class="card clock" aria-labelledby="h-clock">
      <h2 id="h-clock">Campaign clock</h2>
      <p class="big">{clock.label}</p>
      <p class="sub" class:urgent={clock.daysToBell !== null && clock.daysToBell <= 2}>{clock.bellLabel || 'No bell set.'}</p>
      <div class="row">
        {#each STEPS as s (s.minutes)}
          <button disabled={busy} onclick={() => event('clock.advance', { minutes: s.minutes, why: s.why }, `${s.label}: ${s.why}.`)}>{s.label}</button>
        {/each}
      </div>
      {#if editClock}
        <form class="row" onsubmit={saveClock}>
          <label>Day <input bind:value={setDay} inputmode="numeric" size="4" required /></label>
          <label>Time <input bind:value={setTime} placeholder="9:40 pm" size="8" required /></label>
          <button class="primary" disabled={busy}>Set clock</button>
          <button type="button" onclick={() => (editClock = false)}>Cancel</button>
        </form>
      {:else if editBell}
        <form class="row" onsubmit={saveBell}>
          <label>Bell day <input bind:value={bellDay} inputmode="numeric" size="4" required /></label>
          <label>Time <input bind:value={bellTime} placeholder="00:00" size="8" required /></label>
          <button class="primary" disabled={busy}>Set bell</button>
          {#if clock.bell !== null}<button type="button" disabled={busy} onclick={async () => { if (await event('bell.set', { minute: null }, 'Bell cleared.')) editBell = false; }}>Clear bell</button>{/if}
          <button type="button" onclick={() => (editBell = false)}>Cancel</button>
        </form>
      {:else}
        <div class="row quiet-buttons">
          <button onclick={openClock}>Set the clock…</button>
          <button onclick={openBell}>{clock.bell === null ? 'Set the bell…' : 'Move the bell…'}</button>
        </div>
      {/if}
    </section>

    <section class="card" aria-labelledby="h-party">
      <h2 id="h-party">The party</h2>
      {#if dm.party}
        <p class="big small">{dm.party.name}</p>
        <p class="sub">{dm.party.scale === 'crawl' ? 'In a crawl' : dm.party.scale === 'district' ? 'In the district' : 'In the city'}.</p>
      {/if}
      {#if dm.marker}
        <p class="big small">{dm.marker.label || 'Marked on the city map'}</p>
        <p class="sub">{dm.state.display?.view === 'district' ? 'On the city picture (the table display shows a district map now).' : 'On the table display now.'}</p>
      {:else if !dm.party}
        <p class="sub">No marker on the table display.</p>
      {/if}
      <div class="row"><a class="button" href="/map">Move the party…</a></div>
      <h3>Table display shows</h3>
      <div class="row show" role="group" aria-label="What the table display shows">
        <button type="button" class:on={dm.state.display?.view !== 'district'} aria-pressed={dm.state.display?.view !== 'district'} disabled={busy}
          onclick={() => act('/api/events', { type: 'display.set', data: { view: 'city' } }, 'The table display shows the city picture.')}>City picture</button>
        {#each dm.districts ?? [] as d (d.id)}
          {@const on = dm.state.display?.view === 'district' && dm.state.display.district === d.id}
          <button type="button" class:on aria-pressed={on} disabled={busy}
            onclick={() => act('/api/events', { type: 'display.set', data: { view: 'district', district: d.id } }, `The table display shows the ${d.name} map.`)}>{d.name} map</button>
        {/each}
        <a class="button" href="/display" target="_blank" rel="noopener">Open the display ↗</a>
      </div>
      <h3>Fight</h3>
      {#if dm.state.fight}
        <p><b>{dm.state.fight.name}</b>, round {dm.state.fight.round}</p>
        <div class="row"><a class="button" href="/tracker?tab=fight">Open the fight</a></div>
      {:else}
        <p class="sub">No fight running{dm.state.rounds.round ? `; ${dm.state.rounds.round} dungeon rounds so far` : ''}.</p>
        <div class="row"><a class="button" href="/tracker">Open the tracker</a></div>
      {/if}
    </section>

    <section class="card" aria-labelledby="h-recent">
      <h2 id="h-recent">Just happened</h2>
      {#if dm.recent.length}
        <ol class="log">
          {#each dm.recent as e (e.seq)}
            <li>
              <span>{e.text}</span>
              <span class="when">{ago(e.at)}</span>
              {#if e.seq === newest.seq}<button class="small" disabled={busy} onclick={() => act('/api/events/undo', { seq: e.seq }, `Undone: ${e.text}.`)}>Undo</button>{/if}
            </li>
          {/each}
        </ol>
      {:else}
        <p class="sub">Nothing yet. Moves of the clock and the party show up here, and the newest can be undone.</p>
      {/if}
    </section>

    {#if dm.ward?.length}
      <section class="card" aria-labelledby="h-ward">
        <h2 id="h-ward">East Ward <a class="maplink" href="/map/EW">Open the map</a></h2>
        <ul class="plain ward">
          {#each dm.ward as w (w.id)}
            {@const open = isOpen(w.hours, dm.state.clock?.minute ?? 0)}
            <li>
              <a href="/place/{w.id}"><b>{w.name}</b></a>{#if w.keeper}{' '}<span class="sub">· {w.keeper}</span>{/if}
              {#if w.kind === 'home'}<span class="tag">home</span>{:else if open !== null}<span class="tag" class:shut={!open}>{open ? 'open' : 'closed'}</span>{/if}
            </li>
          {/each}
        </ul>
        {#if dm.elsewhere?.length}
          <h3>Elsewhere in town</h3>
          <ul class="plain ward">
            {#each dm.elsewhere as w (w.id)}
              {@const open = isOpen(w.hours, dm.state.clock?.minute ?? 0)}
              <li><a href="/place/{w.id}"><b>{w.name}</b></a>{#if w.keeper}{' '}<span class="sub">· {w.keeper}</span>{/if}{#if open !== null}<span class="tag" class:shut={!open}>{open ? 'open' : 'closed'}</span>{/if}</li>
            {/each}
          </ul>
        {/if}
      </section>
    {/if}

    <section class="card" aria-labelledby="h-crawls">
      <h2 id="h-crawls">Crawls</h2>
      {#if dm.crawls.length}
        <ul class="plain">{#each dm.crawls as c (c.id)}<li><b>{c.name}</b> <span class="tag">{c.status}</span> <a href="/crawl/{c.id}">Binder</a> · <a href="/crawl/{c.id}/brief">Brief</a></li>{/each}</ul>
      {:else}
        <p class="sub">No crawls in content/crawls/.</p>
      {/if}
      <h3>Content</h3>
      {#if report.errors.length}
        <p class="warn">{report.errors.length} problem{report.errors.length === 1 ? '' : 's'} in content/{report.keptOld ? '; the last good copy is still in use' : ''}.</p>
        <ul class="errors">{#each report.errors.slice(0, 5) as err}<li>{err}</li>{/each}</ul>
      {:else}
        <p class="sub">{report.records ?? 0} records from {report.files ?? 0} files, all checks pass{report.loadedAt ? `, read ${ago(report.loadedAt)}` : ''}.</p>
      {/if}
      <div class="row"><button disabled={busy} onclick={() => act('/api/content/reload', {}, 'Content read again.')}>Read content again</button></div>
    </section>

    <section class="card wide" aria-labelledby="h-players">
      <h2 id="h-players">Player sign-ins</h2>
      <p class="sub">Optional at home, where players see the same open view either way; signing in adds their name. The table display {dm.openDisplay ? 'is open on the home network' : 'needs the DM sign-in'}.{dm.outside ? ' From outside, players need a sign-in for the player view.' : ''}</p>
      {#if dm.players.length}
        <ul class="plain players">
          {#each dm.players as p (p.id)}
            <li><b>{p.name}</b>{#if p.character} · {p.character}{/if} <button class="small" disabled={busy} onclick={() => act('/api/accounts', { remove: p.id }, `${p.name} removed.`)}>Remove</button></li>
          {/each}
        </ul>
      {/if}
      <form class="row" onsubmit={addPlayer}>
        <label>Name <input bind:value={pName} autocomplete="off" required maxlength="40" /></label>
        <label>Character <input bind:value={pCharacter} autocomplete="off" maxlength="60" /></label>
        <label>Password <input bind:value={pPassword} type="password" autocomplete="new-password" required minlength={dm.minPassword} /></label>
        <button disabled={busy}>Add player</button>
      </form>
      <div class="row end">
        <form method="POST" action="/logout"><button>Sign out</button></form>
        {#if confirmOut}
          <span class="warn-inline">Every phone and laptop will need to sign in again.</span>
          <button class="danger" disabled={busy} onclick={signOutEverywhere}>Yes, sign out everywhere</button>
          <button onclick={() => (confirmOut = false)}>Cancel</button>
        {:else}
          <button onclick={() => (confirmOut = true)}>Sign out everywhere…</button>
        {/if}
      </div>
    </section>
  </div>
</main>

<style>
  main { max-width: 76rem; margin: 0 auto; padding: 1rem; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(20rem, 1fr)); gap: 1rem; }
  .card { background: #1d1915; border: 1px solid #3a3128; border-radius: 12px; padding: 1rem 1.1rem; display: flex; flex-direction: column; gap: 0.6rem; min-width: 0; }
  .wide { grid-column: 1 / -1; }
  h2 { margin: 0; font: 600 0.8rem Inter, system-ui, sans-serif; letter-spacing: 0.08em; text-transform: uppercase; color: #a89c88; }
  h3 { margin: 0.4rem 0 0; font-size: 0.95rem; color: #c9bfae; }
  p { margin: 0; }
  .big { font: 700 1.9rem/1.15 'Source Serif 4', Georgia, serif; color: #e8dfcf; font-variant-numeric: tabular-nums; }
  .big.small { font-size: 1.35rem; }
  .sub { color: #a89c88; }
  .sub.urgent { color: #f4c7bf; font-weight: 600; }
  .row { display: flex; flex-wrap: wrap; align-items: end; gap: 0.5rem; }
  .row.end { margin-top: 0.4rem; padding-top: 0.8rem; border-top: 1px solid #3a3128; align-items: center; }
  label { display: flex; flex-direction: column; gap: 0.2rem; font-size: 0.85rem; color: #a89c88; }
  input { font: inherit; color: #e8dfcf; background: #14110f; border: 1px solid #3a3128; border-radius: 8px; padding: 0.55rem 0.6rem; min-height: 44px; box-sizing: border-box; max-width: 100%; }
  button, .button { font: inherit; color: #e8dfcf; background: #2a241d; border: 1px solid #3a3128; border-radius: 8px; padding: 0.5rem 0.9rem; min-height: 44px; cursor: pointer; text-decoration: none; display: inline-flex; align-items: center; box-sizing: border-box; }
  button:hover, .button:hover { border-color: #d4a650; }
  button:disabled { opacity: 0.5; cursor: default; }
  button.small { min-height: 34px; padding: 0.2rem 0.65rem; font-size: 0.85rem; }
  .primary { background: #d4a650; color: #14110f; border-color: #d4a650; font-weight: 700; }
  .danger { background: #6b2f27; border-color: #e0655a; }
  form { margin: 0; }
  .banner { border: 1px solid #3a3128; border-radius: 8px; padding: 0.6rem 0.9rem; background: #1d1915; margin-bottom: 1rem; }
  .banner.bad { border-color: #e0655a; background: #3a1d19; color: #fde6e1; font-weight: 600; }
  .log { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .log li { display: flex; align-items: center; gap: 0.6rem; padding: 0.45rem 0; border-bottom: 1px solid #2a241d; }
  .log li span:first-child { flex: 1; }
  .when { color: #a89c88; font-size: 0.85rem; white-space: nowrap; }
  .plain { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.35rem; }
  .players li { display: flex; align-items: center; gap: 0.5rem; }
  .tag { font-size: 0.75rem; border: 1px solid #3a3128; border-radius: 999px; padding: 0 0.5rem; color: #a89c88; }
  .tag.shut { color: #c98a7a; border-color: #5a3a30; }
  .show button.on { background: #d4a650; color: #14110f; border-color: #d4a650; font-weight: 600; }
  .maplink { font: 500 0.85rem Inter, system-ui, sans-serif; color: #d4a650; margin-left: 0.5rem; text-transform: none; letter-spacing: 0; }
  .ward li { display: flex; flex-wrap: wrap; gap: 0.35rem; align-items: baseline; padding: 0.2rem 0; }
  .ward a { color: #e8dfcf; display: inline-block; padding: 0.35rem 0; }
  .plain a { color: #d4a650; }
  .ward a { color: #e8dfcf; }
  .warn { color: #f1dcb0; }
  .warn-inline { color: #f1dcb0; font-size: 0.9rem; }
  .errors { margin: 0; padding-left: 1.1rem; color: #f4c7bf; font-size: 0.85rem; overflow-wrap: anywhere; }
</style>
