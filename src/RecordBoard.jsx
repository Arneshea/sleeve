import React, { useEffect, useState } from 'react';

// Group nearby hues so a few bright letters don't outweigh the rest of the cover.
function coverColor(image) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 24;
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.drawImage(image, 0, 0, 24, 24);
  const { data } = context.getImageData(0, 0, 24, 24);
  const bins = new Map();
  let best;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const chroma = Math.max(r, g, b) - Math.min(r, g, b);
    const key = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5);
    const bin = bins.get(key) || { score:0, r:0, g:0, b:0, count:0 };
    bin.score += .28 + chroma / 80;
    bin.r += r; bin.g += g; bin.b += b; bin.count++;
    bins.set(key, bin);
    if (!best || bin.score > best.score) best = bin;
  }
  if (!best) return null;
  return 'rgb(' + [best.r, best.g, best.b].map(sum => Math.round(sum / best.count)).join(' ') + ')';
}

export default function RecordBoard({ image, color }) {
  const [sample, setSample] = useState(null);
  useEffect(() => {
    if (!image) return;
    const art = new Image();
    art.crossOrigin = 'anonymous';
    art.onload = () => {
      try { setSample({ image, color:coverColor(art) }); }
      catch { setSample({ image, color:null }); }
    };
    art.onerror = () => setSample({ image, color:null });
    art.src = image;
    return () => { art.onload = art.onerror = null; };
  }, [image]);
  const sampled = image && sample?.image === image ? sample : null;
  // Some artwork hosts allow display but disallow pixel reads. Average those
  // covers visually in a small repeating tile behind the same edge mask.
  const fallback = sampled && !sampled.color;
  return <div className="record-board" aria-hidden="true">
    <div className="album-glow" style={{ color:color || sampled?.color || (image ? 'transparent' : '#78949c') }}>
      {fallback && <div className="album-glow-fallback" style={{ backgroundImage:'url(' + JSON.stringify(image) + ')' }}/>}
    </div>
  </div>;
}
