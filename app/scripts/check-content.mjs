// Validates content/ (schemas, references, doors, spines, tables, stat lines) and prints a report.
// node scripts/check-content.mjs [--quiet] [--party 2x6]
// Exits 1 if anything fails; warnings alone pass.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkContent } from '../src/lib/content/checks.js';
import { loadContent } from '../src/lib/content/load.js';
import { parseOutline } from '../src/lib/outline.js';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = process.env.BW_CONTENT_DIR || join(app, '..', 'content');
const args = process.argv.slice(2);
const quiet = args.includes('--quiet');
const partyArg = args[args.indexOf('--party') + 1];
const party = args.includes('--party') && /^\d+x\d+$/.test(partyArg)
  ? { size: Number(partyArg.split('x')[0]), level: Number(partyArg.split('x')[1]) } : undefined;

export function run() {
  const content = loadContent(root);
  const errors = [...content.errors];
  const result = errors.length ? { errors: [], warnings: [], report: [] } : checkContent(content, { party });
  errors.push(...result.errors);

  // HM facts mirror the plot outline the discovery tracker reads.
  const outline = parseOutline(readFileSync(join(app, 'outline', 'active.md'), 'utf8'));
  if (outline.ok) {
    const want = outline.outline.layers.flatMap((l) => l.discoveries.map((d) => d.id)).join(' ');
    const have = content.byType.fact.filter((f) => f.id.startsWith('HM-')).map((f) => f.id).join(' ');
    if (want !== have) errors.push(`story/facts.json: HM facts (${have || 'none'}) differ from app/outline/active.md (${want})`);
  }
  return { content, errors, warnings: result.warnings, report: result.report };
}

const { content, errors, warnings, report } = run();
const records = [...content.index.values()];
console.log(`content: ${content.files.length} files, ${records.length} records (${Object.entries(content.byType).map(([t, l]) => `${l.length} ${t}`).join(', ')})`);
if (!quiet) for (const line of report) console.log(`  ${line}`);
for (const w of warnings) console.log(`warning: ${w}`);
for (const e of errors) console.log(`ERROR: ${e}`);
console.log(errors.length ? `check-content failed: ${errors.length} error(s)` : `check-content passed${warnings.length ? ` with ${warnings.length} warning(s)` : ''}`);
process.exitCode = errors.length ? 1 : 0;
