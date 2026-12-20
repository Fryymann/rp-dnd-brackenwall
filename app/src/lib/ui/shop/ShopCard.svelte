<script>
  // A shop card on the building page. A fence (Old Mags, rules approved by Ian Dec 20): a price helper
  // (book price, markup by how known the party is, the mood roll), the back-room stock from her table,
  // the next boat on the campaign clock, and what she remembers. A standard shop: the counter at book
  // price, services, what it buys, hooks.
  import { onMount } from 'svelte';
  import Help from '#lib/ui/Help.svelte';
  import { fencePrice, gpLabel, haggle, STEPS } from '#lib/shop.js';
  import { MINUTES_A_DAY, clockOf } from '#lib/clock.js';

  let { place, stockItems = {}, st, act, busy = false, keeper = 'the keeper', step = 'stranger' } = $props();
  const shop = $derived(place.shop);
  const ev = (type, data, done) => act('/api/events', { type, data }, done);
  const live = $derived(st.shops?.[place.id] ?? { stock: [], boat: null, log: [] });
  const minute = $derived(st.minute ?? 0);

  // Price helper state. Fame is remembered on this device, per shop.
  let fame = $state(0);
  let pick = $state('custom');
  let book = $state('');
  let mood = $state('');
  onMount(() => { const f = Number(localStorage.getItem(`bw-fame-${place.id}`)); if (Number.isInteger(f) && f >= 0 && f < (shop.fame?.length ?? 0)) fame = f; });
  function setFame(i) { fame = i; localStorage.setItem(`bw-fame-${place.id}`, String(i)); }
  const famePct = $derived(shop.fame?.[fame]?.pct ?? 0);
  const pickedLine = $derived(pick === 'custom' ? null : live.stock[Number(pick)] ?? null);
  const bookGp = $derived(pickedLine ? pickedLine.gp : Number(book) || 0);
  const price = $derived(fencePrice(bookGp, famePct, shop.mood ?? [], mood === '' ? null : Number(mood)));
  const pickedName = $derived(pickedLine?.name ?? 'an item');

  async function sell() {
    if (!(price.final > 0)) return;
    if (pickedLine && !(await ev('shop.sold', { place: place.id, index: Number(pick), on: true }))) return;
    await ev('shop.remember', { place: place.id, kind: 'spend', text: `Bought ${pickedName} for ${gpLabel(price.final)} (book ${gpLabel(price.book)}${price.band ? `, mood ${mood}` : ''}).` }, `Sold: ${pickedName} for ${gpLabel(price.final)}.`);
    pick = 'custom'; mood = ''; book = '';
  }

  // Boats: days until the next one, from the campaign clock.
  const boatDays = $derived(live.boat === null || live.boat === undefined ? null : Math.ceil((live.boat - minute) / MINUTES_A_DAY));
  let confirmStock = $state(false);
  async function rollStock() {
    if (live.stock.some((s) => !s.sold) && !confirmStock) { confirmStock = true; return; }
    confirmStock = false;
    await act('/api/shop', { place: place.id, action: 'stock' }, 'A boat came in: new stock rolled.');
  }

  let memKind = $state('spend');
  let memText = $state('');
  async function remember(e) {
    e.preventDefault();
    if (!memText.trim()) return;
    if (await ev('shop.remember', { place: place.id, kind: memKind, text: memText.trim() })) memText = '';
  }
  const KINDS = { spend: 'Big spend', sold: 'Sold to them', favor: 'Favor', note: 'Note' };

  // Standard shop: haggling and the special slot.
  const forSale = $derived([...(shop.counter ?? []).map((c) => ({ name: c.name, gp: c.gp })), ...(live.special !== null && live.special !== undefined && shop.special?.[live.special] ? [shop.special[live.special]] : [])]);
  let hPick = $state('custom');
  let hBook = $state('');
  let hRoll = $state('');
  let hNat1 = $state(false);
  const hItem = $derived(hPick === 'custom' ? null : forSale[Number(hPick)] ?? null);
  const hDeal = $derived(haggle(hItem ? hItem.gp : Number(hBook) || 0, step, hRoll === '' ? null : Number(hRoll), { dcs: shop.haggleDc ?? {}, natural1: hNat1 }));
  const STEP_LABEL = { stranger: 'Stranger', known: 'Known', regular: 'Regular', trusted: 'Trusted' };
