<script>
  // The fight as players see it: the turn order, who acts, and how hurt each foe looks, in words.
  // `fight` comes from the player-safe view (projection.js); `big` sizes it for the table display.
  let { fight, big = false } = $props();
  const cls = (w) => w.toLowerCase().replace(/\s+/g, '-');
</script>

<section class="order" class:big aria-label="Turn order">
  <header>
    <h2>{fight.started ? `Round ${fight.round}` : 'Roll initiative'}</h2>
    {#if fight.waiting}<span class="wait">{fight.waiting} still to roll</span>{/if}
  </header>
  {#if fight.rows.length}
    <ol>
      {#each fight.rows as r (r.id)}
        <li class="side-{r.side}" class:acting={r.acting} class:out={r.members?.every((m) => m.health === 'Down')}>
          <span class="name">{r.name}{#if r.acting}<span class="now">acting</span>{/if}</span>
          {#if r.members?.length === 1}
            <span class="hw h-{cls(r.members[0].health)}">{r.members[0].health}</span>
          {:else if r.members}
            <span class="many">
              {#each r.members as m (m.label)}<span class="hw small h-{cls(m.health)}">{m.label} {m.health}</span>{/each}
            </span>
          {/if}
        </li>
      {/each}
    </ol>
  {:else}
    <p class="wait">Waiting for initiative.</p>
  {/if}
</section>

<style>
  .order { background: rgba(20, 17, 15, 0.92); color: #e8dfcf; border: 1px solid #3a3128; border-radius: 12px; padding: 0.7rem 0.8rem; font-family: Inter, system-ui, sans-serif; }
  header { display: flex; align-items: baseline; justify-content: space-between; gap: 0.6rem; margin-bottom: 0.4rem; }
  h2 { margin: 0; font: 600 1.1rem 'Source Serif 4', Georgia, serif; color: #d4a650; }
  .wait { color: #a89c88; font-size: 0.85rem; margin: 0; }
  ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.3rem; }
  li { display: flex; align-items: center; justify-content: space-between; gap: 0.6rem; flex-wrap: wrap; padding: 0.45rem 0.6rem; border-radius: 8px; background: #1f1a15; border-left: 4px solid #3a3128; }
  li.side-pc { border-left-color: #7fb3a5; }
  li.side-ally { border-left-color: #6f9fd8; }
  li.side-npc { border-left-color: #b5523e; }
  li.acting { background: #3a2f1c; box-shadow: 0 0 0 2px #d4a650 inset; }
  li.out .name { color: #7d7466; text-decoration: line-through; }
  .name { font-weight: 600; }
  .now { margin-left: 0.5rem; font-size: 0.72rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #14110f; background: #d4a650; border-radius: 999px; padding: 0.1rem 0.45rem; vertical-align: middle; }
  .many { display: flex; flex-wrap: wrap; gap: 0.3rem; }
  .hw { font-weight: 600; font-size: 0.9rem; padding: 0.1rem 0.5rem; border-radius: 999px; background: #2a241d; white-space: nowrap; }
  .hw.small { font-size: 0.8rem; }
  .h-unhurt { color: #9fd3a0; }
  .h-scratched { color: #e8dfcf; }
  .h-wounded { color: #f0b860; }
  .h-bloodied { color: #ff8a70; background: #3a1d17; }
  .h-near-death { color: #fff; background: #8f2a1c; }
  .h-down { color: #7d7466; background: none; text-decoration: line-through; }
  .big { padding: 1.4vmin 1.6vmin; border-radius: 1.4vmin; }
  .big h2 { font-size: 3.6vmin; }
  .big .wait { font-size: 2vmin; }
  .big ol { gap: 0.8vmin; }
  .big li { padding: 1vmin 1.3vmin; border-left-width: 0.7vmin; border-radius: 1vmin; }
  .big .name { font-size: 3vmin; }
  .big .now { font-size: 1.6vmin; }
  .big .hw { font-size: 2.5vmin; padding: 0.2vmin 1.1vmin; }
  .big .hw.small { font-size: 2.1vmin; }
</style>
