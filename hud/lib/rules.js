// Rules entries for the Rules panel: stat lines, filter facets, search keys and body reuse.
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(isNode ? require('./blocks.js') : root.BW);
  if (isNode) module.exports = api; else root.BW = Object.assign(root.BW || {}, api);
})(typeof self !== 'undefined' ? self : this, function (B) {
  'use strict';
  const has = (v) => v !== null && v !== undefined && v !== '' && v !== false && !(Array.isArray(v) && v.length === 0);
  const yes = (b) => (b === true ? 'Yes' : null);
  const list = (a) => (Array.isArray(a) && a.length ? a.join(', ') : null);
  const unit = (n, u) => (typeof n === 'number' ? `${n} ${u}` : null);
  const FRACTIONS = { 0.125: '1/8', 0.25: '1/4', 0.5: '1/2' };
  const crLabel = (cr) => (cr === null || cr === undefined ? '?' : FRACTIONS[cr] || String(cr));
  function abilityLabel(score) {
    if (typeof score !== 'number') return null;
    const m = Math.floor((score - 10) / 2);
    return `${score} (${m >= 0 ? '+' : ''}${m})`;
  }
  const levelLabel = (l) => (l === 0 ? 'Cantrip' : typeof l === 'number' ? String(l) : null);

  const KINDS = {
    spells: {
      tag: (f) => [f.Level === 0 ? 'Cantrip' : typeof f.Level === 'number' ? `Level ${f.Level}` : '', f.School, f.Edition].filter(Boolean).join(' · '),
      stats: (f) => [['Level', levelLabel(f.Level)], ['School', f.School], ['Casting time', f['Casting Time']], ['Range', f.Range],
        ['Components', f.Components], ['Duration', f.Duration], ['Concentration', yes(f.Concentration)], ['Ritual', yes(f.Ritual)],
        ['Classes', list(f['Classes (source)'])], ['Edition', f.Edition], ['Source', f.Source], ['Preferred source', f['Preferred Source']],
        ['Match status', f['Match Status']], ['Homebrew', f.Homebrew]],
      facets: (f) => ({ level: typeof f.Level === 'number' ? f.Level : null, classes: f['Classes (source)'] || [] }),
    },
    items: {
      tag: (f) => [f.Category, f.Rarity].filter(Boolean).join(' · '),
      stats: (f) => [['Category', f.Category], ['Magic', yes(f.Magic)], ['Rarity', f.Rarity], ['Attunement', yes(f.Attunement)],
        ['Cost', unit(f['Cost (gp)'], 'gp')], ['Weight', unit(f['Weight (lb)'], 'lb')], ['Damage', f.Damage],
        ['Damage type', f['Damage Type']], ['AC', f.AC], ['Properties', f.Properties]],
      facets: (f) => ({ category: f.Category ?? null, magic: f.Magic === true, rarity: f.Rarity ?? null }),
    },
    bestiary: {
      tag: (f) => [`CR ${crLabel(f.CR)}`, f.Type].filter(Boolean).join(' · '),
      stats: (f) => [['Size', f.Size], ['Type', f.Type], ['Alignment', f.Alignment], ['AC', f.AC], ['HP', f.HP], ['Speed', f.Speed],
        ['STR', abilityLabel(f.STR)], ['DEX', abilityLabel(f.DEX)], ['CON', abilityLabel(f.CON)], ['INT', abilityLabel(f.INT)],
        ['WIS', abilityLabel(f.WIS)], ['CHA', abilityLabel(f.CHA)], ['CR', typeof f.CR === 'number' ? crLabel(f.CR) : null], ['XP', f.XP]],
      facets: (f) => ({ cr: typeof f.CR === 'number' ? f.CR : null, type: f.Type ?? null }),
    },
  };

  function toRuleEntry(kind, row) {
    const k = KINDS[kind];
    if (!k) throw new Error(`Unknown rules kind: ${kind}`);
    const f = row.f;
    const name = f.Name || '(unnamed)';
    const tag = k.tag(f);
    const stats = k.stats(f).filter(([, v]) => has(v)).map(([l, v]) => [l, String(v)]);
    return { id: row.id, url: row.url, kind, name, lastEdited: row.lastEdited, tag, stats, facets: k.facets(f),
      key: B.textKey([name, tag].concat(stats.map((s) => s[1])).join(' ')), body: null };
  }

  const isSet = (v) => v !== undefined && v !== null && v !== '';

  function filterRules(entries, kind, st) {
    st = st || {};
    const words = B.textKey(st.q || '').split(' ').filter(Boolean);
    return entries.filter((e) => {
      if (!words.every((w) => e.key.includes(w))) return false;
      const x = e.facets;
      if (kind === 'spells') {
        if (isSet(st.level) && x.level !== Number(st.level)) return false;
        if (isSet(st.cls) && !x.classes.includes(st.cls)) return false;
      }
      if (kind === 'items') {
        if (isSet(st.category) && x.category !== st.category) return false;
        if (isSet(st.rarity) && x.rarity !== st.rarity) return false;
        if (isSet(st.magic) && x.magic !== (st.magic === 'yes')) return false;
      }
      if (kind === 'bestiary') {
        if (isSet(st.type) && x.type !== st.type) return false;
        if (isSet(st.crMax) && !(x.cr !== null && x.cr <= Number(st.crMax))) return false;
      }
      return true;
    });
  }

  function filterOptions(entries, facet) {
    const vals = new Set();
    for (const e of entries) {
      const v = e.facets[facet];
      for (const x of Array.isArray(v) ? v : [v]) if (isSet(x)) vals.add(x);
    }
    return [...vals].sort((a, b) => (typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b))));
  }

  // Copy text from a previous build when the page is unchanged. Returns how many were reused.
  function reuseBodies(entries, previous) {
    if (!previous || !previous.kinds) return 0;
    const old = new Map();
    for (const k of Object.values(previous.kinds)) for (const e of k.entries || []) if (e.body) old.set(e.id, e);
    let n = 0;
    for (const e of entries) {
      const o = old.get(e.id);
      if (o && o.lastEdited === e.lastEdited) { e.body = o.body; n++; }
    }
    return n;
  }

  return { toRuleEntry, filterRules, filterOptions, reuseBodies, crLabel, abilityLabel };
});
