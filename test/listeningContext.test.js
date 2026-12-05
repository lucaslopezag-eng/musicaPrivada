'use strict';
const assert = require('node:assert/strict');
const test = typeof globalThis.test === 'function' ? globalThis.test : require('node:test').test;
const { sanitizeListeningContext, ensureListeningContextColumns, hasListeningContextColumns } = require('../src/listeningContext');

test('sanitizeListeningContext valida tipo e id', () => {
  assert.deepEqual(sanitizeListeningContext('playlist', 7), { type: 'playlist', id: 7 });
  assert.deepEqual(sanitizeListeningContext('playlist', '7'), { type: 'playlist', id: 7 });
  assert.equal(sanitizeListeningContext('playlist', -1), null);
  assert.equal(sanitizeListeningContext('playlist', null), null);
  assert.deepEqual(sanitizeListeningContext('search', 99), { type: 'search', id: null });
  assert.equal(sanitizeListeningContext('radio'), null);
  assert.equal(sanitizeListeningContext(undefined), null);
});

test('las columnas se añaden una sola vez y de forma aditiva', async () => {
  const cols = [{ name: 'id' }, { name: 'song_id' }];
  const ran = [];
  const db = {
    all: async () => cols.slice(),
    run: async (sql) => { ran.push(sql); cols.push({ name: /play_context_id/.test(sql) ? 'play_context_id' : 'play_context' }); },
  };
  assert.equal(await hasListeningContextColumns(db), false);
  const [a, b] = await Promise.all([ensureListeningContextColumns(db), ensureListeningContextColumns(db)]);
  assert.equal(a && b, true);
  assert.equal(ran.length, 2);
  assert.ok(ran.every(sql => /^ALTER TABLE play_history ADD COLUMN/.test(sql)));
  assert.equal(await hasListeningContextColumns(db), true);
});
