<script>
  let { data } = $props();
</script>

<svelte:head><title>Binder · Brackenwall</title></svelte:head>

<main>
  <h1>Binder</h1>
  {#if data.crawls.length}
    <ul>
      {#each data.crawls as c (c.id)}
        <li><a href="/crawl/{c.id}"><b>{c.name}</b></a> <span class="tag">{c.status}</span>{#if c.what}<br /><span class="dim">{c.what}</span>{/if}</li>
      {/each}
    </ul>
  {:else}
    <p class="dim">No crawls in content/ yet. Carters' Hall arrives with the pilot (milestone 7).{data.samples ? '' : ' To try the binder now, run the app with BW_SAMPLES=1 for the sample crawl.'}</p>
  {/if}
</main>

<style>
  main { max-width: 48rem; margin: 0 auto; padding: 1.2rem 1rem; }
  h1 { font: 600 1.5rem 'Source Serif 4', Georgia, serif; margin: 0 0 1rem; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.8rem; }
  li { padding: 0.8rem 1rem; background: #1d1915; border: 1px solid #3a3128; border-radius: 10px; }
  a { color: #e8dfcf; }
  .dim { color: #a89c88; }
  .tag { font-size: 0.75rem; border: 1px solid #3a3128; border-radius: 999px; padding: 0 0.5rem; color: #a89c88; }
</style>
