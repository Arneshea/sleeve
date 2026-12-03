import { useState, useEffect } from 'react';
import { flushSync } from 'react-dom';
export function readPreference(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(`sleeve.${key}`));
    if (Array.isArray(fallback)) return Array.isArray(value) ? value.filter(n => Number.isInteger(n) && n >= 0 && n < 6) : fallback;
    if (typeof value !== typeof fallback) return fallback;
    if (typeof fallback === 'number') return Number.isFinite(value) && value >= 0 && value <= 1 ? value : fallback;
    return value;
  } catch { return fallback; }
}
export function usePreference(key, fallback) {
  const [value, setValue] = useState(() => readPreference(key, fallback));
  useEffect(() => { try { localStorage.setItem(`sleeve.${key}`, JSON.stringify(value)); } catch {} }, [key, value]);
  return [value, setValue];
}
export function useRoomLighting() {
  const [night, setNight] = usePreference('night', true);
  function toggleLighting(event) {
    const rect = (event.currentTarget.querySelector('.pull') || event.currentTarget).getBoundingClientRect();
    const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    const distance = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const style = document.documentElement.style;
    style.setProperty('--switch-x', x + 'px');
    style.setProperty('--switch-y', y + 'px');
    style.setProperty('--light-distance', (distance + Math.min(innerWidth, innerHeight) * .15) + 'px');
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) { setNight(n => !n); return; }
    if (document.documentElement.dataset.switching) return;
    document.documentElement.dataset.switching = 'true';
    const transition = document.startViewTransition(() => flushSync(() => setNight(n => !n)));
    transition.finished.catch(() => {}).finally(() => { delete document.documentElement.dataset.switching; });
  }
  return [night, toggleLighting];
}
