<script>
  import { NEAR_KINDS } from '#lib/tracker.js';

  // The Near tab: track the world, not the party. What is one step away, what is coming, what was left.
  let { dm, act, busy } = $props();
  const near = $derived(dm.near);
  const ev = (type, data, done) => act('/api/events', { type, data }, done);
  let kind = $state('alarm');
  let text = $state('');
  async function add(e) {
    e.preventDefault();
    if (!text.trim()) return;
    if (await ev('near.add', { kind, text: text.trim() })) text = '';
  }
  const FOG = { unseen: '', peeked: 'peeked', entered: 'been in' };
</script>

<section class="near" aria-label="What is near">
  <header class="head">
    <h2>What’s near</h2>
    {#if near.here}
      <div class="where">Party in the <b>{near.here.name}</b>{near.here.floor ? ` · ${near.here.floor}` : ''}</div>
    {:else}
      <div class="where">The party is not in a crawl place. Use Party here on a room card in the binder, or drag the party marker.</div>
    {/if}
  </header>

  <div class="body">
    {#if near.guide}
      <div class="guide">
        <span><b>{near.guide.name}</b> {dm.state.guide ? 'is with the party' : 'is not with the party'}<br /><span class="sub">Guide lines show on room cards when he is</span></span>
        <button role="switch" aria-checked={dm.state.guide} aria-label="{near.guide.name} with the party" class="switch" class:on={dm.state.guide} disabled={busy} onclick={() => ev('guide.set', { on: !dm.state.guide })}><span></span></button>
      </div>
    {/if}

    {#if near.steps.length}
      <section>
        <h3>One step away</h3>
        {#each near.steps as s (s.id)}
          <div class="step"><b>{s.name}</b> · {s.kind}{#if FOG[s.seen]} <span class="tag">{FOG[s.seen]}</span>{/if}{#if s.line}<br /><span class="dim">{s.line}</span>{/if}</div>
        {/each}
      </section>
    {/if}

    <section>
      <h3>Coming</h3>
      {#if dm.state.near.length}
        <div class="coming">
          {#each dm.state.near as n (n.id)}
            <span class="kind {n.kind}">{NEAR_KINDS[n.kind]?.label ?? n.kind}</span>
            <span class="text">{n.text}</span>
            <button class="x" aria-label="Clear: {n.text}" disabled={busy} onclick={() => ev('near.remove', { id: n.id, text: n.text })}>×</button>
          {/each}
        </div>
      {:else}
        <p class="dim">Nothing yet: alarms raised, timers running and wanderers in play go here.</p>
      {/if}
      <form class="add" onsubmit={add}>
        <select bind:value={kind} aria-label="Kind">
          {#each Object.entries(NEAR_KINDS) as [id, k] (id)}<option value={id}>{k.label}</option>{/each}
        </select>
        <input bind:value={text} maxlength="200" placeholder="Horn in 2 rounds unless stopped" aria-label="What is coming" />
        <button class="primary" disabled={busy || !text.trim()}>Add</button>
      </form>
    </section>

    {#if near.left.length}
      <section>
        <h3>Left behind</h3>
        {#each near.left as l (l.id)}
          <div class="left">
            <span class="dim"><b>{l.name}</b>: {l.loot}, not taken.</span>
            <button disabled={busy} onclick={() => ev('tick.set', { record: l.id, tick: 'looted', on: true })}>Taken</button>
          </div>
        {/each}
      </section>
    {/if}
  </div>
</section>

<style>
  h2 { margin: 0; font: 600 1.25rem 'Source Serif 4', Georgia, serif; }
  h3 { margin: 0 0 0.4rem; font-size: 0.75rem; letter-spacing: 0.06em; text-transform: uppercase; color: #a89c88; font-weight: 600; }
  p { margin: 0; }
  button { font: inherit; color: #e8dfcf; background: #2a241d; border: 1px solid #3a3128; border-radius: 8px; min-height: 44px; padding: 0 0.8rem; cursor: pointer; }
  button:disabled { opacity: 0.5; cursor: default; }
  input, select { font: inherit; color: #e8dfcf; background: #14110f; border: 1px solid #3a3128; border-radius: 8px; min-height: 44px; padding: 0 0.5rem; min-width: 0; box-sizing: border-box; }
  .primary { background: #d4a650; color: #14110f; border-color: #d4a650; font-weight: 700; }
  .head { padding: 0.8rem 1rem 0.7rem; display: flex; flex-direction: column; gap: 0.25rem; border-bottom: 1px solid #2a241d; }
  .where { font-size: 0.85rem; color: #c9bfae; }
  .where b { color: #e8dfcf; }
  .body { padding: 1rem; display: flex; flex-direction: column; gap: 1.1rem; }
  .sub { font-size: 0.75rem; color: #a89c88; }
  .dim { color: #c9bfae; }
  .guide { display: flex; justify-content: space-between; align-items: center; gap: 0.8rem; padding: 0.6rem 0.75rem; background: #1d1915; border: 1px solid #3a3128; border-radius: 10px; }
  .switch { width: 56px; height: 32px; min-height: 32px; border-radius: 999px; background: #3a3128; border: 0; position: relative; padding: 0; flex: none; }
  .switch span { position: absolute; left: 4px; top: 4px; width: 24px; height: 24px; border-radius: 50%; background: #a89c88; transition: left 0.15s; }
  .switch.on { background: #d4a650; }
  .switch.on span { left: 28px; background: #14110f; }
  .step { padding: 0.6rem 0.75rem; border-bottom: 1px solid #2a241d; }
  .tag { font-size: 0.7rem; padding: 1px 6px; border-radius: 999px; background: #3a3024; color: #c9bfae; }
  .coming { display: grid; grid-template-columns: auto 1fr auto; gap: 0.45rem 0.7rem; align-items: center; margin-bottom: 0.6rem; }
  .kind { padding: 3px 8px; border-radius: 6px; font-size: 0.75rem; font-weight: 600; text-align: center; }
  .kind.alarm { background: #3a1d19; color: #f4c7bf; }
  .kind.timer { background: #2a2218; color: #d4a650; }
  .kind.wander { background: #1f2a33; color: #b5d0ea; }
  .kind.note { background: #2a241d; color: #c9bfae; }
  .x { min-height: 36px; min-width: 36px; padding: 0; }
  .add { display: grid; grid-template-columns: auto 1fr auto; gap: 0.4rem; }
  .left { display: flex; justify-content: space-between; align-items: center; gap: 0.6rem; }
</style>
