<script>
  // A stat line as a stat block for the DM, with the fight's preset already applied (`line` comes
  // from applyMultipliers). Every number here is what to roll at the table.
  import { damageText } from '#lib/content/statline.js';
  let { line, preset = 'standard' } = $props();
  const AB = { str: 'Str', dex: 'Dex', con: 'Con', int: 'Int', wis: 'Wis', cha: 'Cha' };
  const sign = (n) => (n >= 0 ? `+${n}` : `${n}`);
  const ft = (n) => `${n} ft.`;
  function how(a) {
    const out = [];
    if (a.kind === 'melee' || (a.toHit !== undefined && a.reach && !a.range)) out.push(`Melee ${sign(a.toHit)}, reach ${ft(a.reach ?? 5)}`);
    else if (a.toHit !== undefined && a.range && a.reach) out.push(`Melee or ranged ${sign(a.toHit)}, reach ${ft(a.reach)} or range ${a.range.join('/')} ft.`);
    else if (a.toHit !== undefined) out.push(`${a.kind === 'spell' ? 'Spell' : 'Ranged'} ${sign(a.toHit)}${a.range ? `, range ${a.range.join('/')} ft.` : ''}`);
    if (a.save) out.push(`DC ${a.save.dc} ${AB[a.save.ability] ?? a.save.ability} save${a.area ? `, ${a.area}` : ''}`);
    else if (a.area) out.push(a.area);
    return out.join('. ');
  }
  const saves = $derived(Object.entries(line.saves ?? {}).map(([k, v]) => `${AB[k] ?? k} ${sign(v)}`).join(', '));
</script>

<article class="sb" aria-label="Stat block: {line.name}">
  <header>
    <h3>{line.name}</h3>
    <p class="type">{line.size} {line.creatureType?.toLowerCase()}{#if line.reskinOf}{' '}· {line.reskinOf}{/if}{#if preset !== 'standard'}{' '}· <b>{preset}</b>{/if}</p>
  </header>
  <dl class="nums">
    <div><dt>AC</dt><dd>{line.ac}{#if line.acNote}{' '}<small>· {line.acNote}</small>{/if}</dd></div>
    <div><dt>HP</dt><dd>{line.hp}</dd></div>
    <div><dt>Speed</dt><dd>{ft(line.speed ?? 30)}{#if line.speedNote}{' '}<small>· {line.speedNote}</small>{/if}</dd></div>
    <div><dt>Init</dt><dd>{sign(line.initiative ?? 0)}</dd></div>
    {#if line.passive}<div><dt>Passive</dt><dd>{line.passive}</dd></div>{/if}
  </dl>
  {#if saves}<p class="line"><b>Saves and checks</b> {saves}{' '}<small>(rest +0)</small></p>{/if}
  {#if line.senses}<p class="line"><b>Senses</b> {line.senses}</p>{/if}

  {#if line.traits?.length}
    {#each line.traits as t (t.name)}<p class="line"><b><i>{t.name}.</i></b> {t.text}</p>{/each}
  {/if}

  <h4>Actions</h4>
  {#each line.actions as a (a.name)}
    <p class="line">
      <b><i>{a.name}{#if a.times > 1}{' '}×{a.times}{/if}.</i></b>
      {#if a.uses && a.uses !== 'at will'}<span class="uses">{a.uses}</span>{/if}
      {how(a)}{#if how(a) && !how(a).endsWith('.')}.{/if}
      {#if a.damage}{' '}Hit: <span class="dmg">{damageText(a.damage)}</span>.{/if}
      {#if a.fail}{' '}<i>Fail:</i> {a.fail}{/if}
      {#if a.success}{' '}<i>Success:</i> {a.success}{/if}
      {#if a.rider}{' '}{a.rider}{/if}
    </p>
  {/each}

  {#if line.special?.length}
    <h4>Special</h4>
    {#each line.special as s (s.name)}
      <p class="line"><b><i>{s.name}.</i></b>{#if s.uses}{' '}<span class="uses">{s.uses}</span>{/if} {s.text}{#if s.save}{' '}<small>(DC {s.save.dc} {AB[s.save.ability] ?? s.save.ability})</small>{/if}{#if s.damage}{' '}<span class="dmg">{damageText(s.damage)}</span>{/if}</p>
    {/each}
  {/if}

  {#if line.lair}
    <h4>Lair · initiative {line.lair.initiative ?? 20}</h4>
    {#if line.lair.text}<p class="line small">{line.lair.text}</p>{/if}
    {#each line.lair.actions as a (a.name)}
      <p class="line"><b><i>{a.name}.</i></b> {a.text}{#if a.damage}{' '}<span class="dmg">{damageText(a.damage)}</span>{/if}</p>
    {/each}
  {/if}

  {#if line.tactics || line.morale}
    <h4>Running it</h4>
    {#if line.tactics}<p class="line"><b>Tactics</b> {line.tactics}</p>{/if}
    {#if line.morale}<p class="line"><b>Morale</b> {line.morale}</p>{/if}
  {/if}
  {#if line.look}<p class="look">{line.look}</p>{/if}
</article>

<style>
  .sb { background: #1a1612; border: 1px solid #3a3128; border-left: 4px solid #b5523e; border-radius: 10px; padding: 0.8rem 0.95rem; font-size: 0.92rem; line-height: 1.45; }
  header { margin-bottom: 0.4rem; }
  h3 { margin: 0; font: 600 1.15rem 'Source Serif 4', Georgia, serif; color: #d4a650; }
  .type { margin: 0.1rem 0 0; color: #a89c88; font-size: 0.82rem; font-style: italic; }
  .type b { color: #e0874a; font-style: normal; text-transform: capitalize; }
  .nums { display: flex; flex-wrap: wrap; gap: 0.4rem 1.1rem; margin: 0.4rem 0; padding: 0.45rem 0; border-block: 1px solid #3a3128; }
  .nums div { display: flex; gap: 0.35rem; align-items: baseline; }
  dt { color: #a89c88; font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.04em; }
  dd { margin: 0; font-weight: 700; }
  small { color: #a89c88; font-weight: 400; font-size: 0.8rem; }
  h4 { margin: 0.65rem 0 0.2rem; font: 600 0.8rem Inter, system-ui, sans-serif; text-transform: uppercase; letter-spacing: 0.06em; color: #b5523e; border-bottom: 1px solid #3a3128; padding-bottom: 0.15rem; }
  .line { margin: 0.25rem 0; }
  .line.small { color: #a89c88; font-size: 0.85rem; }
  .uses { font-size: 0.75rem; color: #14110f; background: #a89c88; border-radius: 999px; padding: 0 0.4rem; margin-right: 0.2rem; }
  .dmg { color: #f0b860; font-weight: 600; }
  .look { margin: 0.6rem 0 0; color: #a89c88; font-style: italic; font-size: 0.85rem; }
</style>
