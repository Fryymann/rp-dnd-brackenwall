'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../lib/blocks.js');
const { node, h2, h3, p } = require('./helpers.js');

test('normalizeBlock keeps text, annotations and links', () => {
  const n = B.normalizeBlock({ id: 'x', type: 'paragraph', has_children: false,
    paragraph: { rich_text: [{ plain_text: 'Voss', annotations: { bold: true }, href: 'https://example.com' }] } });
  assert.equal(n.type, 'paragraph');
  assert.deepEqual(n.rich, [{ text: 'Voss', b: true, i: false, s: false, u: false, c: false, href: 'https://example.com' }]);
  assert.deepEqual(n.children, []);
});

test('normalizeBlock reads table rows, to-dos and sub-page titles', () => {
  const row = B.normalizeBlock({ id: 'r', type: 'table_row', table_row: { cells: [[{ plain_text: 'a' }], [{ plain_text: 'b' }]] } });
  assert.deepEqual(row.cells.map((c) => c[0].text), ['a', 'b']);
  assert.equal(B.normalizeBlock({ id: 't', type: 'to_do', to_do: { rich_text: [], checked: true } }).checked, true);
  assert.equal(B.normalizeBlock({ id: 'c', type: 'child_page', child_page: { title: 'Story' } }).title, 'Story');
});

const page = [
  h2('CURRENT PLAYED STATE — resume'), p('intro'),
  h3('What happened — Agnes'), p('one'),
  h3('Ian’s premise'), p('two'),
  h2('ORIGINAL PREP'), p('old'),
];

test('sliceSection returns blocks up to the next heading of the same or higher level', () => {
  const s = B.sliceSection(page, 'current played state');
  assert.equal(s.title, 'CURRENT PLAYED STATE — resume');
  assert.deepEqual(s.blocks.map(B.plainText), ['intro', 'What happened — Agnes', 'one', 'Ian’s premise', 'two']);
});

test('sliceSection stops a sub-heading at its sibling', () => {
  assert.deepEqual(B.sliceSection(page, 'What happened').blocks.map(B.plainText), ['one']);
});

test('sliceSection treats straight and curly apostrophes alike', () => {
  assert.deepEqual(B.sliceSection(page, "Ian's premise").blocks.map(B.plainText), ['two']);
});

test('sliceSection returns null when the heading is missing', () => {
  assert.equal(B.sliceSection(page, 'Nope'), null);
});

test('sliceSection includes a toggle heading’s own children first', () => {
  const s = B.sliceSection([h2('Cast', [p('inside')]), p('after')], 'Cast');
  assert.deepEqual(s.blocks.map(B.plainText), ['inside', 'after']);
});

test('splitSections makes one section per heading at the level', () => {
  const s = B.splitSections([p('lead'), h2('Aldren Voss'), p('mayor'), h3('Stats'), p('ac'), h2('Osric Fen'), p('hermit')], 2);
  assert.deepEqual(s.map((x) => x.title), ['Aldren Voss', 'Osric Fen']);
  assert.deepEqual(s[0].blocks.map(B.plainText), ['mayor', 'Stats', 'ac']);
});

test('plainText walks children and table cells', () => {
  const t = node('table', '', [node('table_row', '', [], { cells: [[{ text: 'x' }], [{ text: 'y' }]] })]);
  assert.equal(B.plainText(t), 'x y');
});

test('pageUrl strips dashes', () => {
  assert.equal(B.pageUrl('426fe8ec-ae8f-81b8-a5b1-c33e9dcae8eb'), 'https://app.notion.com/p/426fe8ecae8f81b8a5b1c33e9dcae8eb');
});
