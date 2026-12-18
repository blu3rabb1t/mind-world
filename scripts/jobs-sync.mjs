// Push job tracker rows into the private helper so the workstation's Tracker shows them without importing.
// Usage: JOBS_SYNC_TOKEN=... node scripts/jobs-sync.mjs job-tracker.csv
// The CSV uses the Tracker's own export columns (Company, Role, Type, Location, Pay, Date posted, Date applied,
// Progress, Source, Link, Match, ATS keywords, Description, Notes). Rows merge by link: a row never moves a job
// backwards in Progress and never overwrites notes typed on the site.
import { readFileSync } from 'node:fs';

const COLS = { co: 'company', role: 'role', type: 'type', loc: 'location', pay: 'pay', posted: 'date posted', applied: 'date applied',
  status: 'progress', src: 'source', url: 'link', match: 'match', kw: 'ats keywords', desc: 'description', notes: 'notes' };
function parseCSV(t) {
  const rows = [[]]; let f = '', q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (q) { if (c === '"' && t[i + 1] === '"') { f += '"'; i++ } else if (c === '"') q = false; else f += c; continue; }
    if (c === '"') q = true; else if (c === ',') { rows.at(-1).push(f); f = '' }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; rows.at(-1).push(f); f = ''; rows.push([]) } else f += c; }
  if (f || rows.at(-1).length) rows.at(-1).push(f);
  return rows.filter(r => r.some(Boolean));
}
const [file] = process.argv.slice(2), token = process.env.JOBS_SYNC_TOKEN;
if (!file || !token) { console.error('Usage: JOBS_SYNC_TOKEN=... node scripts/jobs-sync.mjs <tracker.csv>'); process.exit(1); }
const [head, ...body] = parseCSV(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')), H = head.map(h => h.trim().toLowerCase());
const jobs = body.map(r => Object.fromEntries(Object.entries(COLS).map(([k, n]) => [k, r[H.indexOf(n)] ?? ''])));
const helper = JSON.parse(readFileSync(new URL('../data/kitchen-helper.json', import.meta.url), 'utf8')).url.replace(/\/+$/, '');
const res = await fetch(helper + '/jobs-sync', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ jobs }) });
const out = await res.json().catch(() => ({}));
if (!res.ok) { console.error(out.error || res.status); process.exit(1); }
console.log(`Synced ${jobs.length} rows: ${out.added} new, ${out.updated} updated, ${out.total} in the tracker.`);
