<script>
  import { getContext } from 'svelte';
  import BriefMap from '#lib/ui/brief/BriefMap.svelte';

  // The prep brief: one printable page, every line read from the crawl's records. Sections with
  // nothing in them are left out rather than printed empty.
  let { data } = $props();
  const live = getContext('dm');
  const br = $derived(data.brief);
  const clock = $derived(live.dm?.state.clock);
  // Fights (with XP) and people to talk to are listed apart.
  const fights = $derived(br.who.filter((w) => w.xp));
  const talkers = $derived(br.who.filter((w) => !w.xp));
  const spotlightNames = $derived(Object.keys(br.spotlights));
  const p = $derived(br.prizes);
  const hasPrizes = $derived(p.coin || p.valuables || p.items.length || p.tables.length || p.keepsakes.length);
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const statusTag = { draft: 'draft lore', sample: 'sample, not canon', superseded: 'superseded', approved: 'approved' };
</script>

<svelte:head><title>Brief · {br.crawl.name}</title></svelte:head>

<div class="bar noprint">
  <a href="/crawl/{br.crawl.id}">← Binder</a>
  <button onclick={() => print()}>Print</button>
</div>

<article class="paper">
  <header>
    <p class="kicker">Prep brief · DM only{#if br.status !== 'approved'}{' '}· <span class="warn">{statusTag[br.status] ?? br.status}</span>{/if}</p>
    <h1>{br.crawl.name}</h1>
    <p class="meta">
      {data.party.size === 1 ? 'One' : data.party.size === 2 ? 'Two' : data.party.size} level {data.party.level}
      · {plural(br.counts.rooms, 'room')} on {plural(br.counts.floors, 'floor')} · {plural(br.counts.fights, 'planned fight')}
      {#if br.guide}{' '}· Guide: {br.guide.name} (optional){/if}
    </p>
  </header>

  {#if br.situation}
    <section class="situation">
      <h2>The situation</h2>
      <p>{br.situation}</p>
    </section>
  {/if}

  <div class="grid">
    <div class="col c1">
      <section>
        <h2>The way down</h2>
        <BriefMap brief={br} />
        <p class="small">
          {#each br.spines as s, i (i)}{#if i};{' '}{/if}{s.rooms ? `${s.rooms} rooms from ${s.from}` : `no spine from ${s.from}`}{/each}.
          {#if br.rests.length}{' '}Rest: {br.rests.join('; ')}.{/if}
          <span class="key">Numbers follow the spine from the first entrance. E entrance, R rest, ★ climax.</span>
        </p>
      </section>

      {#if fights.length}
        <section>
          <h2>Who is here</h2>
          <ul>
            {#each fights as w, i (i)}
              <li><b>{w.name}</b>{#if w.where}{' '}<span class="where">({w.where})</span>{/if}{' '}<span class="xp">{w.xp} XP, {w.band}</span>. {w.line}</li>
            {/each}
          </ul>
        </section>
      {/if}
    </div>

    <div class="col c2">
      {#if br.climax}
        <section class="climax">
          <h2>The climax</h2>
          <p><b>{br.climax.room}</b>, floor {br.climax.floor}{#if br.climax.guardRoom}, behind the {br.climax.guardRoom}{/if}.{#if br.climax.what}{' '}{br.climax.what}{/if}</p>
          {#if br.climax.people.length}
            <p>Held here: {br.climax.people.join(', ')}.</p>
          {/if}
          {#if br.climax.encounter}
            <p><b>{br.climax.encounter.name}:</b> {br.climax.encounter.who}{#if br.climax.encounter.xp}{' '}<span class="xp">{br.climax.encounter.xp} XP, {br.climax.encounter.band}</span>{/if}.</p>
          {/if}
          {#if br.climax.ways.length}<p>Other ways: {br.climax.ways.join(' · ')}</p>{/if}
        </section>
      {/if}
      {#if br.learned.length}
        <section>
          <h2>What can be learned</h2>
          <ul>
            {#each br.learned as f (f.id)}
              <li>{f.text} <span class="ids">{f.id}{#if f.supports.length}{' '}→ {f.supports.join(', ')}{/if}</span></li>
            {/each}
          </ul>
          {#if br.lore.length}<p class="small">Lore: {br.lore.join(' · ')}.</p>{/if}
        </section>
      {/if}

      {#if hasPrizes}
        <section>
          <h2>Prizes</h2>
          <ul>
            {#if p.coin || p.valuables}<li>{[p.coin && `${p.coin} gp in coin`, p.valuables && `${p.valuables} gp in gems and art`].filter(Boolean).join(', ')}.</li>{/if}
            {#if p.items.length}<li>{p.items.join('; ')}.</li>{/if}
            {#if p.keepsakes.length}<li>Keepsake: {p.keepsakes.join('; ')}.</li>{/if}
            {#if p.tables.length}<li>Roll on {p.tables.join(', ')} after fights.</li>{/if}
          </ul>
        </section>
      {/if}

      {#if talkers.length}
        <section>
          <h2>People to talk to</h2>
          <ul>
            {#each talkers as w, i (i)}
              <li><b>{w.name}</b>{#if w.where}{' '}<span class="where">({w.where})</span>{/if}. {w.line}</li>
            {/each}
          </ul>
        </section>
      {/if}
    </div>

    <div class="col c3">
      {#if br.danger.length}
        <section>
          <h2>Danger</h2>
          <ul>{#each br.danger as d, i (i)}<li>{d}</li>{/each}</ul>
        </section>
      {/if}

      {#if spotlightNames.length}
        <section>
          <h2>Spotlights</h2>
          <ul>
            {#each spotlightNames as who (who)}<li><b>{who}:</b> {br.spotlights[who].join('; ')}</li>{/each}
          </ul>
        </section>
      {/if}

      {#if br.stalls.length}
        <section>
          <h2>If play stalls</h2>
          <ul>{#each br.stalls as s, i (i)}<li>{s.text} <span class="where">({s.at})</span></li>{/each}</ul>
        </section>
      {/if}
    </div>
  </div>

  <footer>
    Generated from content/ · crawl {br.crawl.id}, {br.status}
    {#if clock}{' '}· {clock.label}{#if clock.bellLabel}{' '}· {clock.bellLabel}{/if}{/if}
  </footer>
</article>

<style>
  .bar { display: flex; gap: 1rem; align-items: center; justify-content: space-between; max-width: 816px; margin: 1rem auto 0.6rem; padding: 0 1rem; box-sizing: border-box; }
  .bar a { color: #d4a650; min-height: 44px; display: inline-flex; align-items: center; }
  .bar button { font: inherit; min-height: 44px; padding: 0 1.2rem; background: #d4a650; color: #14110f; border: 0; border-radius: 8px; font-weight: 600; cursor: pointer; }

  .paper { max-width: 816px; margin: 0 auto 2rem; background: #fbf8f2; color: #1d1915; padding: 40px 48px 28px; box-sizing: border-box; border-radius: 4px; box-shadow: 0 6px 30px #0008; font: 14px/1.42 'Source Serif 4', Georgia, serif; }
  header { border-bottom: 2px solid #1d1915; padding-bottom: 0.5rem; margin-bottom: 0.8rem; }
  .kicker { margin: 0; font: 600 0.72rem Inter, system-ui, sans-serif; text-transform: uppercase; letter-spacing: 0.08em; color: #6b5f50; }
  .warn { color: #8a2c1c; }
  h1 { margin: 0.15rem 0 0.1rem; font-size: 1.9rem; line-height: 1.15; font-weight: 600; }
  .meta { margin: 0; font: 0.85rem Inter, system-ui, sans-serif; color: #4a4036; }
  h2 { font: 700 0.74rem Inter, system-ui, sans-serif; text-transform: uppercase; letter-spacing: 0.08em; color: #9a6b12; margin: 0 0 0.3rem; }
  section { margin-bottom: 0.85rem; break-inside: avoid; }
  section p { margin: 0 0 0.3rem; }
  .situation p { font-size: 1.05rem; }
  /* Screen: the map and the people on the left, the rest stacked on the right. Print: three columns. */
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0 1.6rem; align-items: start; }
  .c1 { grid-row: span 2; }
  .c3 { grid-column: 2; }
  ul { margin: 0; padding-left: 1rem; }
  li { margin-bottom: 0.25rem; }
  .small { font-size: 0.92em; margin-top: 0.3rem; }
  .key { display: block; color: #6b5f50; font-size: 0.78rem; }
  .where, .ids { color: #6b5f50; font-size: 0.85em; }
  .xp { font: 600 0.72rem Inter, system-ui, sans-serif; color: #4a4036; background: #ece5d8; border-radius: 3px; padding: 0 0.3rem; white-space: nowrap; }
  .climax { border-left: 3px solid #8a2c1c; padding-left: 0.6rem; }
  footer { border-top: 1px solid #cfc4b2; padding-top: 0.4rem; margin-top: 0.3rem; font: 0.72rem Inter, system-ui, sans-serif; color: #6b5f50; }

  @media (max-width: 700px) {
    .paper { padding: 22px 18px; border-radius: 0; font-size: 15px; }
    .grid { grid-template-columns: 1fr; }
    .c1 { grid-row: auto; }
    .c3 { grid-column: auto; }
  }
  @media print {
    @page { size: letter; margin: 0.4in; }
    .noprint { display: none !important; }
    .paper { max-width: none; margin: 0; padding: 0; box-shadow: none; background: #fff; font-size: 8.8pt; line-height: 1.28; }
    section { margin-bottom: 0.55rem; break-inside: auto; }
    li { margin-bottom: 0.12rem; }
    .situation p { font-size: 10pt; }
    h1 { font-size: 18pt; }
    /* Three columns side by side fit an 18-room crawl on one letter page; a longer one runs on. */
    .grid { grid-template-columns: 1fr 1fr 1fr; gap: 0 0.22in; }
    .c1 { grid-row: auto; }
    .c3 { grid-column: auto; }
    h2 { break-after: avoid; }
    li, figure, .climax { break-inside: avoid; }
    .key { display: none; }
  }
</style>
