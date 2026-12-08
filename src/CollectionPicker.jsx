import React, { useEffect, useRef } from 'react';
import { ArrowLeft, Play, X } from 'lucide-react';

export function CollectionButton({ onBrowse, onPlay, children, ...props }) {
  const pending = useRef(null);
  function cancel() {
    clearTimeout(pending.current);
    pending.current = null;
  }
  useEffect(() => cancel, []);
  function activate(event) {
    if (event.detail === 0) {
      cancel();
      onBrowse();
    } else if (pending.current !== null) {
      cancel();
      onPlay();
    } else {
      pending.current = setTimeout(() => {
        pending.current = null;
        onBrowse();
      }, 340);
    }
  }
  return <button {...props} aria-haspopup="dialog" onClick={activate} onBlur={cancel}
    style={{ touchAction:'manipulation' }}>{children}</button>;
}

export function Picker({ title, close, back, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog className="desk-picker" ref={ref} aria-label={title} onCancel={close}
    onClick={event => { if (event.target === ref.current) close(); }}>
    <div className="picker-body"><div className="picker-heading">
      {back && <button aria-label="Back to search results" onClick={back}><ArrowLeft size={19}/></button>}
      <h2>{title}</h2>
      <button aria-label="Close" onClick={close}><X size={19}/></button></div>{children}</div>
  </dialog>;
}

export function TrackList({ title, close, back, tracks, play, disabled, status, footer }) {
  return <Picker title={title} close={close} back={back}>
    <button className="play-collection" disabled={disabled} onClick={() => play()}><Play size={15}/> Play all</button>
    {status && <p role="status">{status}</p>}
    <div className="picker-list collection-tracks">
      {tracks.map(track => <button key={track.position} disabled={disabled || !track.playable}
        aria-label={'Play ' + track.name} onClick={() => play(track)}>
        <span className="track-number">{track.position + 1}</span>
        <span>{track.name}<small>{track.artist}{!track.playable && ' · Unavailable'}</small></span>
      </button>)}
      {footer}
    </div>
  </Picker>;
}
