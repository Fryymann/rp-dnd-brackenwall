import { getCore } from '#lib/server/core.js';
import { json } from '#lib/server/http.js';

// Open, for the install check: whether the app is up and its content loaded. No campaign data.
export function GET() {
  const report = getCore().contentReport();
  return json({ ok: true, contentErrors: report.errors.length, records: report.records ?? 0, hasDm: getCore().auth.hasDm() });
}
