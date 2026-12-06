export function moveSleeve(songs, from, to, pinFirst) {
  const first = pinFirst ? 1 : 0;
  if (![from, to].every(i => Number.isInteger(i) && i >= first && i < songs.length) || from === to) return songs;
  const next = songs.slice();
  next.splice(to, 0, next.splice(from, 1)[0]);
  return next;
}

export function followPlayback(edit, uri) {
  if (!edit || edit.anchor === uri) return edit;
  if (!uri || edit.pending) return null;
  const index = edit.songs.findIndex((song, i) => i > 0 && song.uri === uri);
  return index < 0 ? null : { ...edit, anchor: uri, songs: edit.songs.slice(index) };
}
