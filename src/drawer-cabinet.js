const capacity = 5;
export const cabinetKey = 'sleeve.cabinet';
const isCollection = item => item?.uri && (item.type === 'album' || item.type === 'playlist');
const drawerItem = ({ id, type, uri, name, images }) => ({ id, type, uri, name, images });

export function readCabinet() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(cabinetKey));
    const recent = saved?.recent ?? JSON.parse(sessionStorage.getItem('sleeve.drawer-use'));
    return {
      slots: Array.isArray(saved?.slots) ? saved.slots.filter(isCollection).slice(0, capacity) : [],
      recent: recent && typeof recent === 'object' ? recent : {},
    };
  } catch { return { slots: [], recent: {} }; }
}

export function fillEmptyDrawers(cabinet, library) {
  if (cabinet.slots.length >= capacity) return cabinet;
  const ranked = [...library].sort((a, b) =>
    (cabinet.recent[b.uri] || 0) - (cabinet.recent[a.uri] || 0) ||
    (Date.parse(b.savedAt) || 0) - (Date.parse(a.savedAt) || 0));
  const slots = [...cabinet.slots];
  for (const item of ranked) {
    if (isCollection(item) && !slots.some(slot => slot.uri === item.uri)) slots.push(drawerItem(item));
    if (slots.length === capacity) break;
  }
  return slots.length === cabinet.slots.length ? cabinet : { ...cabinet, slots };
}

export function recordCollectionUse(cabinet, item, time) {
  if (!isCollection(item)) return cabinet;
  const recent = { ...cabinet.recent, [item.uri]: time };
  if (cabinet.slots.some(slot => slot.uri === item.uri)) return { ...cabinet, recent };
  const slots = [...cabinet.slots];
  let index = slots.length;
  if (index === capacity) {
    // If two drawers have never been used, evict the lower-ranked initial pick.
    index = slots.reduce((oldest, slot, i) =>
      (recent[slot.uri] || 0) <= (recent[slots[oldest].uri] || 0) ? i : oldest, 0);
  }
  slots[index] = drawerItem(item);
  return { slots, recent };
}
