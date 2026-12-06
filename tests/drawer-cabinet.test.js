import test from 'node:test';
import assert from 'node:assert/strict';
import { fillEmptyDrawers, recordCollectionUse } from '../src/drawer-cabinet.js';

const album = id => ({ id, type:'album', uri:'spotify:album:' + id, name:id });
const library = ['A','B','C','D','E','F'].map(album);
const ids = cabinet => cabinet.slots.map(slot => slot.id);
const initial = () => fillEmptyDrawers({ slots:[], recent:{} }, library);

test('opening a drawer updates its recency without moving it', () => {
  const cabinet = initial();
  const updated = recordCollectionUse(cabinet, library[2], 10);
  assert.equal(updated.slots, cabinet.slots);
  assert.equal(updated.recent[library[2].uri], 10);
  assert.equal(fillEmptyDrawers(updated, library.toReversed()), updated);
});

test('a new collection takes exactly the least recently used slot', () => {
  let cabinet = initial();
  for (const [time, i] of [2,4,3,1,0,2].entries()) {
    cabinet = recordCollectionUse(cabinet, library[i], time + 1);
  }
  const playlist = { id:'Z', type:'playlist', uri:'spotify:playlist:Z', name:'Z' };
  cabinet = recordCollectionUse(cabinet, playlist, 10);
  assert.deepEqual(ids(cabinet), ['A','B','C','D','Z']);
  assert.deepEqual(ids(recordCollectionUse(cabinet, playlist, 11)), ids(cabinet));
});

test('empty slots fill first and song or artist playback cannot evict a drawer', () => {
  let cabinet = fillEmptyDrawers({ slots:[], recent:{} }, library.slice(0,2));
  cabinet = recordCollectionUse(cabinet, album('X'), 1);
  assert.deepEqual(ids(cabinet), ['A','B','X']);
  assert.deepEqual(ids(fillEmptyDrawers(cabinet, library)), ['A','B','X','C','D']);
  for (const type of ['track','artist']) {
    assert.equal(recordCollectionUse(cabinet, { type, uri:'spotify:' + type + ':Y' }, 2), cabinet);
  }
});
