// Shared by scripts/kitchen-search.mjs (GitHub Action) and worker/kitchen.js (the private search box helper).
// No Node-only imports, so it runs in both places.
export const str = (v, n) => (typeof v === 'string' ? v : v == null ? '' : String(v)).replace(/\s+/g, ' ').trim().slice(0, n);
const httpsUrl = u => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : ''; } catch { return ''; } };
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// Gemini searches Google for real recipes, then writes one recipe card with its sources.
// "gemini-flash-latest" always points at Google's current Flash model, so retired model names can't break this.
export async function findRecipe(asked, key, model = 'gemini-flash-latest') {
  asked = str(asked, 200);
  if (!key) throw new Error('GEMINI_API_KEY is not set.');
  const prompt = `Search Google for well-reviewed home recipes matching: "${asked}".
Using what you find, write ONE clear recipe a college student can cook at home. If the request lists ingredients, build the recipe around them.
Reply with only JSON, no other text, in this shape:
{"title": string, "summary": one sentence, "time": like "30 min", "servings": number, "ingredients": [strings with amounts], "steps": [short strings], "tips": [up to 2 short strings]}`;
  const ask = m => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], tools: [{ google_search: {} }], generationConfig: { temperature: 0.6 } })
  });
  let res = await ask(model), j = await res.json().catch(() => ({}));
  // A retired model answers 404 and names its replacement: use that once.
  const next = res.status === 404 && /use models\/([\w.-]+)/.exec(j.error?.message || '')?.[1];
  if (next && next !== model) { res = await ask(next); j = await res.json().catch(() => ({})); }
  if (!res.ok) throw new Error(`Gemini answered ${res.status}: ${str(j.error?.message, 300)}`);
  const cand = j.candidates?.[0], text = (cand?.content?.parts || []).map(p => p.text || '').join('');
  const m = text.match(/\{[\s\S]*\}/);
  let r = null; try { r = m && JSON.parse(m[0]); } catch {}
  if (!r || !r.title || !Array.isArray(r.ingredients) || !Array.isArray(r.steps)) throw new Error('Gemini did not return a usable recipe. Try wording it differently.');
  const seen = new Set(), sources = [];
  for (const c of cand.groundingMetadata?.groundingChunks || []) {
    const url = httpsUrl(c.web?.uri), title = str(c.web?.title, 80);
    if (url && !seen.has(title || url)) { seen.add(title || url); sources.push({ title: title || 'Source', url }); }
    if (sources.length >= 4) break;
  }
  return { id: newId(), asked, made: new Date().toISOString(), title: str(r.title, 80), summary: str(r.summary, 200), time: str(r.time, 20),
    servings: Number.isFinite(+r.servings) ? Math.max(1, Math.min(20, Math.round(+r.servings))) : null,
    ingredients: r.ingredients.slice(0, 25).map(x => str(x, 120)).filter(Boolean), steps: r.steps.slice(0, 15).map(x => str(x, 400)).filter(Boolean),
    tips: (Array.isArray(r.tips) ? r.tips : []).slice(0, 2).map(x => str(x, 200)).filter(Boolean), sources,
    searched: (cand.groundingMetadata?.webSearchQueries || []).slice(0, 3).map(q => str(q, 80)).filter(Boolean) };
}

// Google Places Text Search: real places with rating, price and a Maps link.
export async function findSpots(asked, key) {
  asked = str(asked, 200);
  if (!key) throw new Error('GOOGLE_MAPS_API_KEY is not set.');
  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key,
      'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.rating,places.userRatingCount,places.priceLevel,places.googleMapsUri,places.primaryTypeDisplayName' },
    body: JSON.stringify({ textQuery: asked, maxResultCount: 8 })
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Google Places answered ${res.status}: ${str(j.error?.message, 300)}`);
  const price = { PRICE_LEVEL_INEXPENSIVE: '$', PRICE_LEVEL_MODERATE: '$$', PRICE_LEVEL_EXPENSIVE: '$$$', PRICE_LEVEL_VERY_EXPENSIVE: '$$$$' };
  const places = (j.places || []).map(p => ({ id: str(p.id, 80), name: str(p.displayName?.text, 80), kind: str(p.primaryTypeDisplayName?.text, 40), address: str(p.formattedAddress, 140),
    rating: Number.isFinite(p.rating) ? p.rating : null, reviews: Number.isFinite(p.userRatingCount) ? p.userRatingCount : null, price: price[p.priceLevel] || '',
    url: /^https:\/\/(maps\.google\.com|www\.google\.com\/maps|maps\.app\.goo\.gl)/.test(p.googleMapsUri || '') ? p.googleMapsUri : '' })).filter(p => p.name);
  return { id: newId(), asked, made: new Date().toISOString(), places };
}

export const addRecipe = (data, r) => ({ ...data, recipes: [r, ...(data.recipes || [])].slice(0, 30) });
export const addSpots = (data, g) => ({ ...data, spots: [g, ...(data.spots || []).filter(s => s.asked.toLowerCase() !== g.asked.toLowerCase())].slice(0, 12) });
