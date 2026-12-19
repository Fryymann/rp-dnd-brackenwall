import test from 'node:test';
import assert from 'node:assert/strict';
import { createValidator } from '../src/lib/content/schema.js';

const schemas = {
  'common.json': { $defs: { id: { type: 'string', pattern: '^[A-Z]+$' } } },
  'thing.json': {
    type: 'object', additionalProperties: false, required: ['id'],
    properties: {
      id: { $ref: 'common.json#/$defs/id' },
      n: { type: 'integer', minimum: 1, maximum: 3 },
      tags: { type: 'array', items: { enum: ['a', 'b'] }, uniqueItems: true, maxItems: 2 },
      either: { oneOf: [{ type: 'integer' }, { type: 'string', pattern: '^x' }] },
      flag: { const: true },
    },
  },
};
const validate = createValidator(schemas);

test('a good record passes', () => {
  assert.deepEqual(validate('thing.json', { id: 'AB', n: 2, tags: ['a'], either: 'xy', flag: true }), []);
});

test('each kind of problem is named with its path', () => {
  const errs = validate('thing.json', { id: 'ab', n: 5, tags: ['a', 'a', 'c'], either: 'y', flag: false, extra: 1 }).join('\n');
  assert.match(errs, /id: "ab" does not match/);
  assert.match(errs, /n: 5 is above 3/);
  assert.match(errs, /tags: has more than 2/);
  assert.match(errs, /tags\[1\]: repeats/);
  assert.match(errs, /tags\[2\]: "c" is not one of/);
  assert.match(errs, /either: matches none/);
  assert.match(errs, /flag: must be true/);
  assert.match(errs, /unknown field "extra"/);
  assert.match(validate('thing.json', {}).join(), /missing "id"/);
  assert.match(validate('thing.json', { id: 'A', n: 1.5 }).join(), /n: should be integer, not number/);
});

test('a schema with a keyword the validator does not know is refused, not skipped', () => {
  const v = createValidator({ 'x.json': { type: 'string', format: 'email' } });
  assert.throws(() => v('x.json', 'a'), /"format".*does not support/);
});

test('a broken $ref is an error, not a pass', () => {
  const v = createValidator({ 'x.json': { $ref: 'common.json#/$defs/missing' }, 'common.json': { $defs: {} } });
  assert.throws(() => v('x.json', 'a'), /points at nothing/);
});
