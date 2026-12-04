// Kitchen search: run from GitHub Actions ("Kitchen search" workflow) with a recipe idea and/or a food spot search.
//   RECIPE         e.g. "spicy chicken rice bowl" or "I have eggs, spinach and feta"
//   SPOTS          e.g. "ramen near Wicker Park, Chicago"
//   GEMINI_API_KEY secret, from Google AI Studio.
//   GOOGLE_MAPS_API_KEY secret, from Google Cloud with "Places API (New)" turned on.
// Results are added to data/kitchen.json, newest first. Keys never leave GitHub.
import fs from 'node:fs';
import { findRecipe, findSpots, addRecipe, addSpots } from './kitchen-core.mjs';

const RECIPE = (process.env.RECIPE || '').trim(), SPOTS = (process.env.SPOTS || '').trim();
if (!RECIPE && !SPOTS) { console.error('Type a recipe idea or a food spot search when you run the workflow.'); process.exit(1); }
const file = 'data/kitchen.json';
let data = { recipes: [], spots: [] };
try { const d = JSON.parse(fs.readFileSync(file, 'utf8')); data = { recipes: d.recipes || [], spots: d.spots || [] }; } catch {}
let failed = false;

if (RECIPE) try { const r = await findRecipe(RECIPE, process.env.GEMINI_API_KEY, process.env.GEMINI_MODEL || undefined); data = addRecipe(data, r); console.log(`Added recipe: ${r.title} (${r.sources.length} sources)`); }
  catch (e) { console.error(e.message); failed = true; }
if (SPOTS) try { const g = await findSpots(SPOTS, process.env.GOOGLE_MAPS_API_KEY); data = addSpots(data, g); console.log(`Found ${g.places.length} spots for "${g.asked}"`); }
  catch (e) { console.error(e.message); failed = true; }

fs.mkdirSync('data', { recursive: true });
fs.writeFileSync(file, JSON.stringify({ updated: new Date().toISOString(), ...data }, null, 1) + '\n');
if (failed) process.exit(1);
