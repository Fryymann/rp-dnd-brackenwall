<script>
  import CrawlMap from '#lib/ui/binder/CrawlMap.svelte';
  import RoomCard from '#lib/ui/binder/RoomCard.svelte';
  import { MAT } from '#lib/binder.js';

  // Print mode: each floor whole, then mat sheets (25 × 25, outer 2 clear) that cover it, then every
  // room card. Printed as prep: every room drawn lit, the guide's lines included.
  let { data } = $props();
  const b = $derived(data.bundle);
  const all = $derived(b.floors.flatMap((f) => f.rooms));
  const lit = $derived({ fog: Object.fromEntries(all.map((r) => [r.id, 'entered'])), ticks: {}, party: null, guide: true });
  const layers = { traps: true, secrets: true, loot: true, people: true };
  const span = MAT.size - 2 * MAT.margin;
  // Sheets that tile the floor's box with the drawable 21 × 21 area.
  function sheets(f) {
    const out = [];
    for (let y = f.box.y; y < f.box.y + f.box.h; y += span) for (let x = f.box.x; x < f.box.x + f.box.w; x += span) out.push({ x: x - MAT.margin, y: y - MAT.margin });
    return out;
  }
</script>

<svelte:head><title>Print · {b.crawl.name}</title></svelte:head>

<main>
  <p class="noprint"><button onclick={() => print()}>Print</button> <a href="/crawl/{b.crawl.id}">Back to the binder</a></p>
  <h1>{b.crawl.name}</h1>
  {#if b.crawl.what}<p>{b.crawl.what}</p>{/if}
  {#each b.floors as f, i (f.id)}
    <section class="sheet">
      <h2>Floor {i + 1}: {f.name}</h2>
      <div class="map"><CrawlMap floor={f} bundle={b} st={lit} {layers} /></div>
    </section>
    {#each sheets(f) as m, j (j)}
      <section class="sheet">
        <h2>Floor {i + 1}, mat sheet {j + 1} of {sheets(f).length}</h2>
        <div class="map"><CrawlMap floor={f} bundle={b} st={lit} {layers} mat={m} /></div>
      </section>
    {/each}
  {/each}
  <h2 class="cards-h">Room cards</h2>
  <div class="cards">
    {#each all as r (r.id)}<RoomCard room={r} bundle={b} st={lit} print />{/each}
  </div>
</main>

<style>
  main { max-width: 60rem; margin: 0 auto; padding: 1rem; }
  h1 { font: 600 1.6rem 'Source Serif 4', Georgia, serif; margin: 0 0 0.3rem; }
  h2 { font: 600 1.1rem 'Source Serif 4', Georgia, serif; }
  .sheet { break-after: page; }
  .map { height: 70vh; border: 1px solid #3a3128; border-radius: 8px; }
  .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(18rem, 1fr)); gap: 0.8rem; }
  .noprint button { font: inherit; min-height: 40px; padding: 0 1rem; }
  a { color: #d4a650; }
  @media print {
    .noprint { display: none; }
    main { max-width: none; padding: 0; }
    .map { height: 23cm; border: 0; }
    .cards { grid-template-columns: 1fr 1fr; }
  }
</style>
