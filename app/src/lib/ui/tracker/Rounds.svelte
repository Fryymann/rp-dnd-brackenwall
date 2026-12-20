<script>
  import { POOL_AT, SPENDS, hhmm } from '#lib/tracker.js';

  // The Rounds tab: 10-minute dungeon rounds, the risk pool, and the "roll now?" prompt.
  let { dm, act, busy } = $props();
  const r = $derived(dm.state.rounds);
  const ev = (type, data, done) => act('/api/events', { type, data }, done);
  let loudNote = $state('');
  let askLoud = $state(false);
  let confirmReset = $state(false);
  const ORDER = ['study', 'find', 'scout', 'search', 'move'];
  async function loud(e) {
    e.preventDefault();
    if (await ev('rounds.loud', loudNote.trim() ? { note: loudNote.trim() } : {})) { loudNote = ''; askLoud = false; }
  }
</script>

<section class="rounds" aria-label="Dungeon rounds">
  <header class="head">
    <h2>Dungeon rounds</h2>
    <span class="when">{dm.state.clock.label}</span>
  </header>

  <div class="body">
    <div class="count">
      <div>
        <div class="label">Round</div>
        <div class="big">{r.round}</div>
      </div>
      <div class="right">{r.round ? `${hhmm(r.round)} below` : 'Not below yet'}<br />10 min a round</div>
    </div>

    <div class="pool">
      <div class="pool-head"><span>Risk pool · roll at {POOL_AT}</span><span><b>{Math.min(r.pool, POOL_AT)}</b> of {POOL_AT}</span></div>
      <div class="dice" aria-hidden="true">
        {#each Array(POOL_AT) as _, i (i)}<span class:full={i < r.pool}></span>{/each}
      </div>
      <div class="sub">The players can see this pool on the table display.</div>
    </div>

    {#if r.prompt}
      <div class="prompt" role="status">
        <div><b>{r.prompt.why === 'loud' ? 'A loud event just now.' : 'An hour has passed.'}</b> Roll for wanderers?</div>
        <div class="sub2">{r.prompt.text} Suggestion only.</div>
        <div class="pair">
          <button class="primary" disabled={busy} onclick={() => act('/api/tracker/wander', {}, 'Rolled.')}>Roll 3d6</button>
          <button disabled={busy} onclick={() => ev('rounds.dismiss', {})}>Not now</button>
        </div>
      </div>
    {/if}

    {#if r.lastRoll}
      <div class="result">
        <div class="res-head"><span class="total">{r.lastRoll.total}</span><span class="dice-n">{r.lastRoll.dice.join(' · ')}</span>
          {#if r.lastRoll.surprise}<span class="tag red">triples: surprise</span>{:else if r.lastRoll.near}<span class="tag gold">doubles: near</span>{/if}
        </div>
        <div>{r.lastRoll.text}</div>
        {#if r.lastRoll.who?.length}<div class="sub2">{r.lastRoll.who.map((g) => `${g.name} × ${g.count}`).join(', ')}</div>{/if}
        {#if r.lastRoll.reaction}<div class="sub2">Reaction: {r.lastRoll.reaction}</div>{/if}
        <div class="pair three">
          {#if (r.lastRoll.who?.length || r.lastRoll.encounter) && !dm.state.fight}
            <button class="primary" disabled={busy} onclick={() => act('/api/tracker/start', { wander: true }, 'Fight started from the roll.')}>Fight</button>
          {/if}
          <button disabled={busy} onclick={async () => { if (await ev('near.add', { kind: 'wander', text: r.lastRoll.text })) ev('rounds.clear', {}); }}>Put in Near</button>
          <button disabled={busy} onclick={() => ev('rounds.clear', {})}>Put away</button>
        </div>
      </div>
    {/if}

    <div class="spend">
      <div class="label">Spend a round</div>
      <div class="grid">
        {#each ORDER as a (a)}
          <button disabled={busy} onclick={() => ev('rounds.spend', { action: a })}>{SPENDS[a].label} +1</button>
        {/each}
        <button class="loud" disabled={busy} onclick={() => (askLoud = !askLoud)} aria-expanded={askLoud}>Loud event</button>
      </div>
      {#if askLoud}
        <form class="loudform" onsubmit={loud}>
          <input bind:value={loudNote} maxlength="120" placeholder="What made the noise? (optional)" aria-label="What made the noise" />
          <button class="primary" disabled={busy}>Mark it</button>
        </form>
      {/if}
      <button class="ghost" disabled={busy} onclick={() => ev('rounds.spend', { action: 'rest' })}>Short rest · 6 rounds</button>
    </div>

    {#if r.log.length}
      <ul class="log">
        {#each r.log as l, i (i)}<li><span>{l.text}</span><span class="dim">r{l.round}</span></li>{/each}
      </ul>
    {/if}

    <div class="reset">
      {#if confirmReset}
        <span>Out of the dungeon? Rounds and the pool go back to 0 (the clock keeps its time).</span>
        <div class="pair"><button class="primary" disabled={busy} onclick={async () => { if (await ev('rounds.reset', {})) confirmReset = false; }}>Yes, reset</button><button onclick={() => (confirmReset = false)}>Cancel</button></div>
      {:else}
        <button class="link" onclick={() => (confirmReset = true)}>Left the dungeon…</button>
      {/if}
    </div>
  </div>
</section>

<style>
  h2 { margin: 0; font: 600 1.25rem 'Source Serif 4', Georgia, serif; }
  button { font: inherit; color: #e8dfcf; background: #2a241d; border: 1px solid #3a3128; border-radius: 10px; min-height: 48px; padding: 0 0.8rem; cursor: pointer; }
  button:disabled { opacity: 0.5; cursor: default; }
  input { font: inherit; color: #e8dfcf; background: #14110f; border: 1px solid #3a3128; border-radius: 8px; min-height: 44px; padding: 0 0.6rem; min-width: 0; }
  .primary { background: #d4a650; color: #14110f; border-color: #d4a650; font-weight: 700; }
  .link { background: none; border: 0; color: #a89c88; text-decoration: underline; min-height: 36px; padding: 0; }
  .head { padding: 0.8rem 1rem 0.7rem; display: flex; justify-content: space-between; align-items: baseline; border-bottom: 1px solid #2a241d; gap: 1rem; }
  .when { font-size: 0.85rem; color: #c9bfae; font-variant-numeric: tabular-nums; }
  .body { padding: 0.9rem 1rem 1.2rem; display: flex; flex-direction: column; gap: 0.9rem; }
  .count { display: flex; align-items: flex-end; justify-content: space-between; }
  .label { font-size: 0.75rem; letter-spacing: 0.06em; text-transform: uppercase; color: #a89c88; }
  .big { font-size: 3.5rem; line-height: 1; font-weight: 700; font-variant-numeric: tabular-nums; }
  .right { text-align: right; color: #c9bfae; font-variant-numeric: tabular-nums; }
  .pool { display: flex; flex-direction: column; gap: 0.5rem; }
  .pool-head { display: flex; justify-content: space-between; font-size: 0.85rem; color: #a89c88; }
  .pool-head b { color: #e8dfcf; }
  .dice { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 0.4rem; }
  .dice span { height: 30px; border-radius: 8px; border: 2px dashed #6b5b42; box-sizing: border-box; }
  .dice span.full { background: #d4a650; border: 0; }
  .sub { font-size: 0.75rem; color: #a89c88; }
  .sub2 { font-size: 0.85rem; color: #c9bfae; }
  .prompt, .result { padding: 0.85rem; background: #2a2218; border: 2px solid #d4a650; border-radius: 12px; display: flex; flex-direction: column; gap: 0.6rem; }
  .result { border-width: 1px; background: #1d1915; }
  .res-head { display: flex; align-items: baseline; gap: 0.6rem; }
  .total { font-size: 1.6rem; font-weight: 700; font-variant-numeric: tabular-nums; }
  .dice-n { color: #a89c88; font-variant-numeric: tabular-nums; }
  .tag { font-size: 0.75rem; padding: 2px 7px; border-radius: 6px; font-weight: 600; }
  .tag.gold { background: #3a3024; color: #d4a650; }
  .tag.red { background: #3a1d19; color: #f4c7bf; }
  .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; }
  .pair.three { grid-template-columns: repeat(auto-fit, minmax(6rem, 1fr)); }
  .spend { display: flex; flex-direction: column; gap: 0.5rem; }
  .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.5rem; }
  .grid button { font-weight: 600; min-height: 50px; }
  .loud { background: #3a1d19; color: #f4c7bf; border-color: #6b2f27; }
  .ghost { background: none; color: #c9bfae; }
  .loudform { display: grid; grid-template-columns: 1fr auto; gap: 0.4rem; }
  .log { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.25rem; font-size: 0.85rem; color: #c9bfae; }
  .log li { display: flex; justify-content: space-between; gap: 1rem; }
  .dim { color: #a89c88; }
  .reset { display: flex; flex-direction: column; gap: 0.5rem; font-size: 0.85rem; color: #c9bfae; }
</style>
