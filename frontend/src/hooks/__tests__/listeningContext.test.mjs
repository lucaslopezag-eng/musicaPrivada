// node --test frontend/src/hooks/__tests__/
import assert from 'node:assert/strict';
import { listeningContextFor, normalizeListeningContext } from '../listeningContext.js';
const { test } = typeof globalThis.test === 'function' ? { test: globalThis.test } : await import('node:test');

const song = { id: 3 };

test('normaliza contextos válidos y descarta el resto', () => {
  assert.deepEqual(normalizeListeningContext({ type: 'playlist', id: '4' }), { type: 'playlist', id: 4 });
  assert.equal(normalizeListeningContext({ type: 'playlist' }), null);
  assert.equal(normalizeListeningContext({ type: 'radio' }), null);
  assert.equal(normalizeListeningContext(null), null);
});

test('elección directa usa la sesión; desde la cola es queue', () => {
  const session = { type: 'playlist', id: 4 };
  assert.deepEqual(listeningContextFor({ kind: 'set', song, session }), session);
  assert.deepEqual(listeningContextFor({ kind: 'set', fromQueue: true, song, session }), { type: 'queue' });
  assert.equal(listeningContextFor({ kind: 'set', song, session: null }), null);
});

test('avance desde la cola manual se detecta por consumo de su cabeza', () => {
  const r = listeningContextFor({ kind: 'advance', prevQueue: [{ id: 3 }, { id: 9 }], nextQueue: [{ id: 9 }], song, session: null });
  assert.deepEqual(r, { type: 'queue' });
});

test('cola automática: se conserva solo si la lista sigue siendo la misma', () => {
  const session = { type: 'playlist', id: 4 };
  const base = { kind: 'advance', prevQueue: [], nextQueue: [], song, session };
  assert.deepEqual(listeningContextFor({ ...base, listPlaylistId: 4 }), session);
  assert.equal(listeningContextFor({ ...base, listPlaylistId: 8 }), null);
  assert.equal(listeningContextFor({ ...base, session: { type: 'search' }, listPlaylistId: null }), null);
});
