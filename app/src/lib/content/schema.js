// A small JSON Schema validator for the content files: only the keywords content/schema/ uses.
// The app has no runtime dependencies beyond SvelteKit, so this replaces a library. A schema that
// uses a keyword this file does not know is an error, so nothing can pass unchecked by accident.

const ANNOTATIONS = new Set(['$schema', '$id', '$defs', '$comment', 'title', 'description', 'examples', 'default']);
const KEYWORDS = new Set([
  'type', 'enum', 'const', 'pattern', 'minLength', 'maxLength', 'minimum', 'maximum',
  'properties', 'required', 'additionalProperties', 'items', 'minItems', 'maxItems', 'uniqueItems',
  '$ref', 'anyOf', 'oneOf', 'allOf',
]);

const typeOf = (v) => {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  if (typeof v === 'number') return Number.isInteger(v) ? 'integer' : 'number';
  return typeof v;
};
const fits = (actual, wanted) => actual === wanted || (wanted === 'number' && actual === 'integer');
const show = (v) => (typeof v === 'string' ? JSON.stringify(v.length > 40 ? `${v.slice(0, 40)}…` : v) : JSON.stringify(v));
const pathOf = (parts) => parts.reduce((s, p) => (typeof p === 'number' ? `${s}[${p}]` : s ? `${s}.${p}` : p), '') || '(top)';

// schemas: { 'place.json': {...}, 'common.json': {...} }
export function createValidator(schemas) {
  const patterns = new Map();
  const regex = (p) => { if (!patterns.has(p)) patterns.set(p, new RegExp(p, 'u')); return patterns.get(p); };

  function resolve(ref, base) {
    const [file, pointer = ''] = ref.split('#');
    const name = file || base;
    let node = schemas[name];
    if (!node) throw new Error(`Schema ${name} (from $ref ${ref}) is not loaded.`);
    for (const key of pointer.split('/').filter(Boolean)) {
      node = node?.[key.replace(/~1/g, '/').replace(/~0/g, '~')];
      if (node === undefined) throw new Error(`$ref ${ref} points at nothing.`);
    }
    return { node, base: name };
  }

  function check(schema, value, path, base, errors) {
    if (schema === true) return;
    if (schema === false) { errors.push(`${pathOf(path)}: is not allowed here`); return; }
    for (const key of Object.keys(schema)) {
      if (!KEYWORDS.has(key) && !ANNOTATIONS.has(key)) throw new Error(`Schema ${base} uses "${key}", which the validator does not support.`);
    }
    const at = pathOf(path);
    const t = typeOf(value);

    if (schema.$ref) {
      const r = resolve(schema.$ref, base);
      check(r.node, value, path, r.base, errors);
    }
    if (schema.type) {
      const types = [].concat(schema.type);
      if (!types.some((w) => fits(t, w))) { errors.push(`${at}: should be ${types.join(' or ')}, not ${t}`); return; }
    }
    if ('const' in schema && JSON.stringify(value) !== JSON.stringify(schema.const)) errors.push(`${at}: must be ${show(schema.const)}`);
    if (schema.enum && !schema.enum.some((e) => JSON.stringify(e) === JSON.stringify(value))) {
      errors.push(`${at}: ${show(value)} is not one of ${schema.enum.map(show).join(', ')}`);
    }
    if (t === 'string') {
      if (schema.minLength !== undefined && value.length < schema.minLength) errors.push(`${at}: is empty or too short`);
      if (schema.maxLength !== undefined && value.length > schema.maxLength) errors.push(`${at}: is longer than ${schema.maxLength} characters`);
      if (schema.pattern && !regex(schema.pattern).test(value)) errors.push(`${at}: ${show(value)} does not match ${schema.pattern}`);
    }
    if (t === 'integer' || t === 'number') {
      if (schema.minimum !== undefined && value < schema.minimum) errors.push(`${at}: ${value} is below ${schema.minimum}`);
      if (schema.maximum !== undefined && value > schema.maximum) errors.push(`${at}: ${value} is above ${schema.maximum}`);
    }
    if (t === 'array') {
      if (schema.minItems !== undefined && value.length < schema.minItems) errors.push(`${at}: needs at least ${schema.minItems} item(s)`);
      if (schema.maxItems !== undefined && value.length > schema.maxItems) errors.push(`${at}: has more than ${schema.maxItems} item(s)`);
      if (schema.uniqueItems) {
        const seen = new Set();
        value.forEach((v, i) => { const k = JSON.stringify(v); if (seen.has(k)) errors.push(`${at}[${i}]: repeats an earlier item`); seen.add(k); });
      }
      if (schema.items !== undefined) value.forEach((v, i) => check(schema.items, v, [...path, i], base, errors));
    }
    if (t === 'object') {
      for (const key of schema.required || []) if (!(key in value)) errors.push(`${at}: is missing "${key}"`);
      const props = schema.properties || {};
      for (const [key, v] of Object.entries(value)) {
        if (key in props) check(props[key], v, [...path, key], base, errors);
        else if (schema.additionalProperties === false) errors.push(`${at}: has unknown field "${key}"`);
        else if (typeof schema.additionalProperties === 'object') check(schema.additionalProperties, v, [...path, key], base, errors);
      }
    }
    if (schema.allOf) for (const s of schema.allOf) check(s, value, path, base, errors);
    if (schema.anyOf || schema.oneOf) {
      const options = schema.anyOf || schema.oneOf;
      const results = options.map((s) => { const e = []; check(s, value, path, base, e); return e; });
      const passing = results.filter((e) => e.length === 0).length;
      if (passing === 0) {
        const best = results.reduce((a, b) => (b.length < a.length ? b : a));
        errors.push(`${at}: matches none of the allowed shapes (closest: ${best[0]})`);
      } else if (schema.oneOf && passing > 1) errors.push(`${at}: matches more than one allowed shape`);
    }
  }

  return function validate(schemaName, value) {
    if (!schemas[schemaName]) throw new Error(`Schema ${schemaName} is not loaded.`);
    const errors = [];
    check(schemas[schemaName], value, [], schemaName, errors);
    return errors;
  };
}
