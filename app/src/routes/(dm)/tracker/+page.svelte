<script>
  import { getContext } from 'svelte';
  import { page } from '$app/state';
  import { replaceState } from '$app/navigation';
  import { createActor } from '#lib/ui/actor.svelte.js';
  import Fight from '#lib/ui/tracker/Fight.svelte';
  import Rounds from '#lib/ui/tracker/Rounds.svelte';
  import Near from '#lib/ui/tracker/Near.svelte';

  // The tracker: three tabs on a phone, three columns on a laptop. Every change goes through the
  // event log, so the phone and the laptop show the same thing within a second.
  const live = getContext('dm');
  const dm = $derived(live.dm);
  const { status, act } = createActor(live);
  const TABS = [{ id: 'fight', label: 'Fight' }, { id: 'rounds', label: 'Rounds' }, { id: 'near', label: 'Near' }];
  let tab = $state(TABS.some((t) => t.id === page.url.searchParams.get('tab')) ? page.url.searchParams.get('tab') : 'fight');
  function go(id) {
    tab = id;
    const url = new URL(page.url);
    url.searchParams.set('tab', id);
    replaceState(url, {});
  }
  $effect(() => { if (status.message && !status.bad) { const m = status.message; setTimeout(() => { if (status.message === m) status.message = ''; }, 2500); } });
</script>

<svelte:head><title>Tracker · Brackenwall</title></svelte:head>

<div class="tracker">
  {#if status.message}<p class="banner" class:bad={status.bad} role="status">{status.message}</p>{/if}
  <div class="cols">
    <div class="col" class:shown={tab === 'fight'}><Fight {dm} {act} busy={status.busy} /></div>
    <div class="col" class:shown={tab === 'rounds'}><Rounds {dm} {act} busy={status.busy} /></div>
    <div class="col" class:shown={tab === 'near'}><Near {dm} {act} busy={status.busy} /></div>
  </div>
  <nav aria-label="Tracker" class="tabs">
    {#each TABS as t (t.id)}
      <button aria-current={tab === t.id ? 'page' : undefined} onclick={() => go(t.id)}>
        {t.label}{#if t.id === 'fight' && dm.state.fight} <span class="dot" aria-label="fight running"></span>{/if}{#if t.id === 'rounds' && dm.state.rounds.prompt} <span class="dot" aria-label="roll suggested"></span>{/if}
      </button>
    {/each}
  </nav>
</div>

<style>
  .tracker { --tabs-h: 57px; max-width: 34rem; margin: 0 auto; min-height: calc(100dvh - 3.2rem); display: flex; flex-direction: column; }
  .cols { flex: 1; display: flex; flex-direction: column; }
  .col { display: none; flex: 1; }
  .col.shown { display: flex; flex-direction: column; }
  .col > :global(section) { flex: 1; }
  .banner { margin: 0.5rem 0.6rem 0; border: 1px solid #3a3128; border-radius: 8px; padding: 0.5rem 0.8rem; background: #1d1915; font-size: 0.9rem; }
  .banner.bad { border-color: #e0655a; background: #3a1d19; color: #fde6e1; font-weight: 600; }
  .tabs { position: sticky; bottom: 0; z-index: 5; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); border-top: 1px solid #3a3128; background: #14110f; padding-bottom: env(safe-area-inset-bottom); }
  .tabs button { min-height: 56px; font: inherit; background: none; border: 0; border-top: 3px solid transparent; color: #a89c88; cursor: pointer; }
  .tabs button[aria-current='page'] { color: #d4a650; font-weight: 700; border-top-color: #d4a650; }
  .dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: #d4a650; vertical-align: 2px; }
  @media (min-width: 1100px) {
    .tracker { --tabs-h: 0px; max-width: 96rem; padding: 0 1rem; }
    .cols { flex-direction: row; gap: 1rem; align-items: stretch; }
    .col, .col.shown { display: flex; flex-direction: column; flex: 1; min-width: 0; border: 1px solid #2a241d; border-radius: 12px; margin-top: 1rem; }
    .tabs { display: none; }
  }
</style>
