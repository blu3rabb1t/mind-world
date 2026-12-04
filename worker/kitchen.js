// Private kitchen search helper (Cloudflare Worker, free plan).
// Holds the Google keys so the public site never sees them. Only someone with KITCHEN_PASSPHRASE can search.
//   GET  /kitchen                 public: recipes and spots found so far
//   POST /check                   is the passphrase right?
//   POST /search {recipe, spots}  search Google and save what was found
//   POST /remove {kind, id}       remove a recipe ("recipe") or a spots search ("spots")
// Passphrase goes in the Authorization header as "Bearer <passphrase>".
import { DurableObject } from 'cloudflare:workers';
import { findRecipe, findSpots, addRecipe, addSpots, str } from '../scripts/kitchen-core.mjs';

const today = () => new Date().toISOString().slice(0, 10);

export class KitchenStore extends DurableObject {
  async fetch(req) {
    const env = this.env, st = this.ctx.storage, url = new URL(req.url);
    const json = (b, status = 200) => Response.json(b, { status });
    let data = (await st.get('data')) || { recipes: [], spots: [] };
    if (url.pathname === '/kitchen') return json(data);

    // Passphrase check, with a daily cap on wrong guesses.
    const failKey = 'fail:' + today(), fails = (await st.get(failKey)) || 0;
    if (fails >= 20) return json({ error: 'Too many wrong passphrases today. Try again tomorrow.' }, 429);
    const given = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    const enc = new TextEncoder(), a = enc.encode(given), b = enc.encode(env.KITCHEN_PASSPHRASE || '');
    const ok = !!env.KITCHEN_PASSPHRASE && a.byteLength === b.byteLength && crypto.subtle.timingSafeEqual(a, b);
    if (!ok) { await st.put(failKey, fails + 1); return json({ error: "That passphrase didn't work." }, 401); }
    if (url.pathname === '/check') return json({ ok: true });

    const body = await req.json().catch(() => ({}));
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
    if (req.method === 'GET' && path === '/kitchen') res = await env.STORE.get(env.STORE.idFromName('kitchen')).fetch(req);
    else if (req.method === 'POST' && ['/check', '/search', '/remove'].includes(path)) {
      if (allowed.length && !allowed.includes(origin)) res = Response.json({ error: 'Not allowed from this site.' }, { status: 403 });
      else res = await env.STORE.get(env.STORE.idFromName('kitchen')).fetch(req);
    } else res = Response.json({ error: 'Not found.' }, { status: 404 });
    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
    out.headers.set('Cache-Control', 'no-store');
    return out;
  }
};
