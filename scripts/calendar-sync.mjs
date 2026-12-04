// Reads your Google Calendars through their secret iCal addresses and writes data/calendar.json
// with only what the site is allowed to show. Runs in GitHub Actions; the address stays a secret.
//   GCAL_ICS_URL, GCAL_ICS_URL_2..4  secret iCal addresses (Google Calendar > Settings > a calendar > Integrate calendar)
//   GCAL_NAME, GCAL_NAME_2..4         optional names to show instead of each calendar's own name
//   GCAL_MODE     titles (default): event names and times, never places, notes or guests
//                 busy: times only, every event shows as "Busy"
//   GCAL_TZ       time zone the site shows times in (default America/Chicago)
import fs from 'node:fs';

const MODE = process.env.GCAL_MODE === 'busy' ? 'busy' : 'titles', TZ = process.env.GCAL_TZ || 'America/Chicago';
// up to 4 calendars: GCAL_ICS_URL, GCAL_ICS_URL_2, GCAL_ICS_URL_3, GCAL_ICS_URL_4 (each its own colour on the site)
const sources = ['', '_2', '_3', '_4'].map(k => process.env['GCAL_ICS_URL' + k]).map((u, i) => [u, i]).filter(([u]) => u && u.trim());
if (!sources.length) { console.error('GCAL_ICS_URL is not set. Add it as a repository secret.'); process.exit(1); }
for (const [u, i] of sources) if (!/^https:\/\/calendar\.google\.com\/calendar\/ical\//.test(u.trim())) { console.error(`Calendar ${i + 1} should be a secret iCal address from Google Calendar (starts with https://calendar.google.com/calendar/ical/).`); process.exit(1); }
const feeds = [];
for (const [u, i] of sources) {
  const res = await fetch(u.trim());
  if (!res.ok) { console.error(`Google Calendar answered ${res.status} for calendar ${i + 1}. Check that its secret address is current.`); process.exit(1); }
  feeds.push({ i, ics: (await res.text()).replace(/\r?\n[ \t]/g, '') }); // unfold long lines
}

// ---- parsing ----
const DAY = 864e5, now = Date.now(), from = now - 7 * DAY, to = now + 90 * DAY;
const unesc = s => s.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim();
// offset (minutes) of a time zone at a UTC instant
const offset = (tz, ms) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  return (Date.UTC(+p.year, p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - ms) / 6e4; };
const wallToUtc = (y, mo, d, h, mi, s, tz) => { let t = Date.UTC(y, mo, d, h, mi, s); for (let i = 0; i < 2; i++) t = Date.UTC(y, mo, d, h, mi, s) - offset(tz, t) * 6e4; return t; };
function parseDate(prop) { // prop = {params, value}
  const v = prop.value, m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/); if (!m) return null;
  const [, y, mo, d, h, mi, s, z] = m;
  if (h === undefined) return { allDay: true, ms: Date.UTC(+y, mo - 1, +d) };
  if (z) return { allDay: false, ms: Date.UTC(+y, mo - 1, +d, +h, +mi, +s) };
  return { allDay: false, ms: wallToUtc(+y, mo - 1, +d, +h, +mi, +s, prop.params.TZID || TZ) };
}
const events = [], calendars = [];
for (const { i: ci, ics } of feeds) {
const nm = ics.match(/^X-WR-CALNAME:(.*)$/m);
const own = (nm ? unesc(nm[1]) : '').replace(/\S+@\S+/g, '').trim(); // never publish an email address (Google names your main calendar after it)
calendars.push({ id: ci, name: (process.env[`GCAL_NAME${ci ? '_' + (ci + 1) : ''}`] || own || (ci ? `Calendar ${ci + 1}` : 'My calendar')).slice(0, 40) });
for (const block of ics.split('BEGIN:VEVENT').slice(1)) {
  const body = block.split('END:VEVENT')[0], props = {};
  for (const line of body.split(/\r?\n/)) {
    const m = line.match(/^([A-Z-]+)((?:;[^:]*)?):(.*)$/); if (!m) continue;
    const params = Object.fromEntries(m[2].split(';').filter(Boolean).map(p => p.split('=')));
    (props[m[1]] ||= []).push({ params, value: m[3] });
  }
  if (props.STATUS?.[0].value === 'CANCELLED' || props.TRANSP?.[0].value === 'TRANSPARENT') continue; // skip cancelled and "show as free"
  const st = props.DTSTART && parseDate(props.DTSTART[0]); if (!st) continue;
  const en = props.DTEND ? parseDate(props.DTEND[0]) : null, dur = en ? en.ms - st.ms : (st.allDay ? DAY : 0);
  events.push({ cal: ci, uid: ci + ':' + props.UID?.[0].value, recurId: props['RECURRENCE-ID'] && parseDate(props['RECURRENCE-ID'][0])?.ms, st, dur,
    title: props.SUMMARY ? unesc(props.SUMMARY[0].value) : 'Busy', rrule: props.RRULE?.[0].value,
    exdates: new Set((props.EXDATE || []).flatMap(p => p.value.split(',').map(v => parseDate({ params: p.params, value: v })?.ms))) });
}
}

