import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseOutline } from '../src/lib/outline.js';

const GOOD = `# Plot
## Active plot outline — keep this at the table
<b>DM only.</b> Intro text.
### [HM-L1] First layer
1. [HM-01] **Abduction:** Saw it happen.
2. [HM-02] **Witness:** Named him.
   Second line of detail.
<b>Run the clues loosely.</b> Not a discovery.
### Festival finale
- **Before the bell:** ignored.
## Ian's premise
- [HM-99] **Outside:** ignored.
`;
const ids = (o) => o.layers.map((l) => [l.id, l.discoveries.map((d) => d.id)]);
const problems = (t) => { const r = parseOutline(t); assert.equal(r.ok, false); return r.problems.join('\n'); };

test('reads only layers and discoveries from the section', () => {
  const r = parseOutline(GOOD);
  assert.equal(r.ok, true);
  assert.equal(r.outline.title, 'Plot');
  assert.deepEqual(ids(r.outline), [['HM-L1', ['HM-01', 'HM-02']]]);
  assert.deepEqual(r.outline.layers[0].discoveries[1], { id: 'HM-02', label: 'Witness', detail: 'Named him. Second line of detail.' });
});

test('accepts a section pasted from Notion', () => {
  const pasted = '\uFEFF' + GOOD.replaceAll('[HM-', '\\[HM-').replace(/(HM-L?\d+)\]/g, '$1\\]')
    .replace('**Abduction:**', '<b>Abduction:</b>').replace('1. ', '- ').replaceAll('\n', '\r\n');
  assert.deepEqual(parseOutline(pasted), parseOutline(GOOD));
});

test('names each problem', () => {
  assert.match(problems(GOOD.replace('[HM-02]', '[HM-01]')), /HM-01.*more than once/);
  assert.match(problems(GOOD.replace('[HM-02] ', '')), /HM-L1.*no ID.*Witness/);
  assert.match(problems(GOOD.replace('**Abduction:**', 'Abduction:')), /HM-01.*no bold label/);
  assert.match(problems('# Plot\nnothing here'), /no "Active plot outline" section/i);
  assert.match(problems('## Active plot outline\ntext only'), /no layers/i);
});

test('an indented discovery is reported, not folded into the one above', () => {
  const indented = GOOD.replace('### Festival finale', '   - [HM-10] **Cart:** Returned.\n### Festival finale');
  assert.match(problems(indented), /HM-10.*indented/);
});

test('a layer heading that lost its ID does not silently drop its discoveries', () => {
  const two = GOOD.replace('### Festival finale', '### Second layer\n1. [HM-03] **Cart:** Returned.\n### Festival finale');
  assert.match(problems(two), /HM-03.*not under a layer/);
});

test('the committed outline parses', () => {
  const r = parseOutline(readFileSync(new URL('../outline/active.md', import.meta.url), 'utf8'));
  assert.equal(r.ok, true, r.problems?.join('\n'));
});
