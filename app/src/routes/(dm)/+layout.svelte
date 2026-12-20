<script>
  import { onMount, setContext } from 'svelte';
  import { invalidate } from '$app/navigation';
  import { follow } from '#lib/live.js';
  import TopBar from '#lib/ui/TopBar.svelte';

  // One live connection for every DM page: pages read `live.dm` from the 'dm' context.
  let { data, children } = $props();
  // svelte-ignore state_referenced_locally
  const live = $state({ dm: data.dm, online: true });
  $effect.pre(() => { live.dm = data.dm; }); // after a navigation reloads it
  setContext('dm', live);
  onMount(() => follow('/api/stream', (dm) => { live.dm = dm; }, (ok) => { live.online = ok; }));
  // A content reload (Home's button) refreshes pages that read content directly, like the binder.
  let loadedAt;
  $effect(() => {
    const t = live.dm?.content.loadedAt;
    if (loadedAt !== undefined && t !== loadedAt) invalidate('bw:content');
    loadedAt = t;
  });
</script>

<TopBar clock={live.dm?.state.clock} online={live.online} />
{@render children()}

<style>
  :global(body) { margin: 0; background: #14110f; color: #e8dfcf; font: 16px/1.45 Inter, system-ui, sans-serif; }
  @media print { :global(.topbar) { display: none !important; } :global(body) { background: #fff !important; color: #111 !important; } }
  :global(*:focus-visible) { outline: 2px solid #d4a650; outline-offset: 2px; }
</style>
