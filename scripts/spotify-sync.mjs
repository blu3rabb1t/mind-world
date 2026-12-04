// Writes data/spotify.json from your Spotify account: top artists, top tracks, saved albums and genres.
// Runs daily in GitHub Actions (.github/workflows/spotify.yml). Needs three repository secrets:
// SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET and SPOTIFY_REFRESH_TOKEN (get the token with scripts/spotify-auth.mjs).
import { writeFileSync, mkdirSync } from 'node:fs';

const { SPOTIFY_CLIENT_ID: id, SPOTIFY_CLIENT_SECRET: secret, SPOTIFY_REFRESH_TOKEN: refresh } = process.env;
if (!id || !secret || !refresh) {
  console.log('Spotify secrets are not set yet; skipping. See README, "Connect Spotify".');
  process.exit(0);
}

const tokenRes = await fetch('https://accounts.spotify.com/api/token', {
  method: 'POST',
  headers: {
    Authorization: 'Basic ' + Buffer.from(`${id}:${secret}`).toString('base64'),
    'Content-Type': 'application/x-www-form-urlencoded',
  },
  body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refresh }),
});
if (!tokenRes.ok) throw new Error(`Token refresh failed: ${tokenRes.status} ${await tokenRes.text()}`);
const { access_token: token } = await tokenRes.json();

async function api(path) {
  const r = await fetch('https://api.spotify.com/v1' + path, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) {
    console.warn(`GET ${path} -> ${r.status}`);
    return null;
  }
  return r.json();
}

const img = (images) => (Array.isArray(images) && images.length ? (images[1] || images[0]).url : '');
const range = process.env.SPOTIFY_TIME_RANGE || 'short_term'; // short_term ≈ 4 weeks, medium_term ≈ 6 months

const artistsRes = await api(`/me/top/artists?limit=10&time_range=${range}`);
const tracksRes = await api(`/me/top/tracks?limit=10&time_range=${range}`);
const savedRes = await api('/me/albums?limit=12');
const playlistsRes = await api('/me/playlists?limit=30');
if (!playlistsRes) console.log('Playlists need the playlist-read-private permission: run scripts/spotify-auth.mjs again and update SPOTIFY_REFRESH_TOKEN.');

const topArtists = (artistsRes?.items || []).map((a) => ({
  name: a.name,
  genre: (a.genres || [])[0] || '',
  url: a.external_urls?.spotify || '',
  image: img(a.images),
}));

const topTracks = (tracksRes?.items || []).map((t) => ({
  name: t.name,
  artist: (t.artists || []).map((a) => a.name).join(', '),
  id: t.id,
  url: t.external_urls?.spotify || '',
  image: img(t.album?.images),
}));

let albums = (savedRes?.items || []).map(({ album: a }) => ({
  name: a.name,
  artist: (a.artists || []).map((x) => x.name).join(', '),
  id: a.id,
  url: a.external_urls?.spotify || '',
  image: img(a.images),
}));
// No saved albums? Use the albums behind your top tracks instead.
if (!albums.length) {
  const seen = new Set();
  for (const t of tracksRes?.items || []) {
    const a = t.album;
    if (!a || seen.has(a.id)) continue;
    seen.add(a.id);
    albums.push({ name: a.name, artist: (a.artists || []).map((x) => x.name).join(', '), id: a.id, url: a.external_urls?.spotify || '', image: img(a.images) });
  }
}

// Only public playlists go on the site; private ones stay private (and couldn't play for visitors anyway).
const playlists = (playlistsRes?.items || [])
  .filter((p) => p && p.public === true)
  .slice(0, 12)
  .map((p) => ({
    name: p.name,
    id: p.id,
    url: p.external_urls?.spotify || '',
    image: img(p.images),
    count: (p.items || p.tracks)?.total || 0,
    owner: p.owner?.display_name || '',
  }));

const counts = {};
for (const a of artistsRes?.items || []) for (const g of a.genres || []) counts[g] = (counts[g] || 0) + 1;
const genres = Object.entries(counts).sort((x, y) => y[1] - x[1]).slice(0, 8).map(([g]) => g.replace(/\b\w/g, (c) => c.toUpperCase()));

mkdirSync('data', { recursive: true });
writeFileSync('data/spotify.json', JSON.stringify({ updated: new Date().toISOString(), topArtists, topTracks, albums, playlists, genres }, null, 2) + '\n');
console.log(`Wrote data/spotify.json: ${topArtists.length} artists, ${topTracks.length} tracks, ${albums.length} albums, ${playlists.length} playlists, ${genres.length} genres.`);
