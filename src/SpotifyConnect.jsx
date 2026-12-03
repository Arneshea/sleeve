import React, { useEffect, useRef, useState } from 'react';
import { X, Disc3 } from 'lucide-react';
import { beginLogin, clientId, redirectUri } from './spotify-api';
import './spotify.css';

export default function SpotifyConnect({ onClose }) {
  const [id, setId] = useState(clientId), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const modal = useRef();
  useEffect(() => { const previous = document.activeElement; modal.current.showModal(); return () => previous?.focus(); }, []);
  async function submit(e) { e.preventDefault(); setBusy(true); setError(''); try { await beginLogin(id); } catch (err) { setError(err.message); setBusy(false); } }
  return <dialog className="spotify-connect" aria-labelledby="spotify-setup-title" ref={modal} onCancel={e => { e.preventDefault(); onClose(); }} onClick={e => { if (e.target === modal.current) onClose(); }}>
    <button className="icon-button close" onClick={onClose} aria-label="Close Spotify setup"><X/></button>
    <Disc3 size={34}/><h2 id="spotify-setup-title">Bring Spotify into your room.</h2><p>One-time setup for your private beta. You’ll sign in securely on Spotify.</p>
    <ol><li>Open the <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noreferrer">Spotify Developer Dashboard</a> and create an app. Select Web API and Web Playback SDK if prompted.</li><li>Add this exact redirect URI to the app settings:<code>{redirectUri()}</code></li><li>Copy the app’s <strong>Client ID</strong> below. Add your Spotify account under User Management if needed.</li></ol>
    <form onSubmit={submit}><label htmlFor="spotify-client">Client ID</label><input id="spotify-client" autoComplete="off" spellCheck="false" placeholder="32-character Client ID" value={id} onChange={e => setId(e.target.value)} required pattern="[a-fA-F0-9]{32}"/><small>Use the Client ID only. Never paste a Client Secret or password here.</small>
      <p className="permissions">Sleeve requests access to your saved albums, playlists and playback controls. It does not edit your playlists. Tokens stay in this browser tab’s session.</p>
      {error && <p className="spotify-error" role="alert">{error}</p>}<button className="spotify-primary" disabled={busy}>{busy ? 'Opening Spotify…' : 'Continue to Spotify'}</button>
    </form><p className="setup-footnote">Requires Premium. Development mode is limited to your app’s permitted test users. If Spotify does not offer app creation for your account, setup cannot proceed yet.</p>
  </dialog>;
}
