<script>
  import { getContext } from 'svelte';
  import { isOpen, hoursLabel } from '#lib/clock.js';
  import { createActor } from '#lib/ui/actor.svelte.js';
  import ShopCard from '#lib/ui/shop/ShopCard.svelte';

  // One building's card, the same shape as a room card: what it is, open or shut by the campaign
  // clock, who keeps it (look, voice, want, what they offer), hooks and DM notes.
  let { data } = $props();
  const live = getContext('dm');
  const p = $derived(data.place);
  const minute = $derived(live.dm?.state.clock?.minute ?? 0);
  const open = $derived(isOpen(p.hours, minute));
  const { status, act } = createActor(live);
  const keeper = $derived(data.people[0] ?? null);
</script>

<svelte:head><title>{p.name}</title></svelte:head>

<main>
  <p class="crumb"><a href="/">Home</a>{#if data.parent}{' '}· {data.parent.name}{/if}</p>
  <article class="card">
    <header>
      <h1>{p.name}</h1>
      <p class="meta">
        <span class="tag">{p.kind}</span>
        {#if p.hours}{' '}<span class="tag" class:shut={!open}>{open ? 'Open now' : 'Closed now'}</span> <span class="dim">{hoursLabel(p.hours)}</span>{/if}
        {#if p.status !== 'approved'}{' '}<span class="tag draft">{p.status}</span>{/if}
      </p>
    </header>
    {#if p.what}<p>{p.what}</p>{/if}

    {#if p.prompts?.length}
      <h2>Prompts</h2>
      <ul>{#each p.prompts as x, i (i)}<li>{x}</li>{/each}</ul>
    {/if}
    {#if p.offers?.length}
      <h2>What it offers</h2>
      <ul>{#each p.offers as x, i (i)}<li>{x}</li>{/each}</ul>
    {/if}
    {#if p.shop && live.dm?.state}
      {#if status.message}<p class="banner" class:bad={status.bad} role="status">{status.message}</p>{/if}
      <ShopCard place={p} stockItems={data.stockItems} st={live.dm.state} {act} busy={status.busy} keeper={keeper?.name ?? 'The keeper'} step={keeper?.step ?? 'stranger'} />
    {/if}
    {#if data.sale.length}
      <h2>For sale</h2>
      <ul>{#each data.sale as it (it.id)}<li><b>{it.name}</b>{#if it.value != null}{' '}· {it.value} gp{/if}{#if it.rarity}{' '}· {it.rarity}{/if}{#if it.does}: {it.does}{/if}{#if it.notes}<br /><span class="dim">{it.notes}</span>{/if}</li>{/each}</ul>
    {/if}
    {#if p.checks?.length}
      <h2>Checks</h2>
      {#each p.checks as c, i (i)}<p><b>{c.skill} {c.dc}</b>: {c.success}<br /><span class="dim">Fail: {c.fail}</span></p>{/each}
    {/if}

    {#each data.people as who (who.id)}
      <section class="person">
        <h2>{who.name}{#if who.step}{' '}<span class="tag">{who.step}</span>{/if}</h2>
        {#if who.look}<p>{who.look}</p>{/if}
        {#if who.manner}<p><b>Manner:</b> {who.manner}</p>{/if}
        {#if who.voice}<p><b>Voice:</b> {who.voice}</p>{/if}
        {#if who.want}<p><b>Wants:</b> {who.want}</p>{/if}
        {#if who.offers?.length}<p><b>Offers:</b></p><ul>{#each who.offers as x, i (i)}<li>{x}</li>{/each}</ul>{/if}
        {#if who.winsOver}<p><b>Won over by:</b> {who.winsOver}</p>{/if}
        {#if who.personalQuestion}<p><b>Asks:</b> {who.personalQuestion}</p>{/if}
        {#if who.notes}<p class="notes">{who.notes}</p>{/if}
        {#if who.notion}<p><a href={who.notion} target="_blank" rel="noopener">NPC card in Notion ↗</a></p>{/if}
      </section>
    {/each}

    {#if data.links.length}
      <h2>Leads to</h2>
      <ul>
        {#each data.links as l (l.id)}
          <li>{#if l.kind === 'crawl'}<b>{l.name}</b>: <a href="/crawl/{l.id}">Binder</a> · <a href="/crawl/{l.id}/brief">Brief</a>{:else if l.kind === 'building' || l.kind === 'home'}<a href="/place/{l.id}">{l.name}</a>{:else}{l.name}{/if}</li>
        {/each}
      </ul>
    {/if}
    {#if p.notes}<h2>DM notes</h2><p class="notes">{p.notes}</p>{/if}
    {#if p.player?.what}<p class="dim small">Players see: {p.player.name ?? p.name}. {p.player.what}</p>{/if}
  </article>
</main>

<style>
  main { max-width: 52rem; margin: 0 auto; padding: 1rem; }
  .crumb a, a { color: #d4a650; }
  .crumb { margin: 0 0 0.6rem; }
  .card { background: #1c1814; border: 1px solid #3a3128; border-radius: 12px; padding: 1.2rem 1.3rem; }
  h1 { font: 600 1.6rem 'Source Serif 4', Georgia, serif; margin: 0; }
  h2 { font: 600 0.78rem Inter, system-ui, sans-serif; text-transform: uppercase; letter-spacing: 0.08em; color: #d4a650; margin: 1.1rem 0 0.35rem; }
  .person h2 { font: 600 1.15rem 'Source Serif 4', Georgia, serif; text-transform: none; letter-spacing: 0; color: #e8dfcf; }
  .person { border-top: 1px solid #3a3128; margin-top: 1rem; }
  .person p { margin: 0.25rem 0; }
  .meta { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; margin: 0.4rem 0 0; }
  .tag { font: 0.75rem Inter, system-ui, sans-serif; border: 1px solid #3a3128; border-radius: 999px; padding: 0.05rem 0.55rem; color: #a89c88; }
  .tag.shut { color: #c98a7a; border-color: #5a3a30; }
  .tag.draft { color: #d4a650; }
  .dim { color: #a89c88; }
  .small { font-size: 0.85rem; margin-top: 1rem; }
  .notes { color: #cfc4b2; font-style: italic; }
  ul { margin: 0.2rem 0; padding-left: 1.1rem; }
  li { margin-bottom: 0.2rem; }
  .banner { margin: 0.8rem 0 0; border: 1px solid #3a3128; border-radius: 8px; padding: 0.45rem 0.8rem; background: #1d1915; font-size: 0.9rem; }
  .banner.bad { border-color: #e0655a; background: #3a1d19; color: #fde6e1; font-weight: 600; }
</style>
