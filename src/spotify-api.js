import { cabinetKey } from './drawer-cabinet.js';
const TOKEN_KEY = 'sleeve.spotify.session';
const AUTH_KEY = 'sleeve.spotify.auth';
const CLIENT_KEY = 'sleeve.spotify.client';
const scopes = ['streaming', 'user-library-read', 'user-read-currently-playing', 'user-read-email', 'user-read-private', 'user-read-playback-state', 'user-modify-playback-state', 'playlist-read-private', 'playlist-read-collaborative'];
let refreshing;
let generation = 0;
let cooldown = 0;
const read = key => { try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; } };
function requestTimeout(milliseconds) {
  if (typeof AbortSignal.timeout === 'function') return AbortSignal.timeout(milliseconds);
  const controller = new AbortController();
  setTimeout(() => controller.abort(), milliseconds);
  return controller.signal;
}
export const hasAlbumAccess = () => (read(TOKEN_KEY)?.scope || '').split(' ').includes('user-library-read');
export const hasSession = () => !!read(TOKEN_KEY)?.refresh_token;
export const clientId = () => localStorage.getItem(CLIENT_KEY) || import.meta.env?.VITE_SPOTIFY_CLIENT_ID || '';
export const redirectUri = () => `${location.origin}/callback`;
function clearCabinet() {
  sessionStorage.removeItem(cabinetKey);
  sessionStorage.removeItem('sleeve.drawer-use');
}
export function disconnect() {
  generation++;
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(AUTH_KEY);
  clearCabinet();
}
export function authError(status, seconds) {
  if (status === 401) return 'Your Spotify session expired. Disconnect and connect again.';
  if (status === 403) return 'Spotify denied access. Check Premium, your developer app’s test-user allowlist, and the requested permissions.';
  if (status === 404) return 'The player or playlist is unavailable. Reconnect the player and try again.';
  if (status === 429) return `Spotify is limiting requests. Try again in ${seconds} seconds; an account quota may require a longer wait.`;
  return `Spotify could not complete this request (${status}). Please try again.`;
}
function randomString() { return Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join(''); }
export async function beginLogin(id) {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Spotify sign-in requires HTTPS on this device. Open the hosted HTTPS version, or use the 127.0.0.1 preview on the computer running Sleeve.');
  }
  if (!/^[a-f0-9]{32}$/i.test(id.trim())) throw new Error('Enter the 32-character Client ID from your Spotify app settings.');
  const verifier = randomString(), state = randomString();
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const challenge = btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const client = id.trim();
  localStorage.setItem(CLIENT_KEY, client);
  sessionStorage.setItem(AUTH_KEY, JSON.stringify({ verifier, state, client, redirect: redirectUri(), created: Date.now() }));
  const params = new URLSearchParams({ client_id: client, response_type: 'code', redirect_uri: redirectUri(), scope: scopes.join(' '), state, code_challenge_method: 'S256', code_challenge: challenge });
  location.assign(`https://accounts.spotify.com/authorize?${params}`);
}
async function tokenRequest(body, old) {
  const epoch = generation;
  const response = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body), signal: requestTimeout(20000) });
  if (!response.ok) { if (response.status === 400 || response.status === 401) disconnect(); throw new Error('Spotify sign-in could not be completed. Check your Client ID and redirect URI, then connect again.'); }
  const data = await response.json();
  if (epoch !== generation) throw new Error('Connection cancelled.');
  if (!data.access_token || !data.expires_in) throw new Error('Spotify returned an incomplete session. Please connect again.');
  const session = { scope: data.scope ?? old?.scope ?? '', access_token: data.access_token, refresh_token: data.refresh_token || old?.refresh_token, expires: Date.now() + data.expires_in * 1000, client: body.client_id };
  sessionStorage.setItem(TOKEN_KEY, JSON.stringify(session));
  return session.access_token;
}
export async function finishLogin() {
  const params = new URLSearchParams(location.search), pending = read(AUTH_KEY);
  // Cloudflare can canonicalize the callback rewrite to the homepage.
  const returnedToHome = location.pathname === '/' && pending && (params.has('code') || params.has('error'));
  if (location.pathname !== '/callback' && !returnedToHome) return false;
  history.replaceState({}, '', '/');
  sessionStorage.removeItem(AUTH_KEY);
  if (params.has('error')) throw new Error('Spotify connection was cancelled. Your demo room is still available.');
  if (!pending || params.get('state') !== pending.state || Date.now() - pending.created > 600000 || !params.get('code')) throw new Error('This sign-in link is invalid or expired. Start a new connection from this tab.');
  await tokenRequest({ grant_type: 'authorization_code', code: params.get('code'), redirect_uri: pending.redirect, client_id: pending.client, code_verifier: pending.verifier });
  clearCabinet();
  return true;
}
export async function accessToken(force = false) {
  const saved = read(TOKEN_KEY);
  if (!saved) throw new Error('Connect your Spotify account first.');
  if (!force && saved.expires > Date.now() + 60000) return saved.access_token;
  if (!refreshing) refreshing = tokenRequest({ grant_type: 'refresh_token', refresh_token: saved.refresh_token, client_id: saved.client }, saved).finally(() => { refreshing = null; });
  return refreshing;
}
export async function spotifyRequest(path, options = {}, retry = true) {
  if (!path.startsWith('/') || path.startsWith('//')) throw new Error('Invalid Spotify API path.');
  if (Date.now() < cooldown) throw new Error(authError(429, Math.ceil((cooldown - Date.now()) / 1000)));
  const token = await accessToken();
  const response = await fetch(`https://api.spotify.com/v1${path}`, { ...options, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, signal: requestTimeout(20000) });
  if (response.status === 401 && retry) { await accessToken(true); return spotifyRequest(path, options, false); }
  if (!response.ok) {
    const seconds = Number(response.headers.get('Retry-After')) || 30;
    if (response.status === 429) cooldown = Date.now() + seconds * 1000;
    throw new Error(authError(response.status, seconds));
  }
  if (response.status === 204 || (options.method === 'PUT' && path.startsWith('/me/player'))) return null;
  try { return await response.json(); } catch { throw new Error('Spotify returned an unreadable response. Please try again.'); }
}
let sdkPromise;
export function loadSDK() {
  if (window.Spotify) return Promise.resolve(window.Spotify);
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const fail = () => { clearTimeout(timer); script.remove(); sdkPromise = null; reject(new Error('Spotify player could not load. Check your connection or try Chrome or Edge.')); };
    const timer = setTimeout(fail, 20000);
    window.onSpotifyWebPlaybackSDKReady = () => { clearTimeout(timer); resolve(window.Spotify); };
    script.src = 'https://sdk.scdn.co/spotify-player.js'; script.async = true; script.onerror = fail; document.head.appendChild(script);
  });
  return sdkPromise;
}
