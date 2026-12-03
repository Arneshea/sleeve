import React, { useEffect, useRef } from 'react';
import './atmosphere.css';
function PixelFire() {
  const ref = useRef();
  useEffect(() => {
    const canvas = ref.current, ctx = canvas.getContext('2d');
    if (!ctx) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let timer, tick = 0, lean = 0, target = 0, warmth = 0;
    function draw() {
      ctx.clearRect(0, 0, 48, 48); lean += (target - lean) * .25;
      for (let i = 0; i < 11; i++) {
        const height = Math.round(9 + Math.sin(i * 2.3 + tick * .29) * 5 + Math.sin(i + tick * .17) * 4 + warmth * 3);
        for (let y = 0; y < height; y++) {
          const x = Math.round(4 + i * 3.6 + lean * (y / height) * 6);
          ctx.fillStyle = y < height * .3 ? '#ccf8ed' : y < height * .57 ? '#7edbef' : y < height * .8 ? '#388ac2' : '#36518f';
          ctx.fillRect(x, 43 - y * 2, 4, 2);
        }
      }
      for (let i = 0; i < 5; i++) { const p = (tick + i * 11) % 45; ctx.fillStyle = p < 25 ? '#81d9e6' : '#39577f'; ctx.fillRect(Math.round(9 + i * 7 + lean * p / 6), 40 - p, 1, 2); }
      tick++;
    }
    function schedule() { clearInterval(timer); if (document.hidden) return; draw(); if (!motion.matches) timer = setInterval(draw, 83); }
    function pointer(e) { if (motion.matches) return; const r = canvas.getBoundingClientRect(); target = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / 180)); warmth = Math.max(0, 1 - Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) / 240); }
    function reset() { target = 0; warmth = 0; }
    window.addEventListener('pointermove', pointer, { passive: true }); document.addEventListener('pointerleave', reset); document.addEventListener('visibilitychange', schedule); motion.addEventListener('change', schedule); schedule();
    return () => { clearInterval(timer); window.removeEventListener('pointermove', pointer); document.removeEventListener('pointerleave', reset); document.removeEventListener('visibilitychange', schedule); motion.removeEventListener('change', schedule); };
  }, []);
  return <canvas className="fire-canvas" width="48" height="48" ref={ref}/>;
}
export default function RoomAtmosphere() {
  return <div className="room-atmosphere" aria-hidden="true"><div className="brick-wall"/><div className="main-light-wash"/><img className="room-rug" src="/pixel-rug.svg" alt=""/>
    <div className="painting painting-mountains"><img src="/pixel-mountains.svg" alt=""/></div><div className="painting painting-moon"><img src="/pixel-moon.svg" alt=""/></div>
    <div className="standing-lamp"><div className="lamp-halo"/><div className="lamp-shade"/><div className="lamp-bulb"/><div className="lamp-pole"/><div className="lamp-base"/></div>
    <div className="fireplace"><div className="chimney-stack"/><div className="chimney-hood"/><div className="mantel"/><div className="fireplace-body"><div className="firebox"><PixelFire/><div className="fire-logs"/><div className="fire-grate"/></div></div><div className="hearth"/><div className="fire-floor-glow"/></div>
  </div>;
}
