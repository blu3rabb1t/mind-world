// Private kitchen search helper (Cloudflare Worker, free plan).
// Holds the Google keys so the public site never sees them. Only someone with KITCHEN_PASSPHRASE can search.
//   GET  /kitchen                 public: recipes and spots found so far
//   POST /check                   is the passphrase right?
//   POST /search {recipe, spots}  search Google and save what was found
//   POST /remove {kind, id}       remove a recipe ("recipe") or a spots search ("spots")
//   GET  /photos                  public: travel album photos added from the site
//   GET  /photo/<id> , /photo/<id>-t   public: a photo and its thumbnail
//   POST /photo  (form data)      add a photo: col (travel, photo, art or volley), year, place, caption, big, thumb (already shrunk in the browser)
//   POST /photo-remove {id}       remove a photo
//   POST /wall {col, ids}         choose which photos (col photo) or art (col art) hang in the room's frames, in order
//   GET  /volley                  public: volleyball season stats (intramural wins, shirts collected, slunks)
//   POST /volley {stats}          replace the volleyball season stats
//   GET  /shelf                   public: bedroom trackers (collectible counts, closet wishlist)
//   POST /shelf {shelf}           replace the bedroom trackers
//   GET  /atlas                   public: the travel atlas (places visited, wishlist, trips)
//   POST /atlas {atlas}           replace the travel atlas
//   POST /jobs {jobs?}            private job tracker: returns it; with jobs, replaces it
//   POST /jobs-sync {jobs}        merge rows into the job tracker and return each job's status. Uses JOBS_SYNC_TOKEN (not the passphrase), for scripted updates
// Passphrase goes in the Authorization header as "Bearer <passphrase>".
import { DurableObject } from 'cloudflare:workers';
import { findRecipe, findSpots, addRecipe, addSpots, str } from '../scripts/kitchen-core.mjs';

const today = () => new Date().toISOString().slice(0, 10);

