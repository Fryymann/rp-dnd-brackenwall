<script>
  import { onMount } from 'svelte';
  import { follow } from '#lib/live.js';
  import DistrictMap from '#lib/ui/map/DistrictMap.svelte';
  import MapKey from '#lib/ui/map/MapKey.svelte';
  import FightOrder from '#lib/ui/fight/FightOrder.svelte';

  // The table display: the city picture or a district map, and the party, pushed live from the
  // player-safe view. A district map names only the streets walked and the places seen.
  let party = $state(null);
  let risk = $state(null);
  let district = $state(null);
  let fight = $state(null);
  let showDistrict = $state(false);
  let ratio = $state(1.5);
  let lost = $state(false);

  onMount(() => follow('/api/play/stream', (view) => { party = view.party; risk = view.risk; district = view.district; fight = view.fight; showDistrict = view.display === 'district' && !!view.district; }, (ok) => (lost = !ok)));
</script>

<svelte:head><title>Brackenwall</title></svelte:head>

<div class="screen">
  {#if showDistrict}
    <div class="ward">
      <DistrictMap geo={district} marks={Object.fromEntries(district.marks.map((m) => [m.at, { cls: `${m.fog} use-${m.use}`, label: m.name }]))}
        streetNames={Object.fromEntries(district.streets.filter((s) => s.name).map((s) => [s.id, s.name]))} party={district.party} big />
      {#if district.name}<h1 class="wname">{district.name}</h1>{/if}
      {#if district.marks.length}<div class="wkey"><MapKey uses={[...new Set(district.marks.map((m) => m.use))]} big /></div>{/if}
    </div>
  {:else}
  <div class="stage" style="width: min(100vw, calc(100vh * {ratio}))">
    <img src="/display/map.png" alt="Map of Brackenwall" onload={(e) => (ratio = e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)} />
    {#if party}
      <div class="pin" style="left: {party.x * 100}%; top: {party.y * 100}%">
        <span class="ring"></span><span class="dot"></span>
        {#if party.label}<span class="label">{party.label}</span>{/if}
      </div>
    {/if}
  </div>
  {/if}
  {#if fight}<div class="fightbox"><FightOrder {fight} big /></div>{/if}
  {#if risk}
    <div class="risk" aria-label="Risk: {risk.pool} of {risk.at}">
      {#each Array(risk.at) as _, i (i)}<span class:full={i < risk.pool}></span>{/each}
    </div>
  {/if}
  {#if lost}<span class="lost" title="Reconnecting"></span>{/if}
</div>

<style>
  :global(body) { margin: 0; background: #000; overflow: hidden; }
  .screen { position: fixed; inset: 0; display: grid; place-items: center; background: #000; }
  .stage { position: relative; }
  .ward { position: fixed; inset: 0; background: #101418; }
  .wkey { position: fixed; right: 1.5vmin; top: 1.5vmin; max-width: 34vw; padding: 1vmin 1.5vmin; background: rgba(20, 17, 15, 0.85); border-radius: 1.2vmin; }
  .wname { position: fixed; top: 1.5vmin; left: 2vmin; margin: 0; font: 600 4vmin 'Source Serif 4', Georgia, serif; color: #d4a650; text-shadow: 0 0 1vmin #000; }
  img { display: block; width: 100%; height: auto; user-select: none; -webkit-user-drag: none; }
  .pin { position: absolute; width: 0; height: 0; }
  .dot { position: absolute; width: 1.7vmin; height: 1.7vmin; left: -0.85vmin; top: -0.85vmin; border-radius: 50%; background: #ffd34d; border: 0.3vmin solid #7a1f12; box-shadow: 0 0 1.2vmin #000; }
  .ring { position: absolute; width: 5vmin; height: 5vmin; left: -2.5vmin; top: -2.5vmin; border-radius: 50%; border: 0.5vmin solid #ffd34d; box-shadow: 0 0 1.5vmin #000; animation: pulse 1.8s ease-out infinite; }
  .label { position: absolute; top: 3.2vmin; left: 0; transform: translateX(-50%); white-space: nowrap; font: 700 2.6vmin/1.2 system-ui, sans-serif; color: #fff; text-shadow: 0 0 0.6vmin #000, 0 0 0.6vmin #000, 0 0 1.2vmin #000; }
  .fightbox { position: fixed; right: 1.5vmin; top: 1.5vmin; bottom: 1.5vmin; width: min(40vw, 70vmin); overflow: auto; z-index: 2; }
  .lost { position: fixed; right: 1vmin; bottom: 1vmin; width: 1.2vmin; height: 1.2vmin; border-radius: 50%; background: #7f2a22; opacity: 0.6; }
  .risk { position: fixed; left: 1.5vmin; bottom: 1.5vmin; display: flex; gap: 0.8vmin; padding: 1vmin; background: rgba(20, 17, 15, 0.8); border-radius: 1.2vmin; }
  .risk span { width: 3.2vmin; height: 3.2vmin; border-radius: 0.7vmin; border: 0.3vmin dashed #8a7350; box-sizing: border-box; }
  .risk span.full { background: #d4a650; border: 0; }
  @keyframes pulse { from { transform: scale(0.45); opacity: 1; } to { transform: scale(1.25); opacity: 0; } }
</style>
