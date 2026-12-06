import { usePlaybackShortcut } from './usePlaybackShortcut.js';
import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { usePreference, useRoomLighting } from './room-preferences';
import { Play, Pause, SkipBack, SkipForward, Volume2, Heart, Shuffle, Repeat2, X, Plus, Music2, Disc3, ChevronLeft, ChevronRight } from 'lucide-react';
import './style.css';
import './room.css';
import SpotifyConnect from './SpotifyConnect';
import SpotifyRoom from './SpotifyRoom';
import { beginLogin, finishLogin, hasSession } from './spotify-api';
import RoomAtmosphere from './RoomAtmosphere';
import RecordBoard from './RecordBoard';
import { CollectionButton, TrackList } from './CollectionPicker';

const records = [
  { title: 'A softer kind of morning', artist: 'The Sunday Sessions', color: '#b55336', accent: '#efc69b', collection: 'Slow mornings', duration: 234 },
  { title: 'Somewhere, elsewhere', artist: 'Parallel People', color: '#4c6972', accent: '#b6cccb', collection: 'After hours', duration: 198 },
  { title: 'Nothing in particular', artist: 'Soft Focus', color: '#75815a', accent: '#d5ddbd', collection: 'Slow mornings', duration: 267 },
  { title: 'Blue hour', artist: 'Still Life', color: '#595d8a', accent: '#c2b5d4', collection: 'After hours', duration: 212 },
  { title: 'Windows down', artist: 'Day Trip Radio', color: '#c59036', accent: '#f0daa0', collection: 'Out of office', duration: 185 },
  { title: 'Almost home', artist: 'Small Hours', color: '#946567', accent: '#e6c4b4', collection: 'On repeat', duration: 246 },
];
const collections = ['All records', 'Slow mornings', 'After hours', 'Out of office', 'On repeat', 'Favorites'];
const time = value => `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, '0')}`;

