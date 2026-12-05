import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BadLocation, FIT, cleanLocation, placesFrom, playerView } from '../src/lib/location.js';
import { openLocation } from '../src/lib/server/location.js';

test('a point is kept only if it is on the map', () => {
  assert.deepEqual(cleanLocation({ x: 0.25, y: 0.5, label: '  Carters’ Hall ' }), { x: 0.25, y: 0.5, label: 'Carters’ Hall' });
  assert.deepEqual(cleanLocation({ x: 0, y: 1 }), { x: 0, y: 1, label: '' });
  assert.equal(cleanLocation({ x: 0.123456, y: 0.5 }).x, 0.1235);
  for (const bad of [null, undefined, 'x', 3, {}, { x: 0.5 }, { x: '0.5', y: 0.5 }, { x: NaN, y: 0.5 }, { x: Infinity, y: 0.5 }, { x: -0.01, y: 0.5 }, { x: 0.5, y: 1.01 }]) {
    assert.equal(cleanLocation(bad), null, JSON.stringify(bad));
  }
  assert.equal(cleanLocation({ x: 0.5, y: 0.5, label: 'a'.repeat(200) }).label.length, 60);
  assert.equal(cleanLocation({ x: 0.5, y: 0.5, label: 7 }).label, '');
});

test('what a player screen gets is only the point and its label', () => {
  const view = playerView({ x: 0.4, y: 0.6, label: 'The quay', secret: 'ritual site', place: 'BW-N31-01', at: 1 });
  assert.deepEqual(view, { party: { x: 0.4, y: 0.6, label: 'The quay' } });
  assert.deepEqual(Object.keys(view.party).sort(), ['label', 'x', 'y']);
  assert.deepEqual(playerView(null), { party: null });
  assert.deepEqual(playerView({ x: 9, y: 9 }), { party: null });
});

test('places come from the atlas, scaled to the picture and sorted by name', () => {
  const atlas = {
    canvas: { width_px: 1000, height_px: 500 },
    anchors: [{ id: 'BW-G01', name: 'Eastern Gate', x: 500, y: 250 }, { id: 'BW-X', name: 'No position' }],
    buildings: [
      { id: 'BW-N04-02', name: 'Library', entrance_px: [100, 50] },
      { id: 'BW-N02-01', name: null, entrance_px: [900, 450] },
      { id: 'BW-N99-01', name: 'No door' },
    ],
  };
  assert.deepEqual(placesFrom(atlas), [
    { id: 'BW-G01', name: 'Eastern Gate', x: 0.5, y: 0.5 },
    { id: 'BW-N04-02', name: 'Library', x: 0.1, y: 0.1 },
    { id: 'BW-N02-01', name: 'Unnamed address', x: 0.9, y: 0.9 },
  ]);
  assert.deepEqual(placesFrom({}), []);
  assert.deepEqual(placesFrom({ canvas: { width_px: 0, height_px: 10 }, anchors: [{ id: 'a', x: 1, y: 1 }] }), []);
});

test('atlas pixels are converted to the illustration with the fitted scale and offset, and kept on the map', () => {
  const atlas = { canvas: { width_px: 1580, height_px: 1060 }, anchors: [
    { id: 'BW-G01', name: 'Eastern Gate', x: 1092.4, y: 407.6 },
    { id: 'BW-B01', name: 'Quay Bridge', x: 460.44, y: 533.4 },
    { id: 'BW-EDGE', name: 'Far corner', x: 5000, y: -400 },
  ] };
  const by = Object.fromEntries(placesFrom(atlas, FIT).map((p) => [p.id, p]));
  // C-Two measured the gate near (1311, 346) and the Quay Bridge near (455, 498) on the 1536 x 1024 picture.
  assert.ok(Math.abs(by['BW-G01'].x * 1536 - 1311) < 40 && Math.abs(by['BW-G01'].y * 1024 - 346) < 40, JSON.stringify(by['BW-G01']));
  assert.ok(Math.abs(by['BW-B01'].x * 1536 - 455) < 40 && Math.abs(by['BW-B01'].y * 1024 - 498) < 40, JSON.stringify(by['BW-B01']));
  assert.deepEqual([by['BW-EDGE'].x, by['BW-EDGE'].y], [1, 0], 'a point outside the picture is held at its edge');
});

test('the real atlas data gives places inside the map', () => {
  const atlas = JSON.parse(readFileSync(new URL('../../assets/DM-Only/A-v4-street-atlas.coords.json', import.meta.url), 'utf8'));
  const places = placesFrom(atlas, FIT);
  assert.ok(places.length > 800, `only ${places.length} places`);
  assert.ok(places.every((p) => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1), 'a place is off the map');
  assert.equal(places.find((p) => p.id === 'BW-N04-02')?.name, 'Brackenwall Public Library');
  assert.ok(places.some((p) => p.id === 'BW-B02' && /Market Bridge/.test(p.name)));
});

test('the marker survives a restart, can be cleared, and bad input changes nothing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bw-loc-'));
  const file = join(dir, 'data', 'party-location.json');
  try {
    const a = openLocation(file);
    assert.equal(a.get(), null);
    a.set({ x: 0.3, y: 0.7, label: 'Quay' });
    assert.deepEqual(openLocation(file).get(), { x: 0.3, y: 0.7, label: 'Quay' });
    assert.throws(() => a.set({ x: 2, y: 0 }), BadLocation);
    assert.deepEqual(a.get(), { x: 0.3, y: 0.7, label: 'Quay' });
    assert.equal(existsSync(`${file}.tmp`), false, 'no temp file is left behind');
    a.clear();
    assert.equal(openLocation(file).get(), null);
    writeFileSync(file, '{ not json');
    assert.equal(openLocation(file).get(), null, 'a damaged file shows no marker');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
