// Photo albums: turns photos dropped into photos-inbox/<year>/<place>/ (travel), photos-inbox/photography/<year>/<place>/
// photos-inbox/volleyball/<year>/<event>/ (team photos) or photos-inbox/art/<year>/<medium>/ into small web copies in album/,
// with all metadata (including GPS location) stripped, and lists them in data/photos.json.
// Run by .github/workflows/album.yml. Deleting a file from album/ removes it from the album on the next run.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const INBOX = 'photos-inbox', OUT = 'album', FILE = 'data/photos.json';
const slug = s => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'place';
const clean = s => String(s).replace(/[\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);
let data = { photos: [] };
try { const d = JSON.parse(fs.readFileSync(FILE, 'utf8')); if (Array.isArray(d.photos)) data.photos = d.photos; } catch {}
// Drop entries whose files were deleted.
const before = data.photos.length;
data.photos = data.photos.filter(p => fs.existsSync(p.src) && fs.existsSync(p.thumb));
let added = 0, skipped = [];

const walk = d => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]) : [];
for (const f of walk(INBOX)) {
  const rel = path.relative(INBOX, f).split(path.sep);
  if (rel.length === 1 && /^(readme|\.gitkeep)/i.test(rel[0])) continue;
  const col = rel[0] === 'photography' ? 'photo' : rel[0] === 'art' ? 'art' : rel[0] === 'volleyball' ? 'volley' : 'travel';
  if (col !== 'travel') rel.shift();
  const [year, place] = rel;
  if (rel.length !== 3 || !/^(19|20)\d\d$/.test(year)) { skipped.push(`${f}: put it in photos-inbox/<year>/<place>/ (or photos-inbox/photography/..., photos-inbox/volleyball/<year>/<event>/ or photos-inbox/art/<year>/<medium>/)`); continue; }
  if (!/\.(jpe?g|jfif|png|webp|avif|tiff?)$/i.test(f)) { skipped.push(`${f}: not a JPEG, PNG or WebP photo${/\.hei[cf]$/i.test(f) ? ' (HEIC: export as JPEG, or set iPhone Settings > Camera > Formats to Most Compatible)' : ''}`); continue; }
  try {
    const base = path.basename(f).replace(/\.[^.]+$/, ''), id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const dir = path.join(OUT, ...(col === 'travel' ? [] : [col]), year, slug(place)); fs.mkdirSync(dir, { recursive: true });
    const src = path.join(dir, `${id}.webp`), thumb = path.join(dir, `${id}-t.webp`);
    const img = sharp(f).rotate(); // apply camera rotation; output keeps no metadata
    const info = await img.clone().resize({ width: 1800, height: 1800, fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toFile(src);
    await img.clone().resize({ width: 520, height: 520, fit: 'inside', withoutEnlargement: true }).webp({ quality: 72 }).toFile(thumb);
    const caption = /^(img|dsc|pxl|photo|image)[-_ ]?\d+/i.test(base) || /^\d+$/.test(base) ? '' : clean(base.replace(/[-_]+/g, ' '));
    data.photos.push({ id, col, src: src.split(path.sep).join('/'), thumb: thumb.split(path.sep).join('/'), w: info.width, h: info.height, year, place: clean(place), caption, added: new Date().toISOString() });
    fs.unlinkSync(f); added++;
  } catch (e) { skipped.push(`${f}: ${e.message}`); }
}
data.photos.sort((a, b) => b.year.localeCompare(a.year) || a.place.localeCompare(b.place) || String(a.added).localeCompare(String(b.added)));
fs.mkdirSync('data', { recursive: true });
fs.writeFileSync(FILE, JSON.stringify({ updated: new Date().toISOString(), photos: data.photos }, null, 1) + '\n');
console.log(`Added ${added} photo(s). Removed ${before - (data.photos.length - added)} missing. ${data.photos.length} in the album.`);
for (const s of skipped) console.log(`::warning::Skipped ${s}`);
