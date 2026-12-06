import test from 'node:test';
import assert from 'node:assert/strict';
import { moveSleeve, followPlayback } from '../src/queue-order.js';

const songs = ['A', 'B', 'C', 'B'].map((uri, slot) => ({ uri, slot }));
test('preview drag can move the first sleeve without mutating the drawer', () => {
  assert.deepEqual(moveSleeve(songs, 0, 3, false).map(s => s.slot), [1, 2, 3, 0]);
  assert.deepEqual(songs.map(s => s.slot), [0, 1, 2, 3]);
});
test('playing song stays fixed and duplicate tracks can be moved independently', () => {
  assert.equal(moveSleeve(songs, 2, 0, true), songs);
  assert.equal(moveSleeve(songs, 0, 3, true), songs);
  assert.deepEqual(moveSleeve(songs, 3, 1, true).map(s => s.slot), [0, 3, 1, 2]);
});
test('advancing playback keeps the edited tail, while switching sources drops it', () => {
  const edit = { songs, anchor:'A', pending:false };
  const next = followPlayback(edit, 'B');
  assert.deepEqual(next.songs, songs.slice(1));
  assert.equal(followPlayback(next, 'X'), null);
  assert.equal(followPlayback({ ...edit, pending:true }, 'C'), null);
});