</script>

{#if shop.kind === 'fence'}
  <section class="shop" aria-labelledby="shop-{place.id}">
    <div class="head"><h2 id="shop-{place.id}">The back room</h2>
      <Help label="How her prices work" text="Start from the item's book price. Mark it up by how known and flush the party looks. Then they roll Persuasion for her mood (advantage for cash, repeat business, or goods to fence): the band moves the price. Sold writes it in what she remembers." /></div>

    <div class="helper">
      <h3>Price helper</h3>
      <div class="row">
        <label class="field grow">Item
          <select bind:value={pick}>
            <option value="custom">Something else: type its book price</option>
            {#each live.stock as s, i (i)}{#if !s.sold}<option value={String(i)}>{s.name} (book {gpLabel(s.gp)})</option>{/if}{/each}
          </select>
        </label>
        {#if pick === 'custom'}<label class="field">Book price, gp<input type="number" min="0" step="1" inputmode="numeric" bind:value={book} /></label>{/if}
      </div>
      <div class="row">
        <span class="lab">How known</span>
        <div class="seg" role="radiogroup" aria-label="How known and flush the party looks">
          {#each shop.fame ?? [] as f, i (i)}<button role="radio" aria-checked={fame === i} onclick={() => setFame(i)}>{f.label}{f.pct ? ` +${f.pct}%` : ''}</button>{/each}
        </div>
      </div>
      <div class="row">
        <label class="field">Mood roll (Persuasion total)<input type="number" min="-5" max="40" inputmode="numeric" bind:value={mood} placeholder="—" /></label>
        <div class="adv"><span class="lab">Advantage if</span><ul>{#each shop.advantage ?? [] as a, i (i)}<li>{a}</li>{/each}</ul></div>
      </div>
      <ol class="bands">{#each shop.mood ?? [] as m, i (i)}<li class:on={price.band === m}>{m.text}</li>{/each}</ol>
      <div class="result" aria-live="polite">
        <div><span class="lab">Book</span><b>{gpLabel(price.book)}</b></div>
        <div><span class="lab">She asks</span><b>{gpLabel(price.asking)}</b></div>
        <div class="final"><span class="lab">{price.band ? 'After the mood roll' : 'Roll her mood'}</span><b>{gpLabel(price.final)}</b></div>
        <button class="primary" disabled={busy || !(price.final > 0)} onclick={sell}>Sold at {gpLabel(price.final)}</button>
      </div>
    </div>

    <div class="block">
      <div class="head"><h3>In the back room</h3><span class="dim">{live.stock.filter((s) => !s.sold).length} left</span></div>
      {#each live.stock as s, i (i)}
        {@const it = s.item ? stockItems[s.item] : null}
        {@const ask = fencePrice(s.gp, famePct, shop.mood ?? []).asking}
        <div class="line" class:sold={s.sold}>
          <div class="grow">
            <div><b>{s.name}</b>{#if it?.rarity}<span class="dim"> · {it.rarity}</span>{/if}<span class="dim"> · book {gpLabel(s.gp)} · she asks {gpLabel(ask)}</span></div>
            {#if it?.does}<div class="small">{it.does}</div>{/if}
            {#if it?.notes}<div class="small gold">{it.notes}</div>{/if}
          </div>
          <button class="small-btn" aria-pressed={s.sold} disabled={busy} onclick={() => ev('shop.sold', { place: place.id, index: i, on: !s.sold })}>{s.sold ? 'Sold ✓' : 'Mark sold'}</button>
        </div>
      {:else}
        <p class="dim">Nothing in the back room yet. Roll stock when a boat comes in.</p>
      {/each}
      {#if confirmStock}
        <div class="confirm" role="alert">Unsold stock will go. Roll new stock anyway?
          <button class="primary" disabled={busy} onclick={rollStock}>Yes, roll</button><button onclick={() => (confirmStock = false)}>Cancel</button></div>
      {/if}
    </div>

    <div class="block">
      <div class="head"><h3>Boats</h3><Help label="Boats" text="Her stock changes only when a boat comes in. Roll the next boat and the card counts down on the campaign clock. Boats get rarer as winter deepens." /></div>
      <p>
        {#if boatDays === null}No boat expected yet.
        {:else if boatDays <= 0}<b class="gold">A boat is in.</b> Roll new stock for her back room.
        {:else}Next boat in <b>{boatDays} day{boatDays === 1 ? '' : 's'}</b> ({clockOf(live.boat).label.split(' · ')[0]}).{/if}
      </p>
      {#if shop.boats?.note}<p class="small dim">{shop.boats.note}</p>{/if}
      <div class="btns">
        <button class="primary" disabled={busy || !shop.stock} onclick={rollStock}>Boat came in: roll stock ({shop.stock?.count})</button>
        <button disabled={busy || !shop.boats} onclick={() => act('/api/shop', { place: place.id, action: 'boat' }, 'Next boat rolled.')}>Roll the next boat ({shop.boats?.dice} days)</button>
      </div>
    </div>

    <div class="block">
      <div class="head"><h3>{keeper} remembers</h3><Help label="What she remembers" text="Big spends, what they sold her, favors. Use it for her mood and for moving the relationship step." /></div>
      <form class="mem" onsubmit={remember}>
        <select bind:value={memKind} aria-label="Kind">{#each Object.entries(KINDS) as [k, l] (k)}<option value={k}>{l}</option>{/each}</select>
        <input bind:value={memText} maxlength="200" placeholder="What happened, in a line" aria-label="What happened" />
        <button disabled={busy || !memText.trim()}>Add</button>
      </form>
      <ul class="log">
        {#each live.log as l (l.seq)}<li><span class="tag">{KINDS[l.kind]}</span> {l.text} <span class="dim">{clockOf(l.minute).label}</span></li>{:else}<li class="dim">Nothing yet.</li>{/each}
      </ul>
    </div>

    {#if shop.buys || shop.wontBuy || shop.restock}
      <dl class="facts">
        {#if shop.buys}<dt>Buys</dt><dd>{shop.buys}</dd>{/if}
        {#if shop.wontBuy}<dt>Won’t buy</dt><dd>{shop.wontBuy}</dd>{/if}
        {#if shop.restock}<dt>Restock</dt><dd>{shop.restock}</dd>{/if}
      </dl>
    {/if}
  </section>
{:else}
  <section class="shop" aria-labelledby="shop-{place.id}">
    <div class="head"><h2 id="shop-{place.id}">The counter</h2>
      <Help label="How this shop works" text="The counter is always there at book price. Put the special item out when you want to give the party something. Haggling is one Persuasion roll against the DC for how well the keeper knows them: meet it for 10% off, beat it by 5 for 20% off, never below 80% of book. A natural 1 offends the keeper." /></div>

    <div class="block">
      <div class="head"><h3>{keeper} and the party</h3></div>
      <div class="steps">
        {#each STEPS as s (s)}
          <div class="step" class:on={s === step}><b>{STEP_LABEL[s]}</b><span class="small">{shop.unlocks?.[s] ?? '—'}</span><span class="dim small">Haggle DC {shop.haggleDc?.[s] ?? { stranger: 15, known: 13, regular: 11, trusted: 9 }[s]}</span></div>
        {/each}
      </div>
    </div>

    {#if shop.counter?.length}
      <table>
        <thead><tr><th scope="col">Item</th><th scope="col" class="num">Book price</th></tr></thead>
        <tbody>{#each shop.counter as c, i (i)}<tr><td><b>{c.name}</b>{#if c.note}<div class="small dim">{c.note}</div>{/if}</td><td class="num">{gpLabel(c.gp)}</td></tr>{/each}</tbody>
      </table>
    {/if}

    {#if shop.special?.length}
      <div class="block">
        <div class="head"><h3>Special slot</h3><span class="dim">{live.special === null || live.special === undefined ? 'nothing out' : 'one item out'}</span></div>
        {#each shop.special as sp, i (i)}
          {@const out = live.special === i}
          <div class="line">
            <div class="grow"><b>{sp.name}</b><span class="dim"> · {gpLabel(sp.gp)}</span>
              {#if sp.does}<div class="small">{sp.does}</div>{/if}
              {#if sp.use}<div class="small gold">Creative use: {sp.use}</div>{/if}</div>
            <button class="small-btn" aria-pressed={out} disabled={busy} onclick={() => ev('shop.special', { place: place.id, index: out ? null : i })}>{out ? 'Out ✓ (put away)' : 'Put it out'}</button>
          </div>
        {/each}
      </div>
    {/if}

    <div class="helper">
      <h3>Haggle</h3>
      <div class="row">
        <label class="field grow">Item
          <select bind:value={hPick}>
            <option value="custom">Something else: type its book price</option>
            {#each forSale as f, i (i)}<option value={String(i)}>{f.name} ({gpLabel(f.gp)})</option>{/each}
          </select>
        </label>
        {#if hPick === 'custom'}<label class="field">Book price, gp<input type="number" min="0" step="0.1" inputmode="decimal" bind:value={hBook} /></label>{/if}
        <label class="field">Persuasion total<input type="number" min="-5" max="40" inputmode="numeric" bind:value={hRoll} placeholder="—" /></label>
        <label class="check"><input type="checkbox" bind:checked={hNat1} /> Natural 1</label>
      </div>
      <div class="result" aria-live="polite">
        <div><span class="lab">{STEP_LABEL[step]}: DC</span><b>{hDeal.dc}</b></div>
        <div class="final"><span class="lab">{hDeal.result === 'roll' ? 'Asking price' : hDeal.result === 'offended' ? 'Offended: full price' : hDeal.off ? `${hDeal.off}% off` : 'Failed: asking price'}</span><b>{gpLabel(hDeal.price)}</b></div>
      </div>
      {#if hDeal.result === 'offended'}<p class="small gold">{keeper} is offended: full price today, and the relationship may slip.</p>{/if}
    </div>

    <dl class="facts">
      {#if shop.services?.length}<dt>Services</dt><dd>{#each shop.services as sv, i (i)}<div><b>{sv.name}</b>: {sv.price}{#if sv.note}<span class="dim"> · {sv.note}</span>{/if}</div>{/each}</dd>{/if}
      {#if shop.buys}<dt>Buys</dt><dd>{shop.buys}</dd>{/if}
      {#if shop.wontBuy}<dt>Won’t buy</dt><dd>{shop.wontBuy}</dd>{/if}
      {#if shop.restock}<dt>Restock</dt><dd>{shop.restock}</dd>{/if}
      {#if shop.hooks?.rumor}<dt>Rumor</dt><dd>{shop.hooks.rumor}</dd>{/if}
      {#if shop.hooks?.favor}<dt>Favor</dt><dd>{shop.hooks.favor}</dd>{/if}
      {#if shop.hooks?.knows}<dt>Knows</dt><dd>{shop.hooks.knows}</dd>{/if}
    </dl>
  </section>
{/if}

<style>
  .shop { border-top: 1px solid #3a3128; margin-top: 1rem; padding-top: 0.6rem; display: flex; flex-direction: column; gap: 0.8rem; }
  .head { display: flex; align-items: center; gap: 0.5rem; }
  h2 { font: 600 0.78rem Inter, system-ui, sans-serif; text-transform: uppercase; letter-spacing: 0.08em; color: #d4a650; margin: 0; }
  h3 { margin: 0; font-size: 0.75rem; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: #b3a792; }
  .helper, .block { border: 1px solid #3a3128; border-radius: 10px; padding: 0.7rem 0.8rem; display: flex; flex-direction: column; gap: 0.6rem; background: #181512; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: flex-end; }
  .grow { flex: 1; min-width: 0; }
  .field { display: flex; flex-direction: column; gap: 0.25rem; font-size: 0.8rem; color: #a89c88; }
  .field.grow { flex: 1 1 14rem; }
  select, input { font: inherit; font-size: 0.95rem; color: #e8dfcf; background: #14110f; border: 1px solid #3a3128; border-radius: 8px; min-height: 42px; padding: 0 0.6rem; min-width: 0; }
  input[type='number'] { width: 9rem; }
  .lab { font-size: 0.72rem; letter-spacing: 0.06em; text-transform: uppercase; color: #a89c88; }
  .seg { display: flex; flex-wrap: wrap; border: 1px solid #3a3128; border-radius: 8px; overflow: hidden; }
  .seg button { border: 0; border-radius: 0; background: none; color: #c9bfae; min-height: 40px; padding: 0 0.7rem; font-size: 0.85rem; }
  .seg button[aria-checked='true'] { background: #3a3024; color: #f0c878; font-weight: 600; }
  .adv { font-size: 0.85rem; color: #c9bfae; }
  .adv ul { margin: 0.1rem 0 0; padding-left: 1rem; }
  .bands { margin: 0; padding-left: 1.2rem; font-size: 0.85rem; color: #a89c88; display: flex; flex-direction: column; gap: 0.15rem; }
  .bands li.on { color: #f0c878; font-weight: 600; }
  .result { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 0.6rem 1.4rem; padding-top: 0.5rem; border-top: 1px solid #2a241d; }
  .result div { display: flex; flex-direction: column; }
  .result b { font-size: 1.1rem; }
  .final b { font: 600 1.6rem 'Source Serif 4', Georgia, serif; color: #f0c878; }
  .result .primary { margin-left: auto; }
  .line { display: flex; gap: 0.6rem; align-items: flex-start; padding: 0.5rem 0; border-top: 1px solid #2a241d; }
  .line.sold { opacity: 0.55; }
  .line.sold b { text-decoration: line-through; }
  .small { font-size: 0.85rem; color: #cfc4b2; margin-top: 0.1rem; }
  .gold { color: #d4a650; }
  .dim { color: #a89c88; }
  p { margin: 0; }
  button { font: inherit; color: #e8dfcf; background: #2a241d; border: 1px solid #3a3128; border-radius: 8px; min-height: 42px; padding: 0 0.75rem; cursor: pointer; font-size: 0.9rem; }
  button:disabled { opacity: 0.45; cursor: default; }
  .primary { background: #d4a650; color: #14110f; border-color: #d4a650; font-weight: 700; }
  .small-btn { flex: none; min-height: 36px; font-size: 0.8rem; }
  .small-btn[aria-pressed='true'] { color: #f0c878; border-color: #8a7350; }
  .btns { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .confirm { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; padding: 0.5rem; border: 1px solid #d4a650; border-radius: 8px; font-size: 0.9rem; }
  .mem { display: grid; grid-template-columns: auto 1fr auto; gap: 0.4rem; }
  @media (max-width: 480px) { .mem { grid-template-columns: 1fr; } }
  .log { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.3rem; font-size: 0.88rem; }
  .tag { font-size: 0.7rem; padding: 1px 6px; border-radius: 999px; background: #3a3024; color: #c9bfae; text-transform: uppercase; letter-spacing: 0.04em; }
  .facts { display: grid; grid-template-columns: 6rem minmax(0, 1fr); gap: 0.3rem 0.7rem; margin: 0; font-size: 0.92rem; }
  .facts dt { color: #a89c88; }
  .facts dd { margin: 0; }
  table { width: 100%; border-collapse: collapse; font-size: 0.92rem; }
  th { text-align: left; font-size: 0.72rem; letter-spacing: 0.06em; text-transform: uppercase; color: #a89c88; font-weight: 600; padding: 0.3rem 0.4rem; border-bottom: 1px solid #3a3128; }
  td { padding: 0.45rem 0.4rem; border-bottom: 1px solid #2a241d; vertical-align: top; }
  .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  ul { margin: 0.2rem 0; padding-left: 1.1rem; }
  .steps { display: grid; grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr)); gap: 0.4rem; }
  .step { border: 1px solid #2a241d; border-radius: 8px; padding: 0.45rem 0.55rem; display: flex; flex-direction: column; gap: 0.15rem; }
  .step.on { border-color: #d4a650; background: #2a2218; }
  .check { display: inline-flex; align-items: center; gap: 0.35rem; font-size: 0.85rem; color: #c9bfae; min-height: 42px; }
  .check input { width: 18px; height: 18px; min-height: 0; accent-color: #d4a650; }
</style>
