import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Disc3, Library, Search, X } from 'lucide-react';
import { beginLogin, clientId, spotifyRequest, hasAlbumAccess } from './spotify-api';
import './record-desk.css';

const playable = song => song?.uri?.startsWith('spotify:track:') && song.is_playable !== false;
const artist = song => song.artists?.map(item => item.name).join(', ') || '';
const colors = ['#bf8760', '#768da8', '#829779', '#b88081', '#bca675', '#8183a2'];
async function collectionPage(source) {
  const album = source.type === 'album';
  const path = album ? '/albums/' + source.id + '/tracks' : '/playlists/' + source.id + '/items';
  const page = await spotifyRequest(path + '?limit=50');
  return page.items.map(row => album ? { ...row, album: source } : row?.item || row?.track).filter(playable);
}

function Thumbnail({ item }) {
  const url = (item?.images || item?.album?.images)?.at(-1)?.url;
  return url ? <img src={url} alt="" loading="lazy"/> : <Disc3 aria-hidden="true" size={20}/>;
}

function Picker({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog className="desk-picker" ref={ref} aria-label={title} onCancel={close}
    onClick={e => { if (e.target === ref.current) close(); }}>
    <div className="picker-body"><div className="picker-heading"><h2>{title}</h2><button aria-label="Close" onClick={close}><X size={19}/></button></div>{children}</div>
  </dialog>;
}

export function TrackSearch({ play, busy }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [result, setResult] = useState({ songs: [], message: '' });
  useEffect(() => {
    if (!open || !query.trim()) return;
    let live = true;
    const timer = setTimeout(async () => {
      try {
        const data = await spotifyRequest('/search?' + new URLSearchParams({ q: query.trim(), type: 'track', limit: '10' }));
        const songs = data.tracks.items.filter(playable);
        if (live) setResult({ songs, message: songs.length ? '' : 'No matching songs.' });
      } catch (e) { if (live) setResult({ songs: [], message: e.message }); }
    }, 350);
    return () => { live = false; clearTimeout(timer); };
  }, [open, query]);
  function close() { setOpen(false); setQuery(''); setResult({ songs: [], message: '' }); }
  return <><button className="desk-search" onClick={() => setOpen(true)}><Search size={16}/> Search Spotify</button>
    {open && <Picker title="Search Spotify" close={close}><input type="search" autoFocus aria-label="Search Spotify tracks" placeholder="Song or artist" value={query}
      onChange={e => { setQuery(e.target.value); setResult({ songs: [], message: e.target.value.trim() ? 'Searching…' : '' }); }}/>
      <p role="status">{result.message}</p><div className="picker-list">{result.songs.map(song =>
        <button disabled={busy} key={song.uri} onClick={() => { close(); play({ uris: [song.uri] }); }}><Thumbnail item={song}/><span>{song.name}<small>{artist(song)}</small></span><span aria-hidden="true">▶</span></button>)}</div>
    </Picker>}</>;
}

function VinylRack({ songs, choose, busy, message, currentUri }) {
  const rail = useRef(null);
  const flight = useRef(null);
  useEffect(() => () => flight.current?.cancel(), []);
  const [edges, setEdges] = useState([true, true]);
  const [hover, setHover] = useState('');
  function measure() {
    const el = rail.current;
    if (el) setEdges([el.scrollLeft < 2, el.scrollLeft + el.clientWidth >= el.scrollWidth - 2]);
  }
  const sequence = songs.map(song => song.uri).join(',');
  useEffect(() => {
    const el = rail.current;
    el.scrollLeft = 0;
    setHover('');
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    return () => observer.disconnect();
  }, [sequence]);
  function slide(direction) {
    rail.current.scrollBy({ left: direction * rail.current.clientWidth * .8,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }
  function showTitle(button, label) {
    const box = button.getBoundingClientRect();
    const rack = rail.current.parentElement.getBoundingClientRect();
    setHover({ label, x: box.left + box.width / 2 - rack.left });
  }
  async function liftRecord(button, song, index) {
    const disc = button.querySelector('.grooved-disc');
    const wall = button.closest('.spotify-room').querySelector('.spotify-wall-record .static-vinyl');
    const from = disc.getBoundingClientRect();
    const copy = disc.cloneNode(true);
    const paper = button.style.getPropertyValue('--paper');
    setHover('');
    const playback = choose(song, index);
    if (!wall.isConnected || !copy.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return playback;
    flight.current?.cancel();
    const to = wall.getBoundingClientRect();
    copy.classList.add('travelling-record');
    Object.assign(copy.style, { left: to.left + 'px', top: to.top + 'px', width: to.width + 'px', height: to.height + 'px' });
    copy.style.setProperty('--paper', paper);
    document.body.append(copy);
    const x = from.left + from.width / 2 - to.left - to.width / 2;
    const y = from.top + from.height / 2 - to.top - to.height / 2;
    const origin = `translate(${x}px,${y}px) scale(${from.width/to.width},${from.height/to.height}) rotate(-12deg)`;
    const lifted = `translate(${x*.24}px,${y*.22-10}px) scale(.9) rotate(4deg)`;
    const moving = copy.animate([{ transform:origin }, { transform:lifted }],
      { duration:420, easing:'cubic-bezier(.22,.68,.28,1)', fill:'both' });
    flight.current = moving;
    try {
      const [started] = await Promise.all([playback, moving.finished]);
      if (!wall.isConnected || flight.current !== moving) return;
      const landing = copy.animate([{ transform:lifted, opacity:1 },
        { transform:started ? 'none' : origin, opacity:0 }],
        { duration:320, easing:'ease-in-out', fill:'both' });
      flight.current = landing;
      await landing.finished;
    } catch (error) {
      if (error.name !== 'AbortError') throw error;
    } finally {
      copy.remove();
    }
  }
  return <div className="vinyl-rack">
    <button className="rack-arrow" aria-label="Slide records left" disabled={edges[0]} onClick={() => slide(-1)}><ChevronLeft/></button>
    <div className="vinyl-rail" ref={rail} onScroll={() => { measure(); setHover(''); }} aria-label="Song records">
      {songs.map((song, i) => {
        const label = song.name + ' · ' + artist(song);
        return <button key={song.uri + i} className="vinyl-spine" style={{ '--paper': colors[i % colors.length] }}
          aria-current={i === 0 && song.uri === currentUri ? 'true' : undefined}
          aria-label={'Play ' + label} disabled={busy} onClick={event => liftRecord(event.currentTarget, song, i)}
          onMouseEnter={e => showTitle(e.currentTarget, label)} onMouseLeave={() => setHover('')} onFocus={e => showTitle(e.currentTarget, label)} onBlur={() => setHover('')}>
          <i className="grooved-disc" aria-hidden="true"><i className="disc-label"><Thumbnail item={song}/></i></i></button>;
      })}
      {!songs.length && <p className="rack-empty" role="status">{message}</p>}
    </div>
    <button className="rack-arrow" aria-label="Slide records right" disabled={edges[1]} onClick={() => slide(1)}><ChevronRight/></button>
    {hover && <span className="spine-caption" style={{left: hover.x}}>{hover.label}</span>}
  </div>;
}

async function loadLibrary(path, append, live) {
  for (let offset = 0; live(); offset += 50) {
    const page = await spotifyRequest(path + '?limit=50&offset=' + offset);
    if (!live()) return;
    append(page.items.filter(Boolean));
    if (!page.next || !page.items.length) return;
  }
}

export default function RecordDesk({ state, play, chooseQueuedSong, busy, reconnect, device }) {
  const [collections, setCollections] = useState([]);
  const [notices, setNotices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const [others, setOthers] = useState(false);
  const [filter, setFilter] = useState('');
  const [sort, setSort] = useState('recent');
  const [recent, setRecent] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem('sleeve.drawer-use')) || {}; } catch { return {}; }
  });
  const [snapshot, setSnapshot] = useState(null);
  const [queueVersion, setQueueVersion] = useState(0);
  const current = state?.track_window?.current_track;
  const context = state?.context?.uri;
  const nextUri = state?.track_window?.next_tracks?.[0]?.uri;
  useEffect(() => {
    let live = true;
    setCollections([]); setNotices([]); setLoading(true);
    const append = rows => setCollections(previous => [...previous, ...rows.filter(row => row?.uri)]);
    const read = (path, convert) => loadLibrary(path, rows => append(rows.map(convert)), () => live)
      .catch(e => { if (live) setNotices(prior => [...prior, e.message]); });
    const tasks = [read('/me/playlists', row => row)];
    if (hasAlbumAccess()) tasks.push(read('/me/albums', row => row.album && { ...row.album, savedAt: row.added_at }));
    Promise.all(tasks).then(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [reload]);

  useEffect(() => {
    let live = true, pending = false;
    async function sync() {
      if (document.hidden || pending) return;
      pending = true;
      try {
        const data = await spotifyRequest('/me/player/queue');
        if (live) setSnapshot(data);
      } catch { if (live) setSnapshot(null); }
      finally { pending = false; }
    }
    sync();
    const timer = setInterval(sync, 30000);
    document.addEventListener('visibilitychange', sync);
    return () => { live = false; clearInterval(timer); document.removeEventListener('visibilitychange', sync); };
  }, [current?.uri, nextUri, context, queueVersion]);
  const useSnapshot = current && snapshot?.currently_playing?.uri === current.uri;
  const songs = (useSnapshot ? [snapshot.currently_playing, ...(snapshot.queue || [])] :
    [current, ...(state?.track_window?.next_tracks || [])]).filter(playable);
  const ranked = [...collections].sort((a, b) => {
    if (sort === 'name') return a.name.localeCompare(b.name);
    const used = (recent[b.uri] || 0) - (recent[a.uri] || 0);
    if (sort === 'recent' && used) return used;
    return (Date.parse(b.savedAt) || 0) - (Date.parse(a.savedAt) || 0);
  });
  const drawers = ranked.slice(0, 5);
  const previewSource = songs.length ? null : drawers[0];
  const [preview, setPreview] = useState({ uri: '', songs: [] });
  useEffect(() => {
    if (!previewSource) return;
    let live = true;
    collectionPage(previewSource).then(records => {
      if (live) setPreview({ uri: previewSource.uri, songs: records });
    }).catch(() => { if (live) setPreview({ uri: previewSource.uri, songs: [] }); });
    return () => { live = false; };
  }, [previewSource?.uri, reload]);
  const previewSongs = previewSource && previewSource.uri === preview.uri ? preview.songs : [];
  const [chosen, setChosen] = useState('');
  const selected = state ? context : chosen;
  async function openDrawer(item, trackUri) {
    setOthers(false);
    const selection = { context_uri: item.uri };
    const known = trackUri || (preview.uri === item.uri && preview.songs[0]?.uri);
    if (known) selection.offset = { uri: known };
    if (!await play(selection, known ? undefined : async () => (await collectionPage(item))[0]?.uri)) return;
    setChosen(item.uri);
    const history = { ...recent, [item.uri]: Date.now() };
    setRecent(history);
    try { sessionStorage.setItem('sleeve.drawer-use', JSON.stringify(history)); } catch {}
    setQueueVersion(v => v + 1);
    return true;
  }
  return <section className="library" aria-label="Record cabinet">
    <VinylRack songs={songs.length ? songs : previewSongs} busy={busy} currentUri={current?.uri || snapshot?.currently_playing?.uri}
      message={loading ? 'Loading your library…' : 'Open a drawer or search for a song'}
      choose={(song, index) => songs.length ? chooseQueuedSong(songs, index) : openDrawer(previewSource, song.uri)}/>
    <div className="shelf-edge"/><div className="cabinet collection-cabinet">
      {Array.from({ length: 5 }, (_, index) => {
        const item = drawers[index];
        return <button key={item?.uri || index} className={'drawer collection-drawer' + (item && selected === item.uri ? ' pulled' : '')}
          disabled={!item || busy} aria-pressed={!!item && selected === item.uri} title={item?.name} onClick={() => openDrawer(item)}>
          <span className="drawer-face"><Thumbnail item={item}/><span>{item?.name || (loading ? 'Loading…' : 'Empty')}</span></span><i className="handle"/></button>;
      })}
      <button className={'drawer collection-drawer' + (others || (selected && !drawers.some(row => row.uri === selected) && collections.some(row => row.uri === selected)) ? ' pulled' : '')}
        onClick={() => { setFilter(''); setOthers(true); }}><span className="drawer-face"><Library size={19}/>Others</span><i className="handle"/></button>
    </div><div className="legs"><i/><i/></div>
    {others && <Picker title="Albums & playlists" close={() => setOthers(false)}>
      <input type="search" autoFocus placeholder="Find in your library" aria-label="Filter library" value={filter} onChange={e => setFilter(e.target.value)}/>
      <div className="picker-tools"><select aria-label="Drawer order" value={sort} onChange={e => setSort(e.target.value)}>
        <option value="recent">Recently used in Sleeve</option><option value="added">Recently saved albums first</option><option value="name">Title A–Z</option></select>
        <button onClick={() => setReload(v => v + 1)} disabled={loading}>Refresh</button></div>
      {!hasAlbumAccess() && <button className="grant-albums" onClick={() => beginLogin(clientId()).catch(e => setNotices([e.message]))}>Connect saved albums to Sleeve</button>}
      {notices.map((notice, i) => <p key={i} role="alert">{notice}</p>)}
      <div className="picker-list">{ranked.filter(row => row.name.toLowerCase().includes(filter.toLowerCase())).map(item =>
        <button key={item.uri} disabled={busy} onClick={() => openDrawer(item)}><Thumbnail item={item}/><span>{item.name}<small>{item.type}</small></span></button>)}</div>
      {!ranked.some(row => row.name.toLowerCase().includes(filter.toLowerCase())) && <p>{loading ? 'Loading library…' : 'No matching albums or playlists.'}</p>}
      {!device && <button onClick={reconnect}>Reconnect player</button>}
    </Picker>}
  </section>;
}
