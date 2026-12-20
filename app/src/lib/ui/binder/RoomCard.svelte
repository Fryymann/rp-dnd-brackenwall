<script>
  // The room card, in the one card order: title and what it is, prompts, who is here, Notice /
  // Study / Find, checks, features, exits, loot and offers, the guide line, one question, DM notes.
  // Fields a room lacks are left out. The buttons never move.
  let { room, bundle, st, act = null, busy = false, onclose = null, onparty = null, print = false } = $props();

  const fog = $derived(st.fog[room.id] ?? 'unseen');
  const ticks = $derived(st.ticks[room.id] ?? {});
  const enc = $derived(room.encounter ? bundle.encounters.find((e) => e.id === room.encounter) : null);
  const encDone = $derived(enc ? Boolean(st.ticks[enc.id]?.done) : false);
  const people = $derived((room.people ?? []).map((id) => bundle.people[id]).filter(Boolean));
  const name = (id) => bundle.names[id] ?? bundle.items[id]?.name ?? bundle.facts[id]?.name ?? id;
  const STEP = { notice: 'Notice', study: 'Study', find: 'Find' };
  const ev = (type, data, done) => act('/api/events', { type, data }, done);
  const FOGS = ['unseen', 'peeked', 'entered'];
  const TICKS = [['cleared', 'Cleared'], ['looted', 'Looted'], ['sprung', 'Trap sprung'], ['done', 'Done']];
  let tickOpen = $state(false);
  const found = (id) => Boolean(id && st.ticks[id]?.found);
  const lootLine = (id) => {
    const it = bundle.items[id];
    if (it) return `${it.name}${it.value ? `, ${it.value} gp` : ''}${it.does ? `: ${it.does}` : ''}`;
    const t = bundle.tables[id];
    return t ? `Roll ${t.name} (${t.dice})` : id;
  };
</script>

