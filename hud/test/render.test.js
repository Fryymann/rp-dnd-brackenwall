'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../lib/render.js');
const { node, h2, p } = require('./helpers.js');

test('escapes text', () => {
  assert.equal(R.renderBlocks([p('<script>alert(1)</script> & "x"')]),
    '<p>&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;x&quot;</p>');
});

test('keeps http links and drops other schemes', () => {
  assert.equal(R.renderRich([{ text: 'map', href: 'https://app.notion.com/p/abc' }]),
    '<a href="https://app.notion.com/p/abc" target="_blank" rel="noopener">map</a>');
  assert.equal(R.renderRich([{ text: 'bad', href: 'javascript:alert(1)' }]), 'bad');
});

test('applies bold and italic', () => {
  assert.equal(R.renderRich([{ text: 'Voss', b: true, i: true }]), '<em><strong>Voss</strong></em>');
});

test('groups consecutive list items into one list', () => {
  assert.equal(R.renderBlocks([node('bulleted_list_item', 'a'), node('bulleted_list_item', 'b'), node('numbered_list_item', 'c')]),
    '<ul><li>a</li><li>b</li></ul><ol><li>c</li></ol>');
});

test('renders a table with a header row', () => {
  const t = node('table', '', [
    node('table_row', '', [], { cells: [[{ text: 'Name' }]] }),
    node('table_row', '', [], { cells: [[{ text: 'Voss' }]] }),
  ], { header: true });
  assert.equal(R.renderBlocks([t]), '<table><tr><th>Name</th></tr><tr><td>Voss</td></tr></table>');
});

test('toggle becomes details', () => {
  assert.equal(R.renderBlocks([node('toggle', 'More', [p('x')])]), '<details><summary>More</summary><p>x</p></details>');
});

test('headings shift down two levels inside panels', () => {
  assert.equal(R.renderBlocks([h2('Stats')]), '<h4>Stats</h4>');
});

test('unknown block types show a visible placeholder', () => {
  assert.match(R.renderBlocks([node('synced_block', '')]), /Not shown: synced_block/);
});

test('empty paragraphs render nothing', () => {
  assert.equal(R.renderBlocks([node('paragraph', '')]), '');
});
