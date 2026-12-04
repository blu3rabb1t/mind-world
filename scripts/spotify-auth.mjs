// One-time helper: run on your own computer to get a Spotify refresh token for the GitHub secret.
//   SPOTIFY_CLIENT_ID=... SPOTIFY_CLIENT_SECRET=... node scripts/spotify-auth.mjs
// Your Spotify app must list this exact Redirect URI: http://127.0.0.1:8888/callback
import http from 'node:http';
import { randomBytes } from 'node:crypto';

const { SPOTIFY_CLIENT_ID: id, SPOTIFY_CLIENT_SECRET: secret } = process.env;
if (!id || !secret) {
  console.error('Set SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET first.');
  process.exit(1);
}
const redirect = 'http://127.0.0.1:8888/callback';
const state = randomBytes(12).toString('hex');
const scope = 'user-top-read user-library-read user-read-recently-played playlist-read-private';
const authUrl = 'https://accounts.spotify.com/authorize?' + new URLSearchParams({ client_id: id, response_type: 'code', redirect_uri: redirect, scope, state });

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, redirect);
  if (u.pathname !== '/callback') return res.writeHead(404).end();
  if (u.searchParams.get('state') !== state || !u.searchParams.get('code')) {
    res.writeHead(400).end('Login failed or was cancelled. Close this tab and try again.');
    return;
  }
  const r = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { Authorization: 'Basic ' + Buffer.from(`${id}:${secret}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code: u.searchParams.get('code'), redirect_uri: redirect }),
  });
  const j = await r.json();
  if (!j.refresh_token) {
    res.writeHead(500).end('Spotify did not return a refresh token. Check the terminal.');
    console.error(j);
  } else {
    res.writeHead(200, { 'Content-Type': 'text/plain' }).end('Done. You can close this tab and go back to the terminal.');
    console.log('\nYour refresh token (save it as the GitHub secret SPOTIFY_REFRESH_TOKEN, and keep it private):\n');
    console.log(j.refresh_token + '\n');
  }
  server.close();
});
server.listen(8888, '127.0.0.1', () => console.log('Open this link in your browser and log in to Spotify:\n\n' + authUrl + '\n'));
