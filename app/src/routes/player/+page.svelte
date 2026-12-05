<script>
  import { onMount } from 'svelte';

  // The player window: the map and the party marker. Nothing else is ever sent to this page.
  let party = $state(null);
  let ratio = $state(1.5);
  let lost = $state(false);

  async function poll() {
    try {
      const res = await fetch('/api/player', { cache: 'no-store', signal: AbortSignal.timeout(4000) });
      if (!res.ok) throw new Error('not ok');
      party = (await res.json()).party;
      lost = false;
    } catch {
      lost = true; // keep showing the last marker; the dot in the corner says the app is not answering
    }
  }

  onMount(() => {
    poll();
    const timer = setInterval(poll, 1500);
    return () => clearInterval(timer);
  });
</script>

<svelte:head><title>Brackenwall</title></svelte:head>

<div class="screen">
  <div class="stage" style="width: min(100vw, calc(100vh * {ratio}))">
    <img src="/player/map.png" alt="Map of Brackenwall" onload={(e) => (ratio = e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)} />
    {#if party}
      <div class="pin" style="left: {party.x * 100}%; top: {party.y * 100}%">
        <span class="ring"></span><span class="dot"></span>
        {#if party.label}<span class="label">{party.label}</span>{/if}
      </div>
    {/if}
  </div>
  {#if lost}<span class="lost" title="Reconnecting"></span>{/if}
</div>

<style>
  :global(body) { margin: 0; background: #000; overflow: hidden; }
  .screen { position: fixed; inset: 0; display: grid; place-items: center; background: #000; }
  .stage { position: relative; }
  img { display: block; width: 100%; height: auto; user-select: none; -webkit-user-drag: none; }
  .pin { position: absolute; width: 0; height: 0; }
  .dot { position: absolute; width: 1.7vmin; height: 1.7vmin; left: -0.85vmin; top: -0.85vmin; border-radius: 50%; background: #ffd34d; border: 0.3vmin solid #7a1f12; box-shadow: 0 0 1.2vmin #000; }
  .ring { position: absolute; width: 5vmin; height: 5vmin; left: -2.5vmin; top: -2.5vmin; border-radius: 50%; border: 0.5vmin solid #ffd34d; box-shadow: 0 0 1.5vmin #000; animation: pulse 1.8s ease-out infinite; }
  .label { position: absolute; top: 3.2vmin; left: 0; transform: translateX(-50%); white-space: nowrap; font: 700 2.6vmin/1.2 system-ui, sans-serif; color: #fff; text-shadow: 0 0 0.6vmin #000, 0 0 0.6vmin #000, 0 0 1.2vmin #000; }
  .lost { position: fixed; right: 1vmin; bottom: 1vmin; width: 1.2vmin; height: 1.2vmin; border-radius: 50%; background: #7f2a22; opacity: 0.6; }
  @keyframes pulse { from { transform: scale(0.45); opacity: 1; } to { transform: scale(1.25); opacity: 0; } }
</style>