<article class="card" class:print aria-labelledby="card-{room.id}">
  <header>
    <h2 id="card-{room.id}">{room.name}</h2>
    <span class="kind">{room.spine ? 'Spine · ' : ''}{fog}{st.party?.place === room.id ? ' · party here' : ''}</span>
    {#if !print}<button class="close" aria-label="Close card" onclick={onclose}>×</button>{/if}
  </header>
  <div class="body">
    {#if room.what}<p class="what">{room.what}</p>{/if}
    {#if room.prompts?.length}<ul class="prompts">{#each room.prompts as p}<li>{p}</li>{/each}</ul>{/if}
    {#if room.senses}
      <dl class="senses">
        {#each [['light', 'Light'], ['sound', 'Sound'], ['smell', 'Smell'], ['air', 'Air']] as [k, label] (k)}
          {#if room.senses[k]}<dt>{label}</dt><dd>{room.senses[k]}</dd>{/if}
        {/each}
      </dl>
    {/if}

    {#if enc || people.length}
      <section>
        <h3>Who is here</h3>
        {#if enc}
          <p class:done={encDone}>
            {#each enc.whoText as g, i}{i ? ' and ' : ''}<b>{g.name}{g.count > 1 ? ` × ${g.count}` : ''}</b>{/each}.
            {enc.doing ?? ''}
            {#if encDone}<span class="tag">done</span>{/if}
          </p>
          {#if enc.reaction}<p class="dim">Reacts: {enc.reaction}</p>{/if}
          <p class="dim">{enc.xp ? `${enc.preset ? enc.preset[0].toUpperCase() + enc.preset.slice(1) : 'Standard'} · ${enc.xp} XP · ${enc.band}` : ''}</p>
          {#if enc.ways?.length}<p class="dim">Other ways: {enc.ways.join(' · ')}</p>{/if}
        {/if}
        {#each people as p (p.id)}
          <p><b>{p.name}</b>{p.look ? `: ${p.look}` : ''}{#if p.want}<br /><span class="dim">Wants: {p.want}{p.winsOver ? ` · Won by: ${p.winsOver}` : ''}</span>{/if}</p>
          {#if p.offers?.length}<p class="dim">Offers: {p.offers.join(' · ')}</p>{/if}
        {/each}
      </section>
    {/if}

    {#if room.layers?.length}
      <dl class="layers">
        {#each room.layers as l, i (i)}
          <dt>{STEP[l.step]}</dt>
          <dd>
            {#if l.step === 'notice' && l.passive}PP {l.passive}:{:else if l.skill}{l.skill} {l.dc ?? ''}{l.minutes ? ` · ${l.minutes} min` : ''}:{:else if l.minutes}{l.minutes} min:{/if}{' '}{l.text}
            {#if l.carries}
              <label class="carry"><input type="checkbox" checked={found(l.carries)} disabled={busy} onchange={(e) => ev('tick.set', { record: l.carries, tick: 'found', on: e.currentTarget.checked })} /> {name(l.carries)} found</label>
            {/if}
          </dd>
        {/each}
      </dl>
    {/if}

    {#if room.checks?.length}
      <section>
        <h3>Checks</h3>
        {#each room.checks as c, i (i)}<p><b>{c.skill} {c.dc}</b>{c.minutes ? ` · ${c.minutes} min` : ''}: {c.success}<br /><span class="dim">Fail: {c.fail}</span></p>{/each}
      </section>
    {/if}

    {#if room.features?.length}
      <section>
        <h3>Features</h3>
        {#each room.features as f, i (i)}
          <p><span class="tag {f.kind}">{f.kind}</span> <b>{f.name}</b>{f.dc ? ` · DC ${f.dc}` : ''}{f.save ? ` · ${f.save.ability?.toUpperCase?.() ?? ''} save ${f.save.dc ?? ''}` : ''}: {f.text}
            {#if f.tell}<br /><span class="dim">Tell: {f.tell}</span>{/if}
            {#if f.fallback}<br /><span class="dim">Way past at a cost: {f.fallback}</span>{/if}
            {#if f.id}<label class="carry"><input type="checkbox" checked={found(f.id)} disabled={busy} onchange={(e) => ev('tick.set', { record: f.id, tick: 'found', on: e.currentTarget.checked })} /> found</label>{/if}
          </p>
        {/each}
      </section>
    {/if}

    {#if room.exits?.length}
      <section>
        <h3>Exits</h3>
        {#each room.exits as x, i (i)}
            <p class:secret={x.kind === 'secret' && !found(x.id)}>
              <b>{x.kind === 'secret' ? 'Secret' : x.kind[0].toUpperCase() + x.kind.slice(1)}</b> to {name(x.to)}{#if x.lock && x.lock.kind !== 'none'}{' · '}{x.lock.kind}{x.lock.dc ? ` DC ${x.lock.dc}` : ''}{x.lock.key ? ` (key: ${name(x.lock.key)})` : ''}{/if}{#if x.scout}{' · '}{Object.entries(x.scout).map(([k, v]) => `${k}: ${v}`).join(' · ')}{/if}{#if x.secret}{' · '}DC {x.secret.dc}{x.secret.text ? `: ${x.secret.text}` : ''}{/if}{#if x.oneWay}{' · one way'}{/if}
              {#if x.kind === 'secret' && x.id}<label class="carry"><input type="checkbox" checked={found(x.id)} disabled={busy} onchange={(e) => ev('tick.set', { record: x.id, tick: 'found', on: e.currentTarget.checked })} /> found</label>{/if}
            </p>
        {/each}
      </section>
    {/if}

    {#if room.loot?.length || room.offers?.length}
      <section>
        {#if room.loot?.length}<h3>Loot</h3>{#each room.loot as l}<p class:done={ticks.looted}>{lootLine(l)}</p>{/each}{/if}
        {#if room.offers?.length}<h3>Offers</h3>{#each room.offers as o}<p>{o}</p>{/each}{/if}
      </section>
    {/if}

    {#if room.guideLine && st.guide && bundle.guide}
      <p class="guide"><b>{bundle.guide.name}</b> {room.guideLine}</p>
    {/if}
    {#if room.question}<p class="dim">Question: {room.question}</p>{/if}
    {#if room.notes}<p class="notes"><b>DM</b> {Array.isArray(room.notes) ? room.notes.join(' ') : room.notes}</p>{/if}
  </div>

  {#if !print}
  <footer>
    {#if tickOpen}
      <div class="ticks">
        {#each TICKS as [t, label] (t)}
          <button aria-pressed={Boolean(ticks[t])} class:on={ticks[t]} disabled={busy} onclick={() => ev('tick.set', { record: room.id, tick: t, on: !ticks[t] })}>{label}</button>
        {/each}
        <button onclick={() => (tickOpen = false)}>Done</button>
      </div>
    {:else}
      <div class="fogs" role="radiogroup" aria-label="Fog">
        {#each FOGS as f (f)}<button role="radio" aria-checked={fog === f} disabled={busy} onclick={() => fog !== f && ev('fog.set', { place: room.id, state: f })}>{f[0].toUpperCase() + f.slice(1)}</button>{/each}
      </div>
      <div class="actions">
        <button class="primary" disabled={busy || !enc || encDone || st.fight} title={st.fight ? 'A fight is already running' : ''}
          onclick={() => act('/api/tracker/start', { encounter: enc.id }, `Fight started: ${enc.name}. It is on the tracker.`)}>Start encounter</button>
        <button disabled={busy} onclick={() => act('/api/binder/roll', { kind: 'reaction' }, '')}>Roll</button>
        <button disabled={busy || st.party?.place === room.id} onclick={() => onparty(room.id)}>Party here</button>
        <button onclick={() => (tickOpen = true)}>Tick</button>
      </div>
    {/if}
  </footer>
  {/if}
</article>

<style>
  .card { background: #1d1915; border: 1px solid #d4a650; border-radius: 12px; display: flex; flex-direction: column; max-height: 100%; min-height: 0; box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5); }
  header { display: grid; grid-template-columns: 1fr auto auto; align-items: baseline; gap: 0.6rem; padding: 0.9rem 1rem 0.3rem; }
  h2 { margin: 0; font: 600 1.25rem 'Source Serif 4', Georgia, serif; }
  .kind { font-size: 0.7rem; letter-spacing: 0.08em; text-transform: uppercase; color: #d4a650; }
  .close { min-height: 32px; min-width: 32px; padding: 0; font-size: 1.2rem; background: none; border: 0; color: #a89c88; }
  .body { padding: 0 1rem 0.8rem; overflow: auto; display: flex; flex-direction: column; gap: 0.7rem; font-size: 0.95rem; }
  p { margin: 0; }
  h3 { margin: 0 0 0.2rem; font-size: 0.7rem; letter-spacing: 0.08em; text-transform: uppercase; color: #a89c88; font-weight: 600; }
  section { display: flex; flex-direction: column; gap: 0.3rem; }
  .what { color: #c9bfae; }
  .prompts { margin: 0; padding-left: 1.1rem; display: flex; flex-direction: column; gap: 0.15rem; }
  .dim { color: #a89c88; font-size: 0.88rem; }
  .done { opacity: 0.6; text-decoration: line-through; }
  .tag { font-size: 0.68rem; padding: 1px 6px; border-radius: 999px; background: #3a3024; color: #c9bfae; text-transform: uppercase; letter-spacing: 0.04em; text-decoration: none; display: inline-block; }
  .tag.trap, .tag.hazard { background: #3a1d19; color: #f4c7bf; }
  .tag.secret, .tag.keepsake { background: #2a2218; color: #d4a650; }
  .layers { display: grid; grid-template-columns: auto 1fr; gap: 0.35rem 0.9rem; margin: 0; padding: 0.7rem 0.8rem; background: #181512; border-radius: 8px; }
  dt { color: #d4a650; font-weight: 600; }
  dd { margin: 0; }
  .carry { display: inline-flex; align-items: center; gap: 0.3rem; font-size: 0.8rem; color: #c9bfae; margin-left: 0.3rem; cursor: pointer; }
  .carry input { width: 18px; height: 18px; accent-color: #d4a650; }
  .secret { color: #d4a650; }
  .guide { padding: 0.6rem 0.75rem; border: 1px dashed #6b5b42; border-radius: 8px; }
  .guide b { color: #d4a650; }
  .notes { font-size: 0.88rem; color: #c9bfae; border-top: 1px solid #2a241d; padding-top: 0.5rem; }
  .notes b { color: #a89c88; font-size: 0.7rem; letter-spacing: 0.08em; margin-right: 0.3rem; }
  .card.print { box-shadow: none; border-color: #999; max-height: none; break-inside: avoid; }
  .card.print .body { overflow: visible; }
  footer { border-top: 1px solid #3a3128; padding: 0.7rem 0.8rem; display: flex; flex-direction: column; gap: 0.5rem; }
  button { font: inherit; color: #e8dfcf; background: #2a241d; border: 1px solid #3a3128; border-radius: 8px; min-height: 44px; padding: 0 0.6rem; cursor: pointer; font-size: 0.92rem; }
  button:disabled { opacity: 0.45; cursor: default; }
  .primary { background: #d4a650; color: #14110f; border-color: #d4a650; font-weight: 700; }
  .actions { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.4rem; }
  @media (max-width: 480px) { .actions { grid-template-columns: 1fr 1fr; } }
  .fogs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); border: 1px solid #3a3128; border-radius: 8px; overflow: hidden; }
  .fogs button { border: 0; border-radius: 0; background: none; color: #a89c88; min-height: 38px; }
  .fogs button[aria-checked='true'] { background: #3a3024; color: #e8dfcf; font-weight: 600; }
  .ticks { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .ticks button.on { background: #3a3024; border-color: #d4a650; color: #d4a650; }
  .senses { display: grid; grid-template-columns: auto 1fr; gap: 0.15rem 0.6rem; margin: 0.5rem 0 0; font-size: 0.9rem; }
  .senses dt { color: #a89c88; font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; padding-top: 0.15rem; }
  .senses dd { margin: 0; color: #d8cfbf; }
</style>
