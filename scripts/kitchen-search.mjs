// Kitchen search: run from GitHub Actions ("Kitchen search" workflow) with a recipe idea and/or a food spot search.
//   RECIPE         e.g. "spicy chicken rice bowl" or "I have eggs, spinach and feta"
//   SPOTS          e.g. "ramen near Wicker Park, Chicago"
//   GEMINI_API_KEY secret, from Google AI Studio. Gemini searches Google for real recipes, then writes one recipe card with its sources.
//   GOOGLE_MAPS_API_KEY secret, from Google Cloud with "Places API (New)" turned on. Finds real places on Google Maps.
// Results are added to data/kitchen.json, newest first. Keys never leave GitHub.
import fs from 'node:fs';

const RECIPE = (process.env.RECIPE || '').trim().slice(0, 200), SPOTS = (process.env.SPOTS || '').trim().slice(0, 200);
const MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
if (!RECIPE && !SPOTS) { console.error('Type a recipe idea or a food spot search when you run the workflow.'); process.exit(1); }
const file = 'data/kitchen.json';
let data = { recipes: [], spots: [] };
try { const d = JSON.parse(fs.readFileSync(file, 'utf8')); data = { recipes: d.recipes || [], spots: d.spots || [] }; } catch {}
const str = (v, n) => (typeof v === 'string' ? v : v == null ? '' : String(v)).replace(/\s+/g, ' ').trim().slice(0, n);
const httpsUrl = u => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : ''; } catch { return ''; } };
let failed = false;

if (RECIPE) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) { console.error('GEMINI_API_KEY is not set. Add it as a repository secret.'); failed = true; }
  else {
    const prompt = `Search Google for well-reviewed home recipes matching: "${RECIPE}".
Using what you find, write ONE clear recipe a college student can cook at home. If the request lists ingredients, build the recipe around them.
Reply with only JSON, no other text, in this shape:
{"title": string, "summary": one sentence, "time": like "30 min", "servings": number, "ingredients": [strings with amounts], "steps": [short strings], "tips": [up to 2 short strings]}`;
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], tools: [{ google_search: {} }], generationConfig: { temperature: 0.6 } })
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) { console.error(`Gemini answered ${res.status}: ${str(j.error?.message, 300)}`); failed = true; }
    else {
      const cand = j.candidates?.[0], text = (cand?.content?.parts || []).map(p => p.text || '').join('');
      const m = text.match(/\{[\s\S]*\}/);
      let r = null; try { r = m && JSON.parse(m[0]); } catch {}
      if (!r || !r.title || !Array.isArray(r.ingredients) || !Array.isArray(r.steps)) { console.error('Gemini did not return a usable recipe. Try wording the request differently.'); failed = true; }
      else {
        const seen = new Set(), sources = [];
        for (const c of cand.groundingMetadata?.groundingChunks || []) {
          const url = httpsUrl(c.web?.uri), title = str(c.web?.title, 80);
          if (url && !seen.has(title || url)) { seen.add(title || url); sources.push({ title: title || 'Source', url }); }
          if (sources.length >= 4) break;
        }
        data.recipes.unshift({ id: Date.now().toString(36), asked: RECIPE, made: new Date().toISOString(), title: str(r.title, 80), summary: str(r.summary, 200), time: str(r.time, 20),
          servings: Number.isFinite(+r.servings) ? Math.max(1, Math.min(20, Math.round(+r.servings))) : null,
          ingredients: r.ingredients.slice(0, 25).map(x => str(x, 120)).filter(Boolean), steps: r.steps.slice(0, 15).map(x => str(x, 400)).filter(Boolean),
          tips: (Array.isArray(r.tips) ? r.tips : []).slice(0, 2).map(x => str(x, 200)).filter(Boolean), sources,
          searched: (cand.groundingMetadata?.webSearchQueries || []).slice(0, 3).map(q => str(q, 80)).filter(Boolean) });
        data.recipes = data.recipes.slice(0, 30);
        console.log(`Added recipe: ${data.recipes[0].title} (${sources.length} sources)`);
      }
    }
  }
}

if (SPOTS) {
  const key = process.env.GOOGLE_MAPS_API_KEY;
  if (!key) { console.error('GOOGLE_MAPS_API_KEY is not set. Add it as a repository secret.'); failed = true; }
  else {
    const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key,
        'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.rating,places.userRatingCount,places.priceLevel,places.googleMapsUri,places.primaryTypeDisplayName' },
      body: JSON.stringify({ textQuery: SPOTS, maxResultCount: 8 })
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) { console.error(`Google Places answered ${res.status}: ${str(j.error?.message, 300)}`); failed = true; }
    else {
      const price = { PRICE_LEVEL_INEXPENSIVE: '$', PRICE_LEVEL_MODERATE: '$$', PRICE_LEVEL_EXPENSIVE: '$$$', PRICE_LEVEL_VERY_EXPENSIVE: '$$$$' };
      const found = (j.places || []).map(p => ({ id: str(p.id, 80), name: str(p.displayName?.text, 80), kind: str(p.primaryTypeDisplayName?.text, 40), address: str(p.formattedAddress, 140),
        rating: Number.isFinite(p.rating) ? p.rating : null, reviews: Number.isFinite(p.userRatingCount) ? p.userRatingCount : null, price: price[p.priceLevel] || '',
        url: /^https:\/\/(maps\.google\.com|www\.google\.com\/maps|maps\.app\.goo\.gl)/.test(p.googleMapsUri || '') ? p.googleMapsUri : '' })).filter(p => p.name);
      data.spots = [{ id: Date.now().toString(36), asked: SPOTS, made: new Date().toISOString(), places: found }, ...data.spots.filter(s => s.asked.toLowerCase() !== SPOTS.toLowerCase())].slice(0, 12);
      console.log(`Found ${found.length} spots for "${SPOTS}"`);
    }
  }
}

fs.mkdirSync('data', { recursive: true });
fs.writeFileSync(file, JSON.stringify({ updated: new Date().toISOString(), ...data }, null, 1) + '\n');
if (failed) process.exit(1);
