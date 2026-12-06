import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
const values = new Map();
globalThis.sessionStorage = { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
globalThis.localStorage = globalThis.sessionStorage;
globalThis.location = { origin: 'http://127.0.0.1:5173', pathname: '/', search: '', assign: url => { location.assigned = url; } };
globalThis.history = { replaceState: () => { location.pathname = '/'; location.search = ''; } };
const api = await import('../src/spotify-api.js');
beforeEach(() => { api.disconnect(); values.clear(); location.pathname = '/'; location.search = ''; location.assigned = ''; });
test('PKCE login uses random state and S256, without a client secret', async () => {
  await api.beginLogin('a'.repeat(32));
  const url = new URL(location.assigned), pending = JSON.parse(values.get('sleeve.spotify.auth'));
  assert.equal(url.origin, 'https://accounts.spotify.com');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(url.searchParams.get('state'), pending.state);
  assert.equal(url.searchParams.get('redirect_uri'), 'http://127.0.0.1:5173/callback');
  assert.equal(url.searchParams.has('client_secret'), false);
  assert.equal(url.searchParams.get('code_challenge').length, 43);
});
test('rejects mismatched OAuth state before sending a token request and cleans URL', async () => {
  await api.beginLogin('b'.repeat(32)); location.pathname = '/callback'; location.search = '?code=fake&state=wrong';
  globalThis.fetch = () => { throw new Error('Must not call fetch'); };
  await assert.rejects(api.finishLogin(), /invalid or expired/);
  assert.equal(location.pathname, '/'); assert.equal(api.hasSession(), false);
});
test('callback exchanges verifier, consumes one-time state, and stores a tab session', async () => {
  await api.beginLogin('c'.repeat(32)); const pending = JSON.parse(values.get('sleeve.spotify.auth'));
  location.pathname = '/callback'; location.search = `?code=valid&state=${pending.state}`;
  globalThis.fetch = async (url, options) => { assert.equal(options.body.get('code_verifier'), pending.verifier); return Response.json({ access_token: 'access', refresh_token: 'refresh', expires_in: 3600 }); };
  assert.equal(await api.finishLogin(), true); assert.equal(api.hasSession(), true); assert.equal(values.has('sleeve.spotify.auth'), false);
});
test('concurrent refreshes share one request and retain a non-rotated refresh token', async () => {
  values.set('sleeve.spotify.session', JSON.stringify({ access_token: 'old', refresh_token: 'refresh', expires: 0, client: 'c'.repeat(32) }));
  let calls = 0;
  globalThis.fetch = async () => { calls++; return Response.json({ access_token: 'new', expires_in: 3600 }); };
  assert.deepEqual(await Promise.all([api.accessToken(), api.accessToken()]), ['new', 'new']);
  assert.equal(calls, 1); assert.equal(JSON.parse(values.get('sleeve.spotify.session')).refresh_token, 'refresh');
});
test('disconnect during refresh prevents a late response from restoring access', async () => {
  values.set('sleeve.spotify.session', JSON.stringify({ refresh_token: 'refresh', expires: 0, client: 'c'.repeat(32) }));
  let respond; globalThis.fetch = () => new Promise(resolve => { respond = resolve; });
  const pending = api.accessToken(); api.disconnect(); respond(Response.json({ access_token: 'late', expires_in: 3600 }));
  await assert.rejects(pending, /cancelled/); assert.equal(api.hasSession(), false);
});
test('API refreshes once on 401, then returns empty success', async () => {
  values.set('sleeve.spotify.session', JSON.stringify({ access_token: 'old', refresh_token: 'refresh', expires: Date.now() + 3600000, client: 'c'.repeat(32) }));
  let requests = 0;
  globalThis.fetch = async url => { if (url.includes('/api/token')) return Response.json({ access_token: 'new', expires_in: 3600 }); requests++; return new Response(null, { status: requests === 1 ? 401 : 204 }); };
  assert.equal(await api.spotifyRequest('/me/player', { method: 'PUT' }), null); assert.equal(requests, 2);
});
test('successful playback command does not parse an acknowledgement as JSON', async () => {
  values.set('sleeve.spotify.session', JSON.stringify({ access_token:'test', expires:Date.now() + 3600000 }));
  globalThis.fetch = async () => new Response('accepted', { status:200 });
  assert.equal(await api.spotifyRequest('/me/player/play?device_id=room', { method:'PUT' }), null);
});
test('429 respects Retry-After and blocks immediate repeated calls', async () => {
  values.set('sleeve.spotify.session', JSON.stringify({ access_token: 'token', refresh_token: 'refresh', expires: Date.now() + 3600000 }));
  let calls = 0; globalThis.fetch = async () => { calls++; return new Response(null, { status: 429, headers: { 'Retry-After': '10' } }); };
  await assert.rejects(api.spotifyRequest('/me/playlists'), /10 seconds/);
  await assert.rejects(api.spotifyRequest('/me/playlists'), /limiting requests/); assert.equal(calls, 1);
});
