<script>
  import { onMount } from 'svelte';
  import { follow } from '#lib/live.js';
  import DistrictMap from '#lib/ui/map/DistrictMap.svelte';
  import MapKey from '#lib/ui/map/MapKey.svelte';
  import FightOrder from '#lib/ui/fight/FightOrder.svelte';

  // The players' phone view: day and time, where the party is, and the places they have seen.
  let { data } = $props();
  let view = $derived(data.view); // replaced by each live update
  let online = $state(true);
  onMount(() => follow('/api/play/stream', (v) => { view = v; }, (ok) => (online = ok)));
  const FOG = { peeked: 'glimpsed', entered: 'been inside' };
</script>

<svelte:head><title>Brackenwall</title><meta name="theme-color" content="#14110f" /></svelte:head>

<main>
  <header>
    <h1>Brackenwall</h1>
    {#if view.you}
      <p class="you">{view.you.name}{#if view.you.character} · {view.you.character}{/if}</p>
    {/if}
  </header>

  {#if !online}<p class="off" role="status">Reconnecting…</p>{/if}

  {#if view.fight}<FightOrder fight={view.fight} />{/if}

  {#if view.clock}
    <section>
      <h2>When</h2>
      <p class="big">Day {view.clock.day} · {view.clock.time}</p>
    </section>
  {/if}

  <section>
    <h2>Where</h2>
    {#if view.district}
      <p class="big small">{view.district.name ?? 'The district'}</p>
      <div class="ward">
        <DistrictMap geo={view.district} marks={Object.fromEntries(view.district.marks.map((m) => [m.at, { cls: `${m.fog} use-${m.use}`, label: m.name }]))}
          streetNames={Object.fromEntries(view.district.streets.filter((s) => s.name).map((s) => [s.id, s.name]))} party={view.district.party} />
      </div>
      {#if view.district.marks.length}<MapKey uses={[...new Set(view.district.marks.map((m) => m.use))]} />{/if}
      <p class="hint">Streets get their names once you have walked them.</p>
    {:else}
      <p class="big small">{view.party?.label || (view.party ? 'Marked on the table map' : 'Ask the DM')}</p>
    {/if}
    <a class="button" href="/display">Open the table map</a>
  </section>

  {#if view.places.length}
    <section>
      <h2>Places you know</h2>
      <ul>
        {#each view.places as p (p.id)}
          <li><b>{p.name}</b> <span class="fog">{FOG[p.fog] ?? p.fog}</span>{#if p.what}<br /><span class="what">{p.what}</span>{/if}</li>
        {/each}
      </ul>
    </section>
  {/if}

  <footer>
    {#if view.you}
      <form method="POST" action="/logout"><button>Sign out</button></form>
    {:else}
      <a href="/login">Sign in</a> (optional)
    {/if}
  </footer>
</main>

<style>
  :global(body) { margin: 0; background: #14110f; color: #e8dfcf; font: 17px/1.5 Inter, system-ui, sans-serif; }
  main { max-width: 32rem; margin: 0 auto; padding: 1.25rem 1rem 2rem; display: flex; flex-direction: column; gap: 1rem; }
  header { display: flex; align-items: baseline; justify-content: space-between; gap: 1rem; }
  h1 { margin: 0; font: 700 1.6rem 'Source Serif 4', Georgia, serif; color: #d4a650; }
  h2 { margin: 0 0 0.3rem; font-size: 0.75rem; letter-spacing: 0.08em; text-transform: uppercase; color: #a89c88; }
  section { background: #1d1915; border: 1px solid #3a3128; border-radius: 12px; padding: 0.9rem 1rem; }
  p { margin: 0; }
  .big { font: 700 1.6rem/1.2 'Source Serif 4', Georgia, serif; font-variant-numeric: tabular-nums; }
  .big.small { font-size: 1.3rem; margin-bottom: 0.7rem; }
  .you { color: #c9bfae; }
  .off { color: #f4c7bf; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.6rem; }
  .fog { font-size: 0.8rem; color: #a89c88; border: 1px solid #3a3128; border-radius: 999px; padding: 0 0.45rem; }
  .what { color: #c9bfae; }
  .button, button { display: inline-flex; align-items: center; min-height: 44px; padding: 0 1rem; border-radius: 8px; border: 1px solid #3a3128; background: #2a241d; color: #e8dfcf; text-decoration: none; font: inherit; cursor: pointer; }
  footer { color: #a89c88; font-size: 0.9rem; }
  .ward { margin: 0 -0.6rem 0.4rem; border-radius: 8px; overflow: hidden; aspect-ratio: 4 / 3; }
  .hint { color: #a89c88; font-size: 0.85rem; margin-bottom: 0.7rem; }
  footer a { color: #d4a650; }
  form { margin: 0; }
</style>
