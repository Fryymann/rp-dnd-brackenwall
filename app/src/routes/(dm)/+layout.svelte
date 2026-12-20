<script>
  import { onMount, setContext } from 'svelte';
  import { follow } from '#lib/live.js';
  import TopBar from '#lib/ui/TopBar.svelte';

  // One live connection for every DM page: pages read `live.dm` from the 'dm' context.
  let { data, children } = $props();
  // svelte-ignore state_referenced_locally
  const live = $state({ dm: data.dm, online: true });
  $effect.pre(() => { live.dm = data.dm; }); // after a navigation reloads it
  setContext('dm', live);
  onMount(() => follow('/api/stream', (dm) => { live.dm = dm; }, (ok) => { live.online = ok; }));
</script>

<TopBar clock={live.dm?.state.clock} online={live.online} />
{@render children()}

<style>
  :global(body) { margin: 0; background: #14110f; color: #e8dfcf; font: 16px/1.45 Inter, system-ui, sans-serif; }
  :global(*:focus-visible) { outline: 2px solid #d4a650; outline-offset: 2px; }
</style>
