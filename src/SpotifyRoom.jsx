import { usePlaybackShortcut } from './usePlaybackShortcut.js';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Disc3, Play, Pause, Shuffle, SkipBack, SkipForward, Volume2, LogOut } from 'lucide-react';
import { accessToken, disconnect, loadSDK, spotifyRequest } from './spotify-api';
import './spotify.css';
import RecordDesk, { CollectionTracks, firstCollectionTrack, TrackSearch } from './RecordDesk';
import { followPlayback } from './queue-order';
import { cabinetKey, fillEmptyDrawers, readCabinet, recordCollectionUse } from './drawer-cabinet';
import { usePreference, useRoomLighting, readPreference } from './room-preferences';
import RoomAtmosphere from './RoomAtmosphere';
import RecordBoard from './RecordBoard';
const clock = n => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}`;
const emptyRecord = { title: 'Your listening room', artist: 'Open a drawer or search for a song', duration: 0 };
export default function SpotifyRoom({ onDisconnect }) {
  const [night, toggleLighting] = useRoomLighting();
  const [error, setError] = useState(''), [status, setStatus] = useState('Connecting player…');
  const [device, setDevice] = useState(''), [state, setState] = useState(null), [position, setPosition] = useState(0), [volume, setVolume] = usePreference('volume', .65);
  const [busy, setBusy] = useState(false), [retry, setRetry] = useState(0);
  const player = useRef(), serial = useRef(false), volumeTimer = useRef();
  const handoff = useRef(null);
  const [queueEdit, setQueueEdit] = useState(null);
  const [cabinet, setCabinet] = useState(readCabinet);
  const [chosen, setChosen] = useState('');
  const [browsing, setBrowsing] = useState(null);
  const [queueVersion, setQueueVersion] = useState(0);
  const fillDrawers = useCallback(items => setCabinet(previous => fillEmptyDrawers(previous, items)), []);
  useEffect(() => {
    try { sessionStorage.setItem(cabinetKey, JSON.stringify(cabinet)); } catch {}
  }, [cabinet]);
  function onCollectionPlay(item) {
    const time = Date.now();
    setCabinet(previous => recordCollectionUse(previous, item, time));
    setChosen(item.uri);
  }
  async function playItem(item, track) {
    let selection = { context_uri:item.uri };
    const collection = item.type === 'album' || item.type === 'playlist';
    if (item.type === 'track') selection = { uris:[item.uri] };
    if (item.type === 'artist' && track?.uri) selection = { uris:[track.uri] };
    if (collection) {
      selection.offset = track?.uri && track.position == null ? { uri:track.uri } : { position:track?.position ?? 0 };
    }
    if (!await play(selection, { expectedUri:track?.uri, firstFrom:collection && !track ? item : null })) return false;
    if (collection) onCollectionPlay(item);
    else setChosen('');
    setQueueVersion(v => v + 1);
    return true;
  }
  const current = state?.track_window?.current_track;
  useEffect(() => {
    setQueueEdit(edit => followPlayback(edit, current?.uri || ''));
  }, [current?.uri]);
  const record = current ? { title: current.name, artist: current.artists.map(a => a.name).join(', '), image: current.album?.images?.[0]?.url, duration: state.duration / 1000, url: `https://open.spotify.com/track/${current.id}` } : emptyRecord;
  useEffect(() => {
    let live = true, sdkPlayer, playbackWarning;
    setDevice(''); setState(null); setPosition(0); setStatus('Connecting player…');
    loadSDK().then(SDK => {
      if (!live) return;
      sdkPlayer = new SDK.Player({ name: 'Sleeve listening room', volume: Number(readPreference('volume', .65)), getOAuthToken: cb => accessToken().then(token => { if (live) cb(token); }).catch(e => { if (live) setError(e.message); }) });
      player.current = sdkPlayer;
      sdkPlayer.addListener('ready', ({ device_id }) => { if (live) { setDevice(device_id); setStatus('Player ready'); } });
      sdkPlayer.addListener('not_ready', () => { if (live) { setDevice(''); setStatus('Player offline · reconnect'); setState(null); } });
      function display(next) {
        if (!live) return;
        setState(next);
        setPosition((next?.position || 0) / 1000);
        if (next && !next.paused && playbackWarning) {
          const resolved = playbackWarning;
          playbackWarning = '';
          setError(previous => previous === resolved ? '' : previous);
          setStatus('Player ready');
        }
      }
      sdkPlayer.addListener('player_state_changed', next => {
        if (!handoff.current) display(next);
      });
      sdkPlayer.addListener('playback_error', ({ message }) => {
        if (!live) return;
        if (handoff.current) {
          handoff.current.playbackError = message;
          return;
        }
        playbackWarning = message + '. Try the next record or reconnect the player.';
        setError(playbackWarning);
      });
      for (const name of ['initialization_error', 'authentication_error', 'account_error']) sdkPlayer.addListener(name, ({ message }) => { if (live) { setError(message); setStatus('Player needs attention'); } });
      sdkPlayer.addListener('autoplay_failed', () => { if (live) setError('Your browser paused autoplay. Press Play to start listening.'); });
      return sdkPlayer.connect().then(ok => { if (live && !ok) throw new Error('Could not connect the Spotify player. Try reconnecting.'); });
    }).catch(e => { if (live) { setError(e.message); setStatus('Player unavailable'); } });
    return () => { live = false; sdkPlayer?.disconnect(); player.current = null; clearTimeout(volumeTimer.current); handoff.current = null; };
  }, [retry]);

  useEffect(() => {
    if (!state || state.paused) return;
    const start = Date.now(), initial = state.position / 1000;
    const id = setInterval(() => setPosition(Math.min(state.duration / 1000, initial + (Date.now() - start) / 1000)), 500);
    return () => clearInterval(id);
  }, [state]);
  async function action(fn) {
    if (serial.current) return; serial.current = true; setBusy(true); setError('');
    try { if (!device) throw new Error('The player is not ready. Reconnect and try again.'); await fn(); return true; } catch (e) { setError(e.message); return false; } finally { serial.current = false; setBusy(false); }
  }
  function setDeviceShuffle(enabled) {
    return spotifyRequest('/me/player/shuffle?' + new URLSearchParams({ state:String(enabled), device_id:device }), { method:'PUT' });
  }
  function toggleShuffle() {
    return action(async () => {
      const sdk = player.current;
      const enabled = !state.shuffle;
      await setDeviceShuffle(enabled);
      if (enabled) setQueueEdit(null);
      const next = await sdk.getCurrentState();
      if (next && sdk === player.current) {
        setState({ ...next, shuffle:enabled });
        setPosition(next.position / 1000);
      }
    });
  }
  function play(selection, { expectedUri, firstFrom, resumeAnchor } = {}) {
    return action(async () => {
      const sdk = player.current;
      const request = {};
      handoff.current = request;
      try {
        await sdk.activateElement();
        if (firstFrom) {
          // Some playlists permit context playback but restrict track-list access.
          expectedUri = await firstCollectionTrack(firstFrom).catch(() => null);
          if (expectedUri) selection = { ...selection, offset:{ uri:expectedUri } };
        }
        if (resumeAnchor) {
          const active = await sdk.getCurrentState();
          if (active?.track_window?.current_track?.uri !== resumeAnchor) throw new Error('The song changed. Move the sleeve again in the updated queue.');
          selection = { ...selection, position_ms: Math.floor(active.position) };
        }
        if (selection.uris?.length > 1 && (await sdk.getCurrentState())?.shuffle) {
          await setDeviceShuffle(false);
        }
        const expected = expectedUri || selection.offset?.uri || selection.uris?.[0];
        await spotifyRequest('/me/player/play?device_id=' + encodeURIComponent(device), {
          method: 'PUT', body: JSON.stringify(selection)
        });
        let candidate, candidateSince, initialPosition, lastState;
        const deadline = Date.now() + 10000;
        while (handoff.current === request && Date.now() < deadline) {
          const next = await sdk.getCurrentState();
          if (handoff.current !== request) return;
          lastState = next;
          const track = next?.track_window.current_track;
          const requested = expected ? track && [track.uri, track.linked_from?.uri].includes(expected)
            : next?.context?.uri === selection.context_uri;
          // Stop a failed start before Spotify runs through more of the collection.
          if (request.playbackError && track && !requested && !next.paused) break;
          if (!track || next.paused || !requested) candidate = null;
          else if (candidate !== track.uri) {
            candidate = track.uri;
            candidateSince = Date.now();
            initialPosition = next.position;
          } else if (Date.now() - candidateSince >= 850 && next.position > initialPosition + 350) {
            setState(next);
            setQueueEdit(null);
            setPosition(next.position / 1000);
            setError('');
            return;
          }
          await new Promise(resolve => setTimeout(resolve, 150));
        }
        if (handoff.current !== request) return;
        if (lastState && !lastState.paused) await sdk.pause();
        const stopped = await sdk.getCurrentState();
        setState(stopped);
        setPosition((stopped?.position || 0) / 1000);
        throw new Error('Spotify could not start the selected record in this browser. Try another record or reconnect the player.');
      } finally {
        if (handoff.current === request) handoff.current = null;
      }
    });
  }
  async function reorderQueue(songs, source) {
    const anchor = current?.uri || '';
    const edit = { songs, source, anchor, pending: true };
    if (!state || state.paused) {
      setQueueEdit(edit);
      return true;
    }
    return startEditedQueue(edit, 0, anchor);
  }
  async function startEditedQueue(edit, index = 0, resumeAnchor) {
    const songs = edit.songs.slice(index);
    if (!songs.length || !await play({ uris:songs.map(song => song.uri) }, { resumeAnchor })) return false;
    setQueueEdit({ ...edit, songs, anchor:songs[0].uri, pending:false });
    return true;
  }
  function chooseQueuedSong(songs, index) {
    const song = songs[index];
    if (!index) return action(async () => {
      await player.current.seek(0);
      if (state.paused) await player.current.resume();
    });

    const context = state?.context?.uri;
    if (context && /^spotify:(album|playlist):/.test(context)) {
      return play({ context_uri: context, offset: { uri: song.uri } });
    }
    return play({ uris: songs.slice(index).map(track => track.uri) });
  }
  const playButton = usePlaybackShortcut();
  function toggle() {
    if (queueEdit?.pending && (!state || state.paused)) {
      return startEditedQueue(queueEdit, 0, queueEdit.anchor);
    }
    action(async () => {
      await player.current.activateElement();
      if (state) await player.current.togglePlay();
      else await spotifyRequest('/me/player', { method: 'PUT', body: JSON.stringify({ device_ids: [device], play: true }) });
    });
  }
  function nextTrack() {
    if (queueEdit?.pending && queueEdit.songs.length > 1) {
      return startEditedQueue(queueEdit, 1);
    }
    return action(() => player.current.nextTrack());
  }
  function changeVolume(value) { setVolume(value); clearTimeout(volumeTimer.current); volumeTimer.current = setTimeout(() => { player.current?.setVolume(value).catch(e => setError(e.message)); }, 150); }
  async function leave() { if (busy) return; await player.current?.pause().catch(() => {}); player.current?.disconnect(); disconnect(); onDisconnect(); }
  return <div className={`app spotify-room ${night ? 'night' : ''}`}>
    <RoomAtmosphere night={night}/>
    <header><a className="brand" href="#"><Disc3 size={25}/> sleeve<span>your listening room</span></a><TrackSearch onSelect={playItem} busy={busy} device={device}/><button className="connect" onClick={leave} disabled={busy} aria-label="Disconnect Spotify" title="Disconnect Spotify"><LogOut size={16}/><span>Disconnect Spotify</span></button></header>
    <main><div className="room-heading"><h1>Your records. Your room.</h1><p>A little space for the music you love.</p></div>
      <button className="pull-switch" onClick={toggleLighting} aria-label={night ? 'Switch to day mode' : 'Switch to night mode'} aria-pressed={night}><span className="cord"/><span className="pull"/><span className="switch-hint">{night ? 'lights on' : 'lights out'}</span></button>
      <section className="listening" aria-label="Now playing"><div className="side-note">A slower pace.<br/>A better soundtrack.</div><div className="record-object spotify-wall-record"><RecordBoard image={record.image}/><div className="static-vinyl wall-disc" aria-hidden="true"><i className="wall-label">{record.image && <img src={record.image} alt=""/>}</i></div><div className="sleeve spotify-art">{record.image ? <a href={record.url} target="_blank" rel="noreferrer"><img src={record.image} alt={`${record.title} album cover`}/></a> : <div className="art-placeholder"><Disc3 size={48}/><span>Make room<br/>for your music.</span></div>}</div></div><div className="edition"><span>Music from Spotify</span><strong>Your collection</strong><small>{status}</small></div></section>
      <section className="player" aria-label="Spotify playback controls"><div className="track-heading"><div><h2>{record.title}</h2><p>{record.artist}</p></div></div><div className="transport"><button className="icon-button" onClick={() => action(() => player.current.previousTrack())} disabled={!state || busy || state.disallows?.skipping_prev} aria-label="Previous track"><SkipBack/></button><button className="play" ref={playButton} onClick={toggle} disabled={!device || busy || (state?.paused ? state.disallows?.resuming : state?.disallows?.pausing)} aria-label={state && !state.paused ? 'Pause Spotify' : 'Play Spotify'}>{state && !state.paused ? <Pause size={21}/> : <Play size={21}/>}</button><button className="icon-button" onClick={nextTrack} disabled={busy || (queueEdit?.pending ? queueEdit.songs.length < 2 || !device : !state || state.disallows?.skipping_next)} aria-label="Next track"><SkipForward/></button>
        <button className="icon-button" aria-label="Shuffle" aria-pressed={!!state?.shuffle} title={state?.shuffle ? 'Turn shuffle off' : 'Turn shuffle on'}
          disabled={!device || !state || busy || state.disallows?.toggling_shuffle} onClick={toggleShuffle}><Shuffle size={18}/></button></div>
      <div className="timeline"><span>{clock(position)}</span><input aria-label="Seek Spotify track" type="range" min="0" max={record.duration || 1} value={position} disabled={!state || busy || state.disallows?.seeking} onChange={e => { const value = Number(e.target.value); action(() => player.current.seek(value * 1000)); }}/><span>{clock(record.duration)}</span></div><div className="playback-status"><a href={record.url || 'https://open.spotify.com'} target="_blank" rel="noreferrer">Open in Spotify</a><label><Volume2 size={15}/><input aria-label="Spotify volume" type="range" min="0" max="1" step=".01" value={volume} disabled={!device} onChange={e => changeVolume(Number(e.target.value))}/></label></div></section>
      <RecordDesk cabinet={cabinet} fillDrawers={fillDrawers} chosen={chosen} browsing={browsing} onBrowse={setBrowsing} onSelect={playItem} queueVersion={queueVersion} state={state} chooseQueuedSong={chooseQueuedSong} queueEdit={queueEdit} startEditedQueue={startEditedQueue} reorderQueue={reorderQueue} clearQueueEdit={setQueueEdit} busy={busy} device={device} reconnect={() => setRetry(n => n + 1)}/>
      {browsing && <CollectionTracks key={browsing.uri} item={browsing} close={() => setBrowsing(null)} onPlay={playItem}
        busy={busy} device={device} reconnect={() => setRetry(n => n + 1)}/>}
      <footer><button onClick={() => setRetry(n => n + 1)} disabled={busy}>Reconnect player</button><a href="https://open.spotify.com" target="_blank" rel="noreferrer">Music provided by Spotify</a><a href="/privacy.html" target="_blank" rel="noreferrer">Privacy & controls</a></footer>
    </main>{error && <div className="spotify-alert" role="alert"><span>{error}</span><button onClick={() => setError('')} aria-label="Dismiss error">×</button></div>}
  </div>;
}
