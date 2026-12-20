<script>
  // Dungeon time, docked under the binder map so the map and the rounds share one screen (Ian, Dec 20).
  // The same events as the tracker's Rounds tab: spend a round, a loud event, roll for wanderers.
  import { POOL_AT, SPENDS, hhmm } from '#lib/tracker.js';
  import Help from '#lib/ui/Help.svelte';

  let { st, act, busy = false } = $props();
  const r = $derived(st.rounds);
  const ev = (type, data, done) => act('/api/events', { type, data }, done);
  const ORDER = ['study', 'find', 'scout', 'search', 'move'];
  const toRoll = $derived(Math.max(0, POOL_AT - r.pool));
</script>

<section class="rounds" aria-label="Dungeon time">
  <div class="row">
    <div class="title"><h2>Dungeon time</h2><Help side="left" label="Dungeon time" text="One round is 10 minutes. Add a round when the party studies, searches, scouts a door or moves on. Every {POOL_AT} rounds the pool is full and it suggests a wander roll; a loud event asks at once. The same rounds as the tracker's Rounds tab." /></div>
    <div class="stat"><span class="k">Round</span><span class="big">{r.round}</span></div>
    <div class="stat"><span class="k">Time below</span><span class="v">{r.round ? hhmm(r.round) : '0:00'}</span></div>
    <div class="stat"><span class="k">Wander roll</span><span class="v" class:due={toRoll === 0}>{toRoll === 0 ? 'Due' : `in ${toRoll} round${toRoll === 1 ? '' : 's'}`}</span></div>
    <div class="dice" aria-label="Risk pool {Math.min(r.pool, POOL_AT)} of {POOL_AT}">{#each Array(POOL_AT) as _, i (i)}<span class:full={i < r.pool}></span>{/each}</div>
  </div>
  <div class="row buttons">
    {#each ORDER as a (a)}<button disabled={busy} onclick={() => ev('rounds.spend', { action: a })}>{SPENDS[a].label} +1</button>{/each}
    <button class="loud" disabled={busy} onclick={() => ev('rounds.loud', {})}>Loud event</button>
    <button disabled={busy} onclick={() => act('/api/tracker/wander', {}, '')}>Roll wander</button>
    <button class="ghost" disabled={busy} onclick={() => ev('rounds.spend', { action: 'rest' })}>Short rest +6</button>
  </div>
  {#if r.prompt}
    <div class="prompt" role="status">
      <span><b>{r.prompt.why === 'loud' ? 'A loud event.' : 'An hour has passed.'}</b> Roll for wanderers? {r.prompt.text}</span>
      <button class="primary" disabled={busy} onclick={() => act('/api/tracker/wander', {}, 'Rolled.')}>Roll 3d6</button>
      <button disabled={busy} onclick={() => ev('rounds.dismiss', {})}>Not now</button>
    </div>
  {/if}
  {#if r.lastRoll}
    <div class="prompt result">
      <span><b>{r.lastRoll.total}</b> <span class="dim">({r.lastRoll.dice.join(' · ')})</span>
        {#if r.lastRoll.surprise}<b class="red">surprise</b>{:else if r.lastRoll.near}<b class="gold">near</b>{/if}
        {r.lastRoll.text}{#if r.lastRoll.who?.length}: {r.lastRoll.who.map((g) => `${g.name} × ${g.count}`).join(', ')}{/if}{r.lastRoll.reaction ? `. ${r.lastRoll.reaction}` : ''}</span>
      {#if (r.lastRoll.who?.length || r.lastRoll.encounter) && !st.fight}
        <button class="primary" disabled={busy} onclick={() => act('/api/tracker/start', { wander: true }, 'Fight started from the roll. It is on the tracker.')}>Fight</button>
      {/if}
      <button disabled={busy} onclick={() => ev('rounds.clear', {})}>Put away</button>
    </div>
  {/if}
</section>

<style>
  .rounds { border: 1px solid #3a322a; border-radius: 10px; background: #1b1714; padding: 0.6rem 0.8rem; display: flex; flex-direction: column; gap: 0.5rem; }
  .row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem 1.2rem; }
  .title { display: flex; align-items: center; gap: 0.45rem; }
  h2 { margin: 0; font-size: 0.75rem; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: #b3a792; }
  .stat { display: flex; align-items: baseline; gap: 0.4rem; }
  .k { font-size: 0.75rem; color: #a89c88; }
  .big { font: 600 1.5rem/1 'Source Serif 4', Georgia, serif; font-variant-numeric: tabular-nums; }
  .v { font-weight: 600; font-variant-numeric: tabular-nums; }
  .v.due { color: #ffb3a5; }
  .dice { display: flex; gap: 0.25rem; }
  .dice span { width: 16px; height: 16px; border-radius: 4px; border: 2px dashed #6b5b42; box-sizing: border-box; }
  .dice span.full { background: #d4a650; border: 0; }
  .buttons { gap: 0.35rem; }
  button { font: inherit; font-size: 0.85rem; color: #e8dfcf; background: #2a241d; border: 1px solid #3a3128; border-radius: 8px; min-height: 40px; padding: 0 0.65rem; cursor: pointer; }
  button:disabled { opacity: 0.45; cursor: default; }
  .loud { background: #3a1d19; color: #f4c7bf; border-color: #6b2f27; }
  .ghost { background: none; color: #c9bfae; }
  .primary { background: #d4a650; color: #14110f; border-color: #d4a650; font-weight: 700; }
  .prompt { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; padding: 0.5rem 0.6rem; border: 2px solid #d4a650; border-radius: 8px; background: #2a2218; font-size: 0.9rem; }
  .prompt > span { flex: 1 1 16rem; }
  .prompt.result { border-width: 1px; background: #1d1915; }
  .dim { color: #a89c88; }
  .red { color: #f4c7bf; }
  .gold { color: #d4a650; }
</style>
