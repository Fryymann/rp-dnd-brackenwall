// Milestone 6: the prep brief, generated from a crawl's records.
import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { loadContent } from '../src/lib/content/load.js';
import { briefOf } from '../src/lib/server/brief.js';

const root = join(import.meta.dirname, '../../content');
const content = loadContent(root, { samples: true });
const party = { size: 2, level: 6 };
const b = briefOf(content, 'SM', party);

test('the brief reads the crawl: situation, counts, guide, status', () => {
  assert.equal(b.crawl.id, 'SM');
  assert.equal(b.situation, 'A made-up two-floor crawl that shows every field the format has. Not canon; never loaded at the table.');
  assert.deepEqual(b.counts, { rooms: 10, fights: 3, floors: 2 });
  assert.equal(b.guide.name, 'Edge');
  assert.equal(b.status, 'sample');
  assert.equal(b.draft, true, 'only approved content prints without the warning');
  assert.equal(briefOf(content, 'SM-F1', party), null, 'a floor is not a crawl');
  assert.equal(briefOf(content, 'NOPE', party), null);
});

test('the way down: a spine from each entrance to the goal, and the rests', () => {
  assert.deepEqual(b.spines.map((s) => [s.from, s.rooms]), [['Mill floor', 8], ['Millrace tunnel', 7]]);
  assert.equal(b.spines[0].path.at(-1), 'SM-F2-R09');
  assert.deepEqual(b.rests, ['Dry nook, floor 2']);
});

test('who is here leaves out the climax, the wanderers and the guide', () => {
  const names = b.who.map((w) => w.name);
  assert.deepEqual(names, ['Card game', 'Haulers at work', 'Old Ash the miller']);
  assert.ok(b.who[0].xp > 0 && b.who[0].band);
  assert.equal(b.who[2].line, 'Wants to be untied before the water rises.');
});

test('the climax: room, encounter with XP for the party, other ways', () => {
  assert.equal(b.climax.room, 'Holding cell');
  assert.equal(b.climax.floor, 2);
  assert.equal(b.climax.encounter.who, 'Sergeant, Bruiser × 2, Hedge caster');
  assert.ok(b.climax.encounter.xp > 0);
  assert.deepEqual(b.climax.ways, ['Bluff them as relief guards']);
});

test('learned, prizes, danger, spotlights and stalls come from the records', () => {
  assert.deepEqual(b.learned, [{ id: 'LF-SM-01', text: 'The captives are kept alive on purpose: three, water twice a day.', supports: ['HM-06'] }]);
  assert.equal(b.prizes.coin, 40, 'coin counts only coin items');
  assert.deepEqual(b.prizes.items, [], 'clues are not prizes');
  assert.deepEqual(b.prizes.keepsakes, ['Miller’s bell']);
  assert.deepEqual(b.prizes.tables, ['Encounter loot (sample)']);
  assert.ok(b.danger.includes('Trap: Lime pit (Tally vault), DC 14 DEX, 2d6 acid.'));
  assert.ok(b.danger.some((d) => d.startsWith('Wanderers on 3d6, every 6 dungeon rounds')));
  const doors = b.danger.find((d) => d.startsWith('Doors:'));
  assert.match(doors, /locked DC 13 Grain store–Sluice room \(key: Iron key on a tag\)/);
  assert.equal(doors.match(/Grain store/g).length, 1, 'each door once, not once per side');
  assert.deepEqual(Object.keys(b.spotlights).sort(), ['Barklar', 'Merriweather']);
  assert.equal(b.spotlights.Barklar.length, 2, 'from a room and an encounter');
  assert.ok(b.stalls.length <= 5);
  assert.ok(b.stalls.some((s) => s.at === 'Mill floor' && s.text.includes('swept ash')));
});

test('nothing is written twice by hand: editing a record changes the brief', () => {
  const c2 = loadContent(root, { samples: true });
  const goal = c2.index.get('SM-F2-R09').record;
  goal.what = 'Three captives in a cell that floods.';
  assert.equal(briefOf(c2, 'SM', party).climax.what, 'Three captives in a cell that floods.');
});

test('Carters\u2019 Hall: the climax is the vault behind the guardian, captives listed there', () => {
  const real = loadContent(root, { samples: false });
  const ch = briefOf(real, 'CH', party);
  assert.equal(ch.draft, true);
  assert.deepEqual(ch.spines.map((s) => s.rooms), [7, 8]);
  assert.equal(ch.climax.room, 'Captives\u2019 vault');
  assert.equal(ch.climax.guardRoom, 'Waystone cave');
  assert.equal(ch.climax.encounter.name, 'Ansel at the Waystone');
  assert.deepEqual(ch.climax.people, ['Pim Coaker', 'Tobin Reed', 'Wil Venn']);
  assert.ok(!ch.who.some((w) => w.name === 'Pim Coaker'), 'captives are not under Who is here');
  assert.equal(ch.who.filter((w) => w.xp).length, 4, 'four fights before the climax');
  assert.deepEqual(ch.rests, ['Chapel of the Rest, floor 2']);
  assert.equal(ch.prizes.coin + ch.prizes.valuables, 325, 'about 300 gp of treasure');
  assert.equal(ch.learned.length, 6);
  assert.equal(ch.lore.length, 3);
});