// ---- recurring events (the common Google patterns: daily, weekly with days, monthly, yearly) ----
const WD = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
const overridden = new Set(events.filter(e => e.recurId).map(e => e.uid + '|' + e.recurId));
const out = [];
const push = (e, ms) => { if (ms + e.dur < from || ms > to) return; out.push({ ms, end: ms + e.dur, allDay: e.st.allDay, title: e.title, cal: e.cal }); };
for (const e of events) {
  if (!e.rrule) { push(e, e.st.ms); continue; }
  const r = Object.fromEntries(e.rrule.split(';').map(p => p.split('='))), step = +(r.INTERVAL || 1);
  const until = r.UNTIL ? parseDate({ params: {}, value: r.UNTIL }).ms : Infinity, count = r.COUNT ? +r.COUNT : Infinity;
  // work in the event's wall clock so times stay put across daylight saving changes
  const tz = e.st.allDay ? 'UTC' : TZ, base = new Date(e.st.ms + (e.st.allDay ? 0 : offset(tz, e.st.ms) * 6e4));
  const wall = (y, mo, d) => e.st.allDay ? Date.UTC(y, mo, d) : wallToUtc(y, mo, d, base.getUTCHours(), base.getUTCMinutes(), base.getUTCSeconds(), tz);
  const days = r.BYDAY ? r.BYDAY.split(',').map(d => WD[d.slice(-2)]) : [base.getUTCDay()];
  let n = 0;
  for (let i = 0; i < 1500 && n < count; i++) {
    let cands = [];
    if (r.FREQ === 'DAILY') cands = [wall(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + i * step)];
    else if (r.FREQ === 'WEEKLY') { const wk = base.getUTCDate() - base.getUTCDay() + i * 7 * step; cands = days.sort().map(d => wall(base.getUTCFullYear(), base.getUTCMonth(), wk + d)); }
    else if (r.FREQ === 'MONTHLY' && !r.BYDAY) cands = [wall(base.getUTCFullYear(), base.getUTCMonth() + i * step, base.getUTCDate())];
    else if (r.FREQ === 'YEARLY') cands = [wall(base.getUTCFullYear() + i * step, base.getUTCMonth(), base.getUTCDate())];
    else { push(e, e.st.ms); break; } // a pattern we don't expand: show the first one only
    let stop = false;
    for (const ms of cands) {
      if (ms < e.st.ms) continue; if (ms > until || ms > to || n >= count) { stop = true; break; }
      n++; if (!e.exdates.has(ms) && !overridden.has(e.uid + '|' + ms)) push(e, ms);
    }
    if (stop) break;
  }
}

// ---- write only what the site may show ----
const fmt = (ms, allDay) => { if (allDay) return new Date(ms).toISOString().slice(0, 10);
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`; };
const list = out.sort((a, b) => a.ms - b.ms).slice(0, 600).map(e => ({ start: fmt(e.ms, e.allDay), end: fmt(e.allDay ? e.end - DAY : e.end, e.allDay), allDay: e.allDay, cal: e.cal, ...(MODE === 'titles' ? { title: e.title.slice(0, 80) } : {}) }));
fs.mkdirSync('data', { recursive: true });
try { const old = JSON.parse(fs.readFileSync('data/calendar.json', 'utf8')); // skip the commit when nothing changed
  if (old.mode === MODE && JSON.stringify(old.events) === JSON.stringify(list) && JSON.stringify(old.calendars) === JSON.stringify(calendars)) { console.log('No calendar changes.'); process.exit(0); } } catch {}
fs.writeFileSync('data/calendar.json', JSON.stringify({ updated: new Date().toISOString(), mode: MODE, tz: TZ, calendars, events: list }, null, 1) + '\n');
console.log(`Wrote ${list.length} events (${MODE}) to data/calendar.json`);
