<script>
  import { USES } from '#lib/map-key.js';

  // The colour key for a district map. `uses` limits it to the kinds on the map now.
  let { uses = null, extra = [], big = false } = $props();
  const shown = $derived(uses ? USES.filter((u) => uses.includes(u.id)) : USES);
</script>

{#if shown.length || extra.length}
  <ul class="key" class:big aria-label="Map key">
    {#each shown as u (u.id)}<li><i style="background: {u.color}"></i>{u.label}</li>{/each}
    {#each extra as x (x.label)}<li><i class="x {x.cls}"></i>{x.label}</li>{/each}
  </ul>
{/if}

<style>
  .key { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0.25rem 0.9rem; font-size: 0.85rem; color: #c9bfae; }
  li { display: inline-flex; align-items: center; gap: 0.35rem; }
  i { display: inline-block; width: 0.8rem; height: 0.8rem; border-radius: 2px; }
  .x.shut { background: #d4a650; opacity: 0.4; }
  .x.crawl { border: 2px solid #e0655a; box-sizing: border-box; }
  .x.known { border: 2px solid #f4efe4; box-sizing: border-box; background: #2e2820; }
  .big { font-size: 2vmin; gap: 0.6vmin 2vmin; }
  .big i { width: 2vmin; height: 2vmin; }
</style>