// Bedroom trackers: keep only known counters, short text and https links.
const SHELF_COUNTS = ['smiski', 'hirono', 'dimoo', 'pop', 'duck'];
const shNum = (v, max) => { v = Math.round(+v); return Number.isFinite(v) ? Math.max(0, Math.min(max, v)) : 0; };
const shMoney = (v, max) => v == null || v === '' || !Number.isFinite(+v) ? null : Math.max(0, Math.min(max, Math.round(+v * 100) / 100));
const shUrl = u => typeof u === 'string' && u.trim().length <= 500 && /^https:\/\/[^\s"'<>]+$/i.test(u.trim()) ? u.trim() : '';
// Job tracker: private (never served by GET). Rows keyed by link, or company + role.
const JOB_KEYS = ['co', 'role', 'type', 'loc', 'pay', 'posted', 'applied', 'status', 'src', 'url', 'match', 'kw', 'desc', 'notes'];
const JOB_ST = ['Saved', 'Applied', 'Assessment', 'Interview', 'Offer', 'Rejected', 'Withdrawn'];
const jobKey = j => (j.url || '').split('?')[0].replace(/\/+$/, '') || (j.co + '|' + j.role).toLowerCase();
const cleanJob = j => { const o = { id: typeof j.id === 'string' && /^[a-z0-9]{4,20}$/.test(j.id) ? j.id : Math.random().toString(36).slice(2, 10) };
  for (const k of JOB_KEYS) o[k] = (typeof j[k] === 'string' || typeof j[k] === 'number' ? String(j[k]) : '').trim().slice(0, k === 'desc' ? 6000 : 400);
  o.url = shUrl(o.url); if (!JOB_ST.includes(o.status)) o.status = o.applied ? 'Applied' : 'Saved'; return o; };
const cleanJobs = L => (Array.isArray(L) ? L : []).filter(j => j && typeof j === 'object').map(cleanJob).filter(j => j.co && j.role).slice(0, 1000);
// A synced row never moves a job backwards (Interview stays Interview) and never wipes notes typed on the site.
function mergeJobs(have, rows) {
  const out = have.slice(), at = new Map(out.map((j, i) => [jobKey(j), i])); let added = 0, updated = 0;
  for (const r of cleanJobs(rows)) {
    const i = at.get(jobKey(r));
    if (i == null) { if (out.length < 1000) { at.set(jobKey(r), out.length); out.push(r); added++ } continue; }
    const o = { ...out[i] };
    for (const k of JOB_KEYS) if (r[k] && k !== 'status' && !(k === 'notes' && o.notes)) o[k] = r[k];
    if (JOB_ST.indexOf(r.status) > JOB_ST.indexOf(o.status)) o.status = r.status;
    out[i] = o; updated++;
  }
  return { jobs: out, added, updated };
}
const shList = L => (Array.isArray(L) ? L : []).filter(i => i && typeof i.n === 'string' && i.n.trim()).slice(0, 100).map(i => ({
  id: typeof i.id === 'string' && /^[a-z0-9]{4,20}$/.test(i.id) ? i.id : Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
  n: i.n.trim().slice(0, 80), p: shMoney(i.p, 1e6), u: shUrl(i.u), d: !!i.d }));
function cleanShelf(o) {
  const c = (o && o.counts) || {};
  return { counts: Object.fromEntries(SHELF_COUNTS.map(k => [k, shNum(c[k], 9999)])), wish: shList(o && o.wish), updated: new Date().toISOString() };
}

export class KitchenStore extends DurableObject {
  async fetch(req) {
    const env = this.env, st = this.ctx.storage, url = new URL(req.url);
    const json = (b, status = 200) => Response.json(b, { status });
    let data = (await st.get('data')) || { recipes: [], spots: [] };
    if (url.pathname === '/kitchen') return json(data);
    if (url.pathname === '/atlas' && req.method === 'GET') return json({ atlas: (await st.get('atlas')) || null });
    if (url.pathname === '/shelf' && req.method === 'GET') return json({ shelf: (await st.get('shelf')) || null });
    if (url.pathname === '/volley' && req.method === 'GET') return json({ stats: (await st.get('volley')) || null });
    if (url.pathname === '/photos') return json({ photos: (await st.get('photos')) || [], wall: (await st.get('wall')) || {} });
    const pm = /^\/photo\/([a-z0-9]{6,20})(-t)?$/.exec(url.pathname);
    if (pm) { const b = await st.get((pm[2] ? 'pt:' : 'pb:') + pm[1]); if (!b) return json({ error: 'Not found.' }, 404);
      return new Response(b.data, { headers: { 'Content-Type': b.type, 'Cache-Control': 'public, max-age=31536000, immutable' } }); }

    // Passphrase check, with a daily cap on wrong guesses.
    const failKey = 'fail:' + today(), fails = (await st.get(failKey)) || 0;
    if (fails >= 20) return json({ error: 'Too many wrong passphrases today. Try again tomorrow.' }, 429);
    const given = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    const same = (x, y) => { const enc = new TextEncoder(), a = enc.encode(x), b = enc.encode(y || ''); return !!y && a.byteLength === b.byteLength && crypto.subtle.timingSafeEqual(a, b); };
    if (url.pathname === '/jobs-sync') {
      if (!same(given, env.JOBS_SYNC_TOKEN)) { await st.put(failKey, fails + 1); return json({ error: 'Wrong sync token.' }, 401); }
      const body = await req.json().catch(() => ({}));
      if (!Array.isArray(body.jobs)) return json({ error: 'Nothing to sync.' }, 400);
      const m = mergeJobs((await st.get('jobs')) || [], body.jobs);
      if (JSON.stringify(m.jobs).length > 1_800_000) return json({ error: 'The tracker is too large to save.' }, 413);
      await st.put('jobs', m.jobs); await st.put('jobs-updated', new Date().toISOString());
      // Send back where each job stands, so the script can bring marks made on the site into its spreadsheet.
      return json({ added: m.added, updated: m.updated, total: m.jobs.length, jobs: m.jobs.map(j => ({ url: j.url, co: j.co, role: j.role, status: j.status, applied: j.applied })) });
    }
    const ok = same(given, env.KITCHEN_PASSPHRASE);
    if (!ok) { await st.put(failKey, fails + 1); return json({ error: "That passphrase didn't work." }, 401); }
    if (url.pathname === '/check') return json({ ok: true });

    if (url.pathname === '/photo') {
      const f = await req.formData().catch(() => null), year = str(f?.get('year'), 4), place = str(f?.get('place'), 80), caption = str(f?.get('caption'), 80);
      const big = f?.get('big'), thumb = f?.get('thumb');
      if (!/^(19|20)\d\d$/.test(year) || !place) return json({ error: 'Add a year and a place.' }, 400);
      if (!(big instanceof File || big instanceof Blob) || !(thumb instanceof File || thumb instanceof Blob)) return json({ error: 'No photo came through.' }, 400);
      if (big.size > 1_900_000 || thumb.size > 300_000) return json({ error: 'That photo is too large.' }, 413);
      const kind = async b => { const h = new Uint8Array(await b.slice(0, 12).arrayBuffer());
        if (h[0] === 0xff && h[1] === 0xd8) return 'image/jpeg'; if (String.fromCharCode(...h.slice(8, 12)) === 'WEBP') return 'image/webp'; return ''; };
      const tb = await kind(big), tt = await kind(thumb);
      if (!tb || !tt) return json({ error: 'Only JPEG or WebP photos.' }, 415);
      const list = (await st.get('photos')) || [];
      if (list.length >= 600) return json({ error: 'The album is full (600 photos). Remove some first.' }, 409);
      const upKey = 'up:' + today(), ups = (await st.get(upKey)) || 0;
      if (ups >= 100) return json({ error: "That's 100 photos for today. More tomorrow." }, 429);
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6), w = Math.min(4000, Math.max(1, +f.get('w') || 0)), h = Math.min(4000, Math.max(1, +f.get('h') || 0));
      await st.put('pb:' + id, { type: tb, data: await big.arrayBuffer() });
      await st.put('pt:' + id, { type: tt, data: await thumb.arrayBuffer() });
      const col = ['photo', 'art', 'volley'].includes(f.get('col')) ? f.get('col') : 'travel';
      list.push({ id, col, year, place, caption, w, h, added: new Date().toISOString() });
      await st.put('photos', list); await st.put(upKey, ups + 1);
      return json({ photos: list });
    }
    const body = await req.json().catch(() => ({}));
    if (url.pathname === '/wall') {
      const col = body.col === 'art' ? 'art' : body.col === 'photo' ? 'photo' : '';
      if (!col || !Array.isArray(body.ids)) return json({ error: 'Nothing to save.' }, 400);
      const ids = [...new Set(body.ids.filter(x => typeof x === 'string' && /^[a-z0-9]{6,20}$/.test(x)))].slice(0, 40);
      const wall = { ...((await st.get('wall')) || {}), [col]: ids }; await st.put('wall', wall); return json({ wall });
    }
    if (url.pathname === '/shelf') {
      if (!body.shelf || typeof body.shelf !== 'object') return json({ error: 'Nothing to save.' }, 400);
      const shelf = cleanShelf(body.shelf);
      if (JSON.stringify(shelf).length > 60000) return json({ error: 'That is too much to save.' }, 400);
      await st.put('shelf', shelf); return json({ shelf });
    }
    if (url.pathname === '/volley') {
      const s = body.stats;
      if (!s || typeof s !== 'object') return json({ error: 'Nothing to save.' }, 400);
      const n = v => { v = Math.round(+v); return Number.isFinite(v) ? Math.max(0, Math.min(9999, v)) : 0; };
      const stats = { wins: n(s.wins), shirts: n(s.shirts), slunks: n(s.slunks), updated: new Date().toISOString() };
      await st.put('volley', stats); return json({ stats });
    }
    if (url.pathname === '/jobs') {
      if (Array.isArray(body.jobs)) {
        const jobs = cleanJobs(body.jobs);
        if (JSON.stringify(jobs).length > 1_800_000) return json({ error: 'The tracker is too large to save.' }, 413);
        await st.put('jobs', jobs); await st.put('jobs-updated', new Date().toISOString());
      }
      return json({ jobs: (await st.get('jobs')) || [], updated: (await st.get('jobs-updated')) || '' });
    }
    if (url.pathname === '/atlas') {
      const a = body.atlas;
      if (!a || !Array.isArray(a.visited) || !Array.isArray(a.trips)) return json({ error: 'Nothing to save.' }, 400);
      if (JSON.stringify(a).length > 400_000) return json({ error: 'The atlas is too large to save.' }, 413);
      const txt = (v, n) => (typeof v === 'string' ? v : '').slice(0, n);
      const num = (v, m) => { v = +v; return Number.isFinite(v) && Math.abs(v) <= m ? Math.round(v * 1e4) / 1e4 : 0; };
      const place = p => ({ id: str(p?.id, 20), name: str(p?.name, 80), country: str(p?.country || p?._c, 80), lat: num(p?.lat, 90), lon: num(p?.lon, 180), note: txt(p?.note, 400) });
      const places = (l, n) => (Array.isArray(l) ? l : []).filter(p => p && p.name).slice(0, n).map(place);
      const atlas = { visited: places(a.visited, 500), wish: places(a.wish, 300),
        trips: a.trips.filter(t => t && typeof t === 'object').slice(0, 60).map(t => ({ id: str(t.id, 20), name: str(t.name, 100),
          start: /^\d{4}-\d\d-\d\d$/.test(t.start) ? t.start : '', end: /^\d{4}-\d\d-\d\d$/.test(t.end) ? t.end : '', note: txt(t.note, 2000), stops: places(t.stops, 60) })),
        updated: new Date().toISOString() };
      await st.put('atlas', atlas); return json({ atlas });
    }
    if (url.pathname === '/photo-remove') {
      const id = str(body.id, 20), list = ((await st.get('photos')) || []).filter(p => p.id !== id);
      await st.delete(['pb:' + id, 'pt:' + id]); await st.put('photos', list); return json({ photos: list });
    }
    if (url.pathname === '/remove') {
      const id = str(body.id, 40);
      if (body.kind === 'recipe') data = { ...data, recipes: data.recipes.filter(r => r.id !== id) };
      else if (body.kind === 'spots') data = { ...data, spots: data.spots.filter(s => s.id !== id) };
      else return json({ error: 'Nothing to remove.' }, 400);
      data.updated = new Date().toISOString(); await st.put('data', data); return json(data);
    }
    if (url.pathname !== '/search') return json({ error: 'Not found.' }, 404);

    const recipe = str(body.recipe, 200), spots = str(body.spots, 200);
    if (!recipe && !spots) return json({ error: 'Type something to search for.' }, 400);
    // Daily cap keeps the Google bill at zero even if the passphrase leaks.
    const limit = +env.DAILY_LIMIT || 25, useKey = 'used:' + today(), used = (await st.get(useKey)) || 0, need = (recipe ? 1 : 0) + (spots ? 1 : 0);
    if (used + need > limit) return json({ error: `That's the ${limit} searches for today. More tomorrow.` }, 429);
    await st.put(useKey, used + need);
    const errors = [];
    if (recipe) try { data = addRecipe(data, await findRecipe(recipe, env.GEMINI_API_KEY, env.GEMINI_MODEL || undefined)); } catch (e) { errors.push(e.message); }
    if (spots) try { data = addSpots(data, await findSpots(spots, env.GOOGLE_MAPS_API_KEY)); } catch (e) { errors.push(e.message); }
    data.updated = new Date().toISOString(); await st.put('data', data);
    return json({ ...data, errors }, errors.length && errors.length === need ? 502 : 200);
  }
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get('origin') || '', allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    const cors = { 'Access-Control-Allow-Origin': req.method === 'GET' ? '*' : (allowed.includes(origin) ? origin : allowed[0] || ''),
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const path = new URL(req.url).pathname;
    let res;
    if (req.method === 'GET' && (path === '/kitchen' || path === '/photos' || path === '/atlas' || path === '/volley' || path === '/shelf' || path.startsWith('/photo/'))) res = await env.STORE.get(env.STORE.idFromName('kitchen')).fetch(req);
    else if (req.method === 'POST' && path === '/jobs-sync') res = await env.STORE.get(env.STORE.idFromName('kitchen')).fetch(req);
    else if (req.method === 'POST' && ['/check', '/jobs', '/search', '/remove', '/photo', '/photo-remove', '/wall', '/atlas', '/volley', '/shelf'].includes(path)) {
      if (allowed.length && !allowed.includes(origin)) res = Response.json({ error: 'Not allowed from this site.' }, { status: 403 });
      else res = await env.STORE.get(env.STORE.idFromName('kitchen')).fetch(req);
    } else res = Response.json({ error: 'Not found.' }, { status: 404 });
    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
    if (!path.startsWith('/photo/')) out.headers.set('Cache-Control', 'no-store');
    return out;
  }
};
