import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Disc3, Library, Search } from 'lucide-react';
import { CollectionButton, Picker, TrackList } from './CollectionPicker';
import { beginLogin, clientId, spotifyRequest, hasAlbumAccess } from './spotify-api';
import './record-desk.css';
import { moveSleeve } from './queue-order';

const playable = song => song?.uri?.startsWith('spotify:track:') && song.is_playable !== false;
const artist = song => song.artists?.map(item => item.name).join(', ') || '';
const colors = ['#bf8760', '#768da8', '#829779', '#b88081', '#bca675', '#8183a2'];
const searchKinds = { track:'Songs', album:'Albums', playlist:'Playlists', artist:'Artists' };
function resultSubtitle(item) {
  if (item.type === 'artist') return 'Artist';
  if (item.type === 'playlist') return ['Playlist', item.owner?.display_name].filter(Boolean).join(' · ');
  return [item.type === 'album' ? 'Album' : 'Song', artist(item)].filter(Boolean).join(' · ');
}
async function collectionPage(source, offset = 0) {
  if (source.type === 'artist') {
    const params = new URLSearchParams({ q:'artist:' + source.name, type:'track', limit:'10', offset:String(offset) });
    const { tracks } = await spotifyRequest('/search?' + params);
    return {
      songs:tracks.items.map(track => track?.artists?.some(artist => artist.id === source.id) ? track : null),
      next:tracks.next && tracks.items.length ? offset + tracks.items.length : null,
    };
  }
  const album = source.type === 'album';
  const path = album ? '/albums/' + source.id + '/tracks' : '/playlists/' + source.id + '/items';
  const page = await spotifyRequest(path + '?limit=50&offset=' + offset);
  return {
    songs: page.items.map(row => album ? { ...row, album:source } : row?.item || row?.track),
    next: page.next && page.items.length ? offset + page.items.length : null,
  };
}

export async function firstCollectionTrack(item) {
  const page = await collectionPage(item);
  return page.songs.find(playable)?.uri;
}

function Thumbnail({ item }) {
  const images = item?.images || item?.album?.images || [];
  const url = images[images.length - 1]?.url;
  return url ? <img src={url} alt="" loading="lazy"/> : <Disc3 aria-hidden="true" size={20}/>;
}

