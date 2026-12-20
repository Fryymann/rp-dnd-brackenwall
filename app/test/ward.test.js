// The East Ward slice: building cards with hours, keepers and atlas addresses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadContent } from '../src/lib/content/load.js';
import { isOpen, hoursLabel } from '../src/lib/clock.js';

const root = join(import.meta.dirname, '../..');
const content = loadContent(join(root, 'content'), { samples: false });
const atlas = JSON.parse(readFileSync(join(root, 'assets/DM-Only/A-v4-street-atlas.coords.json'), 'utf8'));
const atlasIds = new Set(JSON.stringify(atlas).match(/BW-[A-Z0-9-]+/g));
const ward = content.byType.place.map((e) => e.record).filter((p) => p.parent === 'EW');

test('open and closed by the campaign clock', () => {
  const shop = { open: '08:00', close: '18:00' };
  assert.equal(isOpen(shop, 7 * 60 + 59), false);
  assert.equal(isOpen(shop, 8 * 60), true);
  assert.equal(isOpen(shop, 18 * 60), false);
  assert.equal(isOpen(shop, 1440 * 3 + 12 * 60), true, 'any day');
  assert.equal(isOpen({ open: '00:00', close: '24:00' }, 3 * 60), true);
  assert.equal(isOpen({ open: '20:00', close: '02:00' }, 60), true, 'past midnight');
  assert.equal(isOpen({ open: '20:00', close: '02:00' }, 12 * 60), false);
  assert.equal(isOpen(null, 0), null, 'a home has no hours');
  assert.equal(hoursLabel(shop), '8 am to 6 pm');
  assert.equal(hoursLabel({ open: '00:00', close: '24:00' }), 'always open');
});

test('the slice the pilot walks through, every building on the atlas', () => {
  const ids = ward.map((p) => p.id).sort();
  for (const id of ['BW-N56-06', 'BW-N39-L01', 'BW-N40-02', 'BW-N57-11', 'BW-N27-10', 'BW-N37-08', 'BW-N37-06', 'BW-N50-01', 'BW-N38-12', 'BW-N36-10', 'BW-N36-01']) assert.ok(ids.includes(id), id);
  for (const p of ward.filter((x) => x.kind !== 'street')) {
    assert.ok(atlasIds.has(p.id), `${p.id} is on Map A v4`);
    assert.equal(p.shape.atlas, p.id);
    if (p.kind === 'building') assert.ok(p.hours, `${p.name} has hours`);
  }
});

test('keepers, and Tamsin carries the hall\u2019s song', () => {
  const at = (id) => content.byType.person.map((e) => e.record).filter((p) => p.place === id).map((p) => p.name);
  assert.deepEqual(at('BW-N56-06'), ['Sergeant Oren Pell']);
  assert.deepEqual(at('BW-N39-L01'), ['Mara Venn']);
  assert.deepEqual(at('BW-N40-02'), ['Tamsin Pike']);
  const fact = content.index.get('LF-CH-08').record;
  assert.ok(fact.carriers.includes('P-TAMSIN-PIKE') && fact.carriers.length === 3);
  assert.ok(content.index.get('EW').record.links.includes('CH'));
});

test('The Honest Hem: Jeremy Plinvin, three racks, five magic cloaks and boots (Ian, Dec 19)', () => {
  const hem = content.index.get('BW-N37-09').record;
  assert.equal(hem.name, 'The Honest Hem');
  assert.equal(hem.status, 'approved');
  assert.deepEqual(hem.people, ['P-JEREMY-PLINVIN']);
  assert.equal(content.index.get('P-JEREMY-PLINVIN').record.name, 'Jeremy Plinvin');
  assert.ok(!JSON.stringify([hem, content.index.get('P-JEREMY-PLINVIN').record]).includes('Niko'), 'renamed throughout');
  const sale = content.byType.item.map((e) => e.record).filter((i) => (i.found ?? []).includes('BW-N37-09'));
  assert.deepEqual(sale.map((i) => [i.name, i.value]), [['Cloak of Billowing', 45], ['Cloak of Many Fashions', 65], ['Hearthstitch Cloak', 75], ['Cloak of Elvenkind', 175], ['Boots of the Winterlands', 190]]);
  assert.ok(hem.offers.some((o) => o.includes('Full winter kit, 10 gp')));
});
