<script>
  import { page } from '$app/state';

  // The DM top bar: where to go, the campaign clock and the days left to the bell.
  let { clock = null, online = true } = $props();
  const links = [
    { href: '/', label: 'Home' },
    { href: '/binder', label: 'Binder' },
    { href: '/tracker', label: 'Tracker' },
    { href: '/discoveries', label: 'Discoveries' },
    { href: '/map', label: 'Party map' },
  ];
  const here = (href) => (href === '/' ? page.url.pathname === '/' : page.url.pathname.startsWith(href) || (href === '/binder' && page.url.pathname.startsWith('/crawl/')));
  const urgent = $derived(clock?.daysToBell !== null && clock?.daysToBell !== undefined && clock.daysToBell <= 2);
</script>

<header class="bar topbar">
  <a class="brand" href="/">Brackenwall</a>
  <nav aria-label="DM pages">
    {#each links as l (l.href)}<a href={l.href} aria-current={here(l.href) ? 'page' : undefined}>{l.label}</a>{/each}
    <a href="/display" target="_blank" rel="noopener">Display ↗</a>
  </nav>
  <div class="clock">
    {#if !online}<span class="off" role="status">Reconnecting…</span>{/if}
    {#if clock}<span class="when">{clock.label}</span>{/if}
    {#if clock?.bellLabel}<span class="pill" class:urgent>{clock.bellLabel}</span>{/if}
  </div>
</header>

<style>
  .bar { position: sticky; top: 0; z-index: 10; display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem 1rem; padding: 0.55rem 1rem; background: #1d1915; border-bottom: 1px solid #3a3128; }
  .brand { font: 700 1.1rem 'Source Serif 4', Georgia, serif; color: #d4a650; text-decoration: none; }
  nav { display: flex; flex-wrap: wrap; gap: 0.25rem; flex: 1; }
  nav a { color: #c9bfae; text-decoration: none; padding: 0.45rem 0.7rem; border-radius: 7px; min-height: 2.25rem; box-sizing: border-box; display: inline-flex; align-items: center; }
  nav a:hover { background: #2a241d; }
  nav a[aria-current='page'] { color: #14110f; background: #d4a650; font-weight: 600; }
  .clock { display: flex; align-items: center; gap: 0.6rem; font-variant-numeric: tabular-nums; }
  .when { color: #e8dfcf; font-weight: 600; }
  .pill { border: 1px solid #d4a650; color: #d4a650; border-radius: 999px; padding: 0.15rem 0.65rem; font-size: 0.85rem; }
  .pill.urgent { background: #6b2f27; border-color: #e0655a; color: #fde6e1; }
  .off { color: #f4c7bf; font-size: 0.85rem; }
  @media (max-width: 640px) {
    .bar { padding: 0.4rem 0.6rem; gap: 0.25rem 0.6rem; }
    nav { order: 3; flex-basis: 100%; flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; }
    nav a { white-space: nowrap; padding: 0.35rem 0.6rem; }
    .clock { margin-left: auto; font-size: 0.9rem; }
  }
</style>