function RecordScene() { return <div className="pixel-disc" aria-hidden="true"><i/></div>; }
function Cover({ record, small = false }) {
  return <div className={`cover ${small ? 'small-cover' : ''}`} style={{ '--cover': record.color, '--ink': record.accent }}>
    <div className="cover-top"><span>stereo / independent sounds</span><span>33⅓</span></div>
    <div className="cover-art"><i/><i/><i/><i/></div>
    <div className="cover-bottom"><span>{record.title}</span><small>{record.artist}</small></div>
  </div>;
}
function App() {
  const [spotifyConnected, setSpotifyConnected] = useState(hasSession);
  const [selected, setSelected] = useState(0), [playing, setPlaying] = useState(false), [progress, setProgress] = useState(0);
  const [night, toggleLighting] = useRoomLighting();
  const [collection, setCollection] = useState('All records'), [favorites, setFavorites] = usePreference('favorites', []);
  const [browsing, setBrowsing] = useState('');
  const [shuffle, setShuffle] = useState(false), [repeat, setRepeat] = useState(false), [volume, setVolume] = usePreference('volume', .65);
  const [dialog, setDialog] = useState(false), [notice, setNotice] = useState(''), [local, setLocal] = useState(null);
  const [reduced, setReduced] = useState(false);
  const audio = useRef(null), fileInput = useRef(null), closeButton = useRef(null), dialogOpener = useRef(null);
  const record = local || records[selected];
  const duration = record.duration || 0;
  useEffect(() => { finishLogin().then(connected => { if (connected) { setPlaying(false); setLocal(null); setSpotifyConnected(true); } }).catch(e => setNotice(e.message)); }, []);
  useEffect(() => { const m = matchMedia('(prefers-reduced-motion: reduce)'); setReduced(m.matches); const change = () => setReduced(m.matches); m.addEventListener('change', change); return () => m.removeEventListener('change', change); }, []);
  useEffect(() => { if (!notice) return; const id = setTimeout(() => setNotice(''), 5000); return () => clearTimeout(id); }, [notice]);
  useEffect(() => { if (audio.current) audio.current.volume = volume; }, [volume, local]);
  useEffect(() => { if (!local) return; return () => URL.revokeObjectURL(local.url); }, [local?.url]);
  useEffect(() => { if (dialog) closeButton.current?.focus(); }, [dialog]);
  useEffect(() => {
    if (!playing || local) return;
    const id = setInterval(() => setProgress(p => Math.min(p + 1, duration)), 1000);
    return () => clearInterval(id);
  }, [playing, local, duration]);
  useEffect(() => { if (!local && progress >= duration && duration) { if (repeat) setProgress(0); else advance(1); } }, [progress, duration]);
  const choose = index => { audio.current?.pause(); setLocal(null); setSelected(index); setProgress(0); };
  function advance(direction) {
    if (!visible.length) return;
    const at = visible.findIndex(r => r.index === selected);
    const step = shuffle ? 1 + Math.floor(Math.random() * (visible.length - 1)) : direction;
    choose(visible[(at + step + visible.length) % visible.length].index);
  }
  async function toggle() {
    if (local && audio.current) {
      if (playing) audio.current.pause();
      else { try { await audio.current.play(); } catch { setNotice('This audio file could not be played. Try an MP3 or WAV file.'); setPlaying(false); } }
    } else setPlaying(!playing);
  }
  function seek(value) { setProgress(value); if (local && audio.current) audio.current.currentTime = value; }
  function loadAudio(event) {
    const file = event.target.files?.[0]; if (!file) return;
    audio.current?.pause(); setPlaying(false); setProgress(0);
    setLocal({ title: file.name.replace(/\.[^.]+$/, ''), artist: 'Your local collection', color: '#527568', accent: '#c9ddd0', duration: 0, url: URL.createObjectURL(file) });
    setNotice('Loaded locally. Your file never leaves this browser.'); event.target.value = '';
  }
  const recordsFor = name => records.map((r, index) => ({ ...r, index })).filter(r =>
    name === 'All records' || (name === 'Favorites' ? favorites.includes(r.index) : r.collection === name));
  const visible = recordsFor(collection);
  const drawerTracks = recordsFor(browsing).map((r, position) => ({ ...r, position, name:r.title, playable:true }));
  function playDrawer(name, index = recordsFor(name)[0]?.index) {
    if (index == null) { setBrowsing(name); return; }
    setBrowsing(''); setCollection(name); choose(index); setPlaying(true);
  }
  const closeDialog = () => { setDialog(false); dialogOpener.current?.focus(); };
  const [connecting, setConnecting] = useState(false);
  async function connectSpotify() {
    const id = import.meta.env.VITE_SPOTIFY_CLIENT_ID;
    if (!id) {
      setDialog(true);
      return;
    }
    setConnecting(true);
    setNotice('');
    try {
      await beginLogin(id);
    } catch (error) {
      setNotice(error.message);
      setConnecting(false);
    }
  }
  const playButton = usePlaybackShortcut(!spotifyConnected && !dialog);
  if (spotifyConnected) return <SpotifyRoom onDisconnect={() => { setSpotifyConnected(false); setPlaying(false); setProgress(0); }}/ >;
  return <div className={`app ${night ? 'night' : ''}`}>
    <RoomAtmosphere night={night}/>
    <header><a className="brand" href="#" aria-label="Sleeve home"><Disc3 size={25}/> sleeve<span>your listening room</span></a><button className="connect" ref={dialogOpener} onClick={connectSpotify} disabled={connecting}><span className="spotify-mark">≋</span> {connecting ? 'Opening Spotify…' : 'Connect Spotify'}</button></header>
    <main>
      <div className="room-heading"><span className="eyebrow">A little space to tune out.</span><h1>Make yourself at home.</h1><p>Pick a record. Find your favorite corner. Stay a while.</p></div>
      <button className="pull-switch" onClick={toggleLighting} aria-label={night ? 'Switch to day mode' : 'Switch to night mode'} aria-pressed={night}><span className="cord"/><span className="pull"/><span className="switch-hint">{night ? 'lights on' : 'lights out'}</span></button>
      <section className="listening" aria-label="Now playing">
        <div className="side-note"><span className="little-line"/> A slower pace.<br/>A better soundtrack.</div>
        <div className="record-object"><RecordBoard color={record.color}/><div className="vinyl"><RecordScene playing={playing} record={record} reduced={reduced}/></div><div className="sleeve"><Cover record={record}/></div><div className="object-shadow"/></div>
        <div className="edition"><span>{local ? 'Your own sounds' : 'The demo collection'}</span><strong>Vol. 001</strong><small>{local ? 'Private, local playback' : 'Original artwork · sample titles'}</small></div>
      </section>
      <section className="player" aria-label="Playback controls">
        <div className="track-heading"><div><h2>{record.title}</h2><p>{record.artist}</p></div><button className={`icon-button favorite ${favorites.includes(selected) && !local ? 'active' : ''}`} aria-label="Favorite record" aria-pressed={favorites.includes(selected) && !local} disabled={!!local} onClick={() => setFavorites(f => f.includes(selected) ? f.filter(i => i !== selected) : [...f, selected])}><Heart size={18}/></button></div>
        <div className="transport">
          <button className={`icon-button ${repeat ? 'active' : ''}`} aria-label="Repeat" aria-pressed={repeat} onClick={() => setRepeat(!repeat)}><Repeat2 size={18}/></button>
          <button className="icon-button" aria-label="Previous record" onClick={() => advance(-1)}><SkipBack size={21}/></button>
          <button className="play" ref={playButton} onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}>{playing ? <Pause size={23} fill="currentColor"/> : <Play size={23} fill="currentColor"/>}</button>
          <button className="icon-button" aria-label="Next record" onClick={() => advance(1)}><SkipForward size={21}/></button>
          <button className={`icon-button ${shuffle ? 'active' : ''}`} aria-label="Shuffle" aria-pressed={shuffle} disabled={!!local} onClick={() => setShuffle(!shuffle)}><Shuffle size={17}/></button>
        </div>
        <div className="timeline"><span>{time(progress)}</span><input aria-label="Seek" type="range" min="0" max={duration || 1} value={progress} onChange={e => seek(Number(e.target.value))} disabled={!duration}/><span>{time(duration)}</span></div>
        <div className="playback-status"><span>{local ? 'Local audio' : 'Demo mode · no audio'}</span><label><Volume2 size={15}/><input aria-label="Volume" type="range" min="0" max="1" step=".01" value={volume} onChange={e => setVolume(Number(e.target.value))}/></label></div>
      </section>
      <section className="library" aria-label="Record collection"><div className="library-heading"><div><span className="eyebrow">On your shelf</span><h2>{collection}</h2></div><div className="library-actions"><span>{visible.length} records</span><button className="icon-button" onClick={() => fileInput.current?.click()} aria-label="Open local audio"><Plus size={20}/></button></div></div>
        <div className="record-shelf">{visible.length ? visible.map(r => <button key={r.index} onClick={() => choose(r.index)} className={`shelf-record ${!local && selected === r.index ? 'selected' : ''}`} aria-label={`Select ${r.title}`} aria-pressed={!local && selected === r.index}><Cover record={r} small/><span className="record-caption">{r.title}</span></button>) : <div className="empty"><Heart size={24}/><p>A shelf for your favorites.</p><small>Tap the heart on a record to keep it here.</small></div>}</div>
        <div className="shelf-edge"/><div className="cabinet">{collections.map((name, i) => <CollectionButton className={`drawer ${(browsing || collection) === name ? 'open' : ''}`} key={name} onBrowse={() => setBrowsing(name)} onPlay={() => playDrawer(name)} aria-pressed={(browsing || collection) === name}><span className="drawer-label"><small>{String(i + 1).padStart(2, '0')}</small>{name}</span><span className="handle"/></CollectionButton>)}</div><div className="legs"><i/><i/></div>
      </section>
      <footer><span><span className="footer-disc">◉</span> Less scrolling. More listening.</span><button onClick={() => fileInput.current?.click()}><Music2 size={15}/> Bring your own music</button><a href="/privacy.html" target="_blank" rel="noreferrer">Privacy & controls</a></footer>
    </main>
    <input ref={fileInput} type="file" accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac" hidden onChange={loadAudio}/>
    {local && <audio ref={audio} src={local.url} loop={repeat} onLoadedMetadata={e => { const d = e.currentTarget.duration; if (Number.isFinite(d)) setLocal(r => ({ ...r, duration: d })); }} onTimeUpdate={e => setProgress(e.currentTarget.currentTime)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} onError={() => { setPlaying(false); setNotice('Unable to read this audio format. Try an MP3 or WAV file.'); }}/ >}
    {notice && <div className="toast" role="status">{notice}</div>}
    {dialog && <SpotifyConnect onClose={closeDialog}/>}
    {browsing && <TrackList title={browsing} close={() => setBrowsing('')} tracks={drawerTracks}
      disabled={!drawerTracks.length} status={drawerTracks.length ? '' : 'This drawer is empty.'}
      play={track => playDrawer(browsing, track?.index)}/>}
  </div>;
}
createRoot(document.getElementById('root')).render(<App/>);
