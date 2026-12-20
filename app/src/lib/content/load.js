// Reads content/ (JSON files linked to Notion by ID), validates each file against its schema and
// indexes every record by ID. Cross-file checks live in checks.js.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { createValidator } from './schema.js';

export const TYPES = Object.freeze({
  places: 'place', people: 'person', statlines: 'statline', encounters: 'encounter',
  facts: 'fact', quests: 'quest', tables: 'table', items: 'item',
});

function walk(dir) {
  return readdirSync(dir).sort().flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return walk(path);
    return name.endsWith('.json') ? [path] : [];
  });
}

export function loadSchemas(dir) {
  const schemas = {};
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.json'))) {
    schemas[name] = JSON.parse(readFileSync(join(dir, name), 'utf8'));
  }
  return schemas;
}

// Returns { files, index, byType, chassis, errors }. errors are strings naming file and field.
// options.samples: also load content/samples/ (check-content does; the app will not).
export function loadContent(root, { samples = true } = {}) {
  const errors = [];
  const validate = createValidator(loadSchemas(join(root, 'schema')));
  const files = [];
  const index = new Map();
  const byType = Object.fromEntries(Object.values(TYPES).map((t) => [t, []]));
  const chassis = new Map();

  for (const path of walk(root)) {
    const rel = relative(root, path).split(sep).join('/');
    if (rel.startsWith('schema/')) continue;
    const sample = rel.startsWith('samples/');
    if (sample && !samples) continue;
    let data;
    try {
      data = JSON.parse(readFileSync(path, 'utf8'));
    } catch (e) {
      errors.push(`${rel}: is not valid JSON (${e.message})`);
      continue;
    }
    const problems = validate('file.json', data);
    if (problems.length) { errors.push(...problems.map((p) => `${rel}: ${p}`)); continue; }
    if (sample !== (data.meta.status === 'sample')) {
      errors.push(`${rel}: files in samples/ have status "sample", and only they do`);
    }
    files.push({ path: rel, meta: data.meta, sample });
    for (const c of data.chassis || []) {
      if (chassis.has(c.id)) errors.push(`${rel}: chassis "${c.id}" is defined twice`);
      chassis.set(c.id, c);
    }
    for (const [key, type] of Object.entries(TYPES)) {
      for (const record of data[key] || []) {
        if (index.has(record.id)) {
          errors.push(`${rel}: ${record.id} is already used in ${index.get(record.id).file}`);
          continue;
        }
        const entry = { id: record.id, type, record, file: rel, sample };
        index.set(record.id, entry);
        byType[type].push(entry);
      }
    }
  }
  return { files, index, byType, chassis, errors };
}