export function CollectionTracks({ item, close, back, onPlay, busy, device, reconnect }) {
  const [tracks, setTracks] = useState([]);
  const [offset, setOffset] = useState(0);
  const [next, setNext] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let live = true;
    setLoading(true); setError('');
    collectionPage(item, offset).then(page => {
      if (!live) return;
      const rows = page.songs.map((song, i) => ({
        position:offset + i, name:song?.name || 'Unavailable track', artist:artist(song || {}),
        playable:playable(song), uri:song?.uri,
      }));
      setTracks(prior => [...prior, ...(item.type === 'artist' ? rows.filter(row => row.playable) : rows)]);
      setNext(page.next);
    }).catch(e => { if (live) setError('Spotify could not show these tracks. ' + e.message); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [item, offset, retry]);
  const empty = !loading && !error && !tracks.length;
  return <TrackList title={item.name} close={close} back={back} tracks={tracks} disabled={!device || busy || empty}
    play={track => {
      close();
      if (item.type === 'artist' && !track) onPlay(item);
      else onPlay(item, track || tracks.find(row => row.playable));
    }}
    status={error || (loading ? 'Loading songs…' : empty ? 'This collection is empty.' : '')}
    footer={<>{error && <button onClick={() => setRetry(n => n + 1)}>Retry track list</button>}
      {!loading && !error && next !== null && <button onClick={() => setOffset(next)}>More songs</button>}
      {!device && reconnect && <button onClick={reconnect}>Reconnect player</button>}</>}/>;
}

export function TrackSearch({ onSelect, busy, device }) {
  const [browsing, setBrowsing] = useState(null);
  const resultScroll = useRef(0);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('all');
  const [result, setResult] = useState({ items: [], message: '' });
  useEffect(() => {
    if (!open || !query.trim()) return;
    let live = true;
    const timer = setTimeout(async () => {
      try {
        const data = await spotifyRequest('/search?' + new URLSearchParams({ q: query.trim(), type: Object.keys(searchKinds).join(','), limit: '10' }));
        const groups = Object.keys(searchKinds).map(type => (data[type + 's']?.items || [])
          .filter(item => item?.uri && (type !== 'track' || playable(item))));
        const items = Array.from({ length:10 }, (_, i) => groups.map(group => group[i]).filter(Boolean)).flat();
        if (live) setResult({ items, message: items.length ? '' : 'No matches.' });
      } catch (e) { if (live) setResult({ items: [], message: e.message }); }
    }, 350);
    return () => { live = false; clearTimeout(timer); };
  }, [open, query]);
  function close() {
    setOpen(false); setBrowsing(null); setQuery(''); setKind('all');
    setResult({ items: [], message: '' }); resultScroll.current = 0;
  }
  const visible = result.items.filter(item => kind === 'all' || item.type === kind);
  return <><button className="desk-search" onClick={() => setOpen(true)}><Search size={16}/> Search Spotify</button>
    {browsing && <CollectionTracks key={browsing.uri} item={browsing} close={close} back={() => setBrowsing(null)}
      onPlay={onSelect} busy={busy} device={device}/>}
    {open && !browsing && <Picker title="Search Spotify" close={close}><input type="search" autoFocus aria-label="Search songs, albums, playlists and artists" placeholder="Song, album, playlist or artist" value={query}
      onChange={e => { setQuery(e.target.value); setResult({ items: [], message: e.target.value.trim() ? 'Searching…' : '' }); }}/>
      <div className="search-kinds" role="group" aria-label="Result type">{Object.entries({ all:'All', ...searchKinds }).map(([type, name]) =>
        <button key={type} aria-pressed={type === kind} onClick={() => setKind(type)}>{name}</button>)}</div>
      <p role="status">{result.message || (result.items.length && !visible.length ? 'No matching ' + searchKinds[kind].toLowerCase() + '.' : '')}</p>
      <div className="picker-list" ref={node => { if (node) node.scrollTop = resultScroll.current; }}
        onScroll={event => { resultScroll.current = event.currentTarget.scrollTop; }}>{visible.map(item => {
        const collection = item.type !== 'track';
        const label = <><Thumbnail item={item}/><span>{item.name}<small>{resultSubtitle(item)}</small></span>
          <span aria-hidden="true">{collection ? '›' : '▶'}</span></>;
        const browse = () => setBrowsing(item);
        const start = () => { close(); onSelect(item); };
        return collection
          ? <CollectionButton key={item.uri} disabled={busy} onBrowse={browse} onPlay={device ? start : browse}
              aria-label={'Browse ' + item.type + ' ' + item.name}>{label}</CollectionButton>
          : <button key={item.uri} disabled={busy || !device} aria-label={'Play ' + item.type + ' ' + item.name} onClick={start}>{label}</button>;
      })}</div>
    </Picker>}</>;
}

function VinylRack({ songs, choose, move, remove, busy, message, currentUri, browseMore }) {
  const rail = useRef(null);
  const slideTarget = useRef(null);
  const gesture = useRef(null);
  const suppressClick = useRef(false);
  const [drag, setDrag] = useState(null);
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
    setHover('');
    slideTarget.current = null;
    setDrag(null);
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    return () => observer.disconnect();
  }, [sequence]);
  useEffect(() => () => {
    cancelAnimationFrame(gesture.current?.frame);
    gesture.current?.firebox?.classList.remove('fire-drop-ready');
    gesture.current?.board?.classList.remove('board-drop-ready');
    gesture.current?.copy?.remove();
    gesture.current = null;
  }, [sequence]);
  function updateDrag(g) {
    const containsPointer = element => {
      const box = element?.getBoundingClientRect();
      return !!box && g.x >= box.left && g.x <= box.right && g.y >= box.top && g.y <= box.bottom;
    };
    g.overFire = containsPointer(g.firebox);
    g.overBoard = containsPointer(g.board);
    g.firebox?.classList.toggle('fire-drop-ready', g.overFire);
    g.board?.classList.toggle('board-drop-ready', g.overBoard);
    const delta = g.x - g.start + rail.current.scrollLeft - g.scroll;
    const to = Math.max(currentUri ? 1 : 0, Math.min(songs.length - 1, g.from + Math.round(delta / g.stride)));
    g.copy.style.transform = `translate3d(${g.x-g.start}px,${g.y-g.startY-9}px,0) scale(1.08) rotate(-3deg)`;
    const overTarget = g.overFire || g.overBoard;
    if (g.to !== to || overTarget !== g.overTarget) {
      g.to = to;
      g.overTarget = overTarget;
      setDrag({ from:g.from, to:overTarget ? g.from : to, stride:g.stride, sequence });
    }
  }
  function trackPointer() {
    const g = gesture.current;
    if (!g?.active) return;
    const el = rail.current;
    const box = el.getBoundingClientRect();
    if (g.y >= box.top && g.y <= box.bottom) {
      if (g.x < box.left + 20) el.scrollLeft -= 6;
      if (g.x > box.right - 20) el.scrollLeft += 6;
    }
    updateDrag(g);
    g.frame = requestAnimationFrame(trackPointer);
  }
  function pointerDown(e, from) {
    if (!e.isPrimary || e.button !== 0) return;
    suppressClick.current = false;
    if (drag || (from === 0 && currentUri)) return;
    const el = rail.current;
    const room = el.closest('.spotify-room');
    gesture.current = { from, to:from, start:e.clientX, startY:e.clientY, x:e.clientX, y:e.clientY, id:e.pointerId, sequence,
      firebox:currentUri ? room?.querySelector('.firebox') : null,
      board:room?.querySelector('.spotify-wall-record .record-board'),
      scroll:el.scrollLeft, stride:Math.max(1, (el.children[1] || el.children[0]).offsetLeft - el.children[0].offsetLeft), button:e.currentTarget };
  }
  function pointerMove(e) {
    const g = gesture.current;
    if (!g || e.pointerId !== g.id) return;
    g.x = e.clientX;
    g.y = e.clientY;
    if (g.active || Math.hypot(g.x - g.start, g.y - g.startY) < 6) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    g.active = true;
    suppressClick.current = true;
    setHover('');
    const jacket = g.button.querySelector('.record-jacket');
    const rect = jacket.getBoundingClientRect();
    g.copy = jacket.cloneNode(true);
    g.copy.classList.add('carried-jacket');
    Object.assign(g.copy.style, { left:rect.left+'px', top:rect.top+'px', width:rect.width+'px', height:rect.height+'px' });
    g.copy.style.setProperty('--paper', g.button.style.getPropertyValue('--paper'));
    document.body.append(g.copy);
    setDrag({ from:g.from, to:g.from, stride:g.stride, sequence });
    trackPointer();
  }
  async function finishDrag(e, commit) {
    const g = gesture.current;
    if (!g || e.pointerId !== g.id) return;
    cancelAnimationFrame(g.frame);
    gesture.current = null;
    if (commit && g.active) { g.x=e.clientX; g.y=e.clientY; updateDrag(g); }
    g.firebox?.classList.remove('fire-drop-ready');
    g.board?.classList.remove('board-drop-ready');
    if (commit && g.active && !busy && sequence === g.sequence && g.overBoard) {
      const from = g.copy.getBoundingClientRect();
      g.copy.remove();
      setDrag(null);
      await liftRecord(g.button, songs[g.from], g.from, from);
      return;
    }
    if (commit && g.active && !busy && sequence === g.sequence && g.overFire) {
      try {
        if (await remove(g.from)) burnSleeve(g);
        else g.copy.remove();
      } finally {
        setDrag(null);
      }
      return;
    }
    const rack = rail.current.getBoundingClientRect();
    const onRack = g.x >= rack.left && g.x <= rack.right && g.y >= rack.top - 30 && g.y <= rack.bottom;
    const drop = commit && onRack && g.active && !busy && sequence === g.sequence && g.from !== g.to;
    if (g.copy) {
      const dx = ((drop ? g.to : g.from) - g.from) * g.stride + g.scroll - rail.current.scrollLeft;
      const goal = `translateX(${dx}px)`;
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const settle = g.copy.animate([{ transform:g.copy.style.transform }, { transform:goal }], {duration:140, easing:'ease-out', fill:'both'});
        settle.finished.catch(() => {}).finally(() => g.copy.remove());
      } else g.copy.remove();
    }
    try {
      if (drop) {
        setDrag({ from:g.from, to:g.to, stride:g.stride, sequence, settling:true });
        await move(g.from, g.to);
      }
    } finally { setDrag(null); }
  }
  function burnSleeve(g) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !g.firebox.isConnected) {
      g.copy.remove();
      return;
    }
    const fire = g.firebox.getBoundingClientRect();
    const sleeve = g.copy.getBoundingClientRect();
    const x = g.x - g.start + fire.left + (fire.width - sleeve.width) / 2 - sleeve.left;
    const y = g.y - g.startY - 9 + fire.top + fire.height * .68 - sleeve.height / 2 - sleeve.top;
    const animation = g.copy.animate([
      { transform:g.copy.style.transform },
      { transform:`translate(${x}px,${y}px) rotate(18deg) scale(.5)`, filter:'brightness(1.5) sepia(1)', offset:.45 },
      { transform:`translate(${x}px,${y + 10}px) rotate(26deg) scale(.15)`, filter:'brightness(.2)', opacity:0 },
    ], { duration:420, easing:'ease-in', fill:'both' });
    const smoke = document.createElement('span');
    smoke.className = 'sleeve-smoke';
    smoke.setAttribute('aria-hidden', 'true');
    Object.assign(smoke.style, { left:fire.left + fire.width / 2 + 'px', top:fire.top + fire.height * .68 + 'px' });
    document.body.append(smoke);
    smoke.addEventListener('animationend', () => smoke.remove(), { once:true });
    animation.finished.catch(() => {}).finally(() => g.copy.remove());
  }
  function slide(direction) {
    const el = rail.current;
    if (songs.length < 2) return;
    const stride = el.children[1].offsetLeft - el.children[0].offsetLeft;
    const start = slideTarget.current ?? el.scrollLeft;
    slideTarget.current = Math.min(el.scrollWidth - el.clientWidth, Math.max(0, start + direction * stride));
    el.scrollTo({ left: slideTarget.current,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }
  function showTitle(button, label) {
    const box = button.getBoundingClientRect();
    const rack = rail.current.parentElement.getBoundingClientRect();
    setHover({ label, x: box.left + box.width / 2 - rack.left });
  }
  async function liftRecord(button, song, index, dropOrigin) {
    const jacket = button.querySelector('.record-jacket');
    const wall = button.closest('.spotify-room').querySelector('.spotify-wall-record .spotify-art');
    const from = dropOrigin || jacket.getBoundingClientRect();
    const copy = jacket.cloneNode(true);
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
    const origin = `translate(${x}px,${y}px) scale(${from.width/to.width},${from.height/to.height}) skewX(-7deg)`;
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
    <h2 className="queue-title">Your queue</h2>
    <button className="rack-arrow" aria-label="Slide records left" disabled={edges[0]} onClick={() => slide(-1)}><ChevronLeft/></button>
    <div className="vinyl-rail" ref={rail} onScroll={() => {
      if (Math.abs(rail.current.scrollLeft - slideTarget.current) < 1) slideTarget.current = null;
      measure(); setHover('');
    }} onWheel={() => { slideTarget.current = null; }} onPointerDownCapture={() => { slideTarget.current = null; }} aria-label="Your queue"
      onPointerMove={pointerMove} onPointerUp={e => finishDrag(e, true)} onPointerCancel={e => finishDrag(e, false)}
      onLostPointerCapture={e => { if (e.target === rail.current) finishDrag(e, false); }}
      onPointerLeave={e => { if (!gesture.current?.active) finishDrag(e, false); }}>
      {songs.map((song, i) => {
        const label = song.name + ' · ' + artist(song);
        const artwork = song.album?.images;
        const largeEnough = artwork?.filter(image => image.width >= 160) || [];
        const cover = largeEnough[largeEnough.length - 1]?.url || artwork?.[0]?.url;
        let shift = 0;
        const moving = drag?.sequence === sequence ? drag : null;
        if (moving) {
          if (i === moving.from && moving.settling) shift = moving.to - moving.from;
          else if (moving.from < i && i <= moving.to) shift = -1;
          else if (moving.to <= i && i < moving.from) shift = 1;
        }
        return <button key={song.uri + i} data-slot={i} className={'vinyl-spine' + (moving ? ' arranging' : '') + (moving?.from === i && !moving.settling ? ' dragging' : '')}
          style={{ '--paper': colors[i % colors.length], '--stack': songs.length - i, '--shift':(shift * (moving?.stride || 0)) + 'px' }}
          onPointerDown={e => pointerDown(e, i)} onDragStart={e => e.preventDefault()}
          onKeyDown={e => {
            if (!e.altKey || !['ArrowLeft','ArrowRight'].includes(e.key)) return;
            e.preventDefault();
            const to = i + (e.key === 'ArrowLeft' ? -1 : 1);
            if (Math.min(i,to) >= (currentUri ? 1 : 0) && to < songs.length) move(i,to);
          }}
          aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight"
          aria-current={i === 0 && song.uri === currentUri ? 'true' : undefined}
          aria-label={'Play ' + label} disabled={busy} onClick={event => {
            if (event.detail && suppressClick.current) return;
            liftRecord(event.currentTarget, song, i);
          }}
          onMouseEnter={e => showTitle(e.currentTarget, label)} onMouseLeave={() => setHover('')} onFocus={e => showTitle(e.currentTarget, label)} onBlur={() => setHover('')}>
          <span className="record-jacket" aria-hidden="true">{cover
            ? <img src={cover} draggable="false" loading="lazy" alt=""/>
            : <span className="plain-jacket">{song.name}</span>}</span></button>;
      })}
      {!songs.length && <p className="rack-empty" role="status">{message}</p>}
    </div>
    <button className="rack-arrow"
      aria-label={edges[1] && browseMore ? 'Browse more songs in this collection' : 'Slide records right'}
      title={edges[1] && browseMore ? 'Browse more songs in this collection' : undefined}
      disabled={edges[1] && !browseMore}
      onClick={() => edges[1] ? browseMore?.() : slide(1)}><ChevronRight/></button>
    {hover && !drag && <span className="spine-caption" style={{left: hover.x}}>{hover.label}</span>}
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

export default function RecordDesk({ cabinet, fillDrawers, chosen, browsing, onBrowse, onSelect, queueVersion, state, chooseQueuedSong, queueEdit, startEditedQueue, reorderQueue, clearQueueEdit, busy, reconnect, device }) {
  const [collections, setCollections] = useState([]);
  const [notices, setNotices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const [others, setOthers] = useState(false);
  const [filter, setFilter] = useState('');
  const [sort, setSort] = useState('recent');
  const { slots: drawers, recent } = cabinet;
  const [snapshot, setSnapshot] = useState(null);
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
  }, [current?.uri, nextUri, context, state?.shuffle, queueVersion]);
  const useSnapshot = current && snapshot?.currently_playing?.uri === current.uri;
  const songs = (useSnapshot ? [snapshot.currently_playing, ...(snapshot.queue || [])] :
    [current, ...(state?.track_window?.next_tracks || [])]).filter(playable);
  const ranked = [...collections].sort((a, b) => {
    if (sort === 'name') return a.name.localeCompare(b.name);
    const used = (recent[b.uri] || 0) - (recent[a.uri] || 0);
    if (sort === 'recent' && used) return used;
    return (Date.parse(b.savedAt) || 0) - (Date.parse(a.savedAt) || 0);
  });
  useEffect(() => {
    if (!loading && collections.length) fillDrawers(collections);
  }, [loading, collections, fillDrawers]);
  const previewSource = songs.length ? null : drawers[0];
  const [preview, setPreview] = useState({ uri: '', songs: [] });
  useEffect(() => {
    if (!previewSource) return;
    let live = true;
    collectionPage(previewSource).then(page => {
      if (live) setPreview({ uri: previewSource.uri, songs: page.songs.filter(playable) });
    }).catch(() => { if (live) setPreview({ uri: previewSource.uri, songs: [] }); });
    return () => { live = false; };
  }, [previewSource?.uri, reload]);
  const previewSongs = previewSource && previewSource.uri === preview.uri ? preview.songs : [];
  const source = context || chosen || previewSource?.uri;
  const edited = queueEdit && queueEdit.anchor === (current?.uri || '') && (current || queueEdit.source === previewSource?.uri);
  const rackSongs = edited ? queueEdit.songs : songs.length ? songs : previewSongs;
  const collectionContext = /^(spotify):(?<type>album|playlist):(?<id>[^:]+)$/.exec(context || '')?.groups;
  const browseMore = rackSongs.length && (previewSource || collectionContext) ? () => {
    const item = previewSource || [...drawers, ...collections].find(row => row?.uri === context);
    onBrowse(item || {
      ...collectionContext,
      uri: context,
      name: collectionContext.type === 'album' ? 'Songs in this album' : 'Songs in this playlist',
    });
  } : undefined;
  useEffect(() => {
    if (queueEdit && !current && previewSource && queueEdit.source !== previewSource.uri) clearQueueEdit(null);
  }, [queueEdit, current, previewSource, clearQueueEdit]);
  function move(from, to) {
    const ordered = moveSleeve(rackSongs, from, to, !!current);
    if (ordered !== rackSongs) return reorderQueue(ordered, edited ? queueEdit.source : source);
  }
  const selected = browsing?.uri || (edited ? queueEdit.source : context || chosen);
  function browse(item) {
    setOthers(false);
    onBrowse(item);
  }
  function quickPlay(item) {
    setOthers(false);
    if (device) return onSelect(item);
    onBrowse(item);
  }
  return <section className="library" aria-label="Record cabinet">
    <VinylRack songs={rackSongs} move={move} busy={busy} currentUri={current?.uri} browseMore={browseMore}
      remove={index => reorderQueue(rackSongs.filter((_, position) => position !== index), edited ? queueEdit.source : source)}
      message={loading ? 'Loading your library…' : 'Open a drawer or search for a song'}
      choose={(song, index) => edited ? startEditedQueue(queueEdit, index)
        : songs.length ? chooseQueuedSong(songs, index) : onSelect(previewSource, song)}/>
    <div className="shelf-edge"/><div className="cabinet collection-cabinet">
      {Array.from({ length: 5 }, (_, index) => {
        const item = drawers[index];
        return <CollectionButton key={item?.uri || index} className={'drawer collection-drawer' + (item && selected === item.uri ? ' pulled' : '')}
          disabled={!item || busy} aria-pressed={!!item && selected === item.uri} title={item && item.name + ' · Double-tap to play'}
          onBrowse={() => browse(item)} onPlay={() => quickPlay(item)}>
          <span className="drawer-face"><Thumbnail item={item}/><span>{item?.name || (loading ? 'Loading…' : 'Empty')}</span></span><i className="handle"/></CollectionButton>;
      })}
      <button className={'drawer collection-drawer' + (others || (selected && !drawers.some(row => row.uri === selected) && collections.some(row => row.uri === selected)) ? ' pulled' : '')}
        onClick={() => { setFilter(''); setOthers(true); }}><span className="drawer-face"><Library size={19}/>Others</span><i className="handle"/></button>
    </div><div className="legs"><i/><i/></div>
    {others && <Picker title="Albums & playlists" close={() => setOthers(false)}>
      <input type="search" autoFocus placeholder="Find in your library" aria-label="Filter library" value={filter} onChange={e => setFilter(e.target.value)}/>
      <div className="picker-tools"><select aria-label="Library list order" value={sort} onChange={e => setSort(e.target.value)}>
        <option value="recent">Recently used in Sleeve</option><option value="added">Recently saved albums first</option><option value="name">Title A–Z</option></select>
        <button onClick={() => setReload(v => v + 1)} disabled={loading}>Refresh</button></div>
      {!hasAlbumAccess() && <button className="grant-albums" onClick={() => beginLogin(clientId()).catch(e => setNotices([e.message]))}>Connect saved albums to Sleeve</button>}
      {notices.map((notice, i) => <p key={i} role="alert">{notice}</p>)}
      <div className="picker-list">{ranked.filter(row => row.name.toLowerCase().includes(filter.toLowerCase())).map(item =>
        <CollectionButton key={item.uri} disabled={busy} onBrowse={() => browse(item)} onPlay={() => quickPlay(item)}>
          <Thumbnail item={item}/><span>{item.name}<small>{item.type}</small></span></CollectionButton>)}</div>
      {!ranked.some(row => row.name.toLowerCase().includes(filter.toLowerCase())) && <p>{loading ? 'Loading library…' : 'No matching albums or playlists.'}</p>}
      {!device && <button onClick={reconnect}>Reconnect player</button>}
    </Picker>}
  </section>;
}
