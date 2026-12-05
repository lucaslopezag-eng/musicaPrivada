'use strict';

const NULL_ID_CONTEXT_TYPES = new Set(['library', 'queue', 'search']);
const CONTEXT_COLUMNS = Object.freeze([
  Object.freeze({ name: 'play_context', type: 'TEXT' }),
  Object.freeze({ name: 'play_context_id', type: 'INTEGER' }),
]);
const inflight = new WeakMap();

function toPositiveInt(value) {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value > 0 ? value : null;
  }
  if (typeof value === 'string') {
    const s = value.trim();
    if (!/^[1-9]\d*$/.test(s)) return null;
    const n = Number(s);
    return Number.isSafeInteger(n) ? n : null;
  }
  return null;
}

function sanitizeListeningContext(type, id) {
  if (type === 'playlist') {
    const playlistId = toPositiveInt(id);
    return playlistId == null ? null : { type: 'playlist', id: playlistId };
  }
  if (typeof type === 'string' && NULL_ID_CONTEXT_TYPES.has(type)) {
    return { type, id: null };
  }
  return null;
}

async function readColumnNames(db) {
  const rows = await db.all('PRAGMA table_info(play_history)');
  return new Set((rows || []).map((row) => row && row.name));
}

async function hasListeningContextColumns(db) {
  const names = await readColumnNames(db);
  return CONTEXT_COLUMNS.every((col) => names.has(col.name));
}

async function addMissingColumns(db) {
  const names = await readColumnNames(db);
  for (const col of CONTEXT_COLUMNS) {
    if (names.has(col.name)) continue;
    try {
      await db.run(`ALTER TABLE play_history ADD COLUMN ${col.name} ${col.type}`);
    } catch (err) {
      // Another connection may have added the column concurrently: recheck before failing.
      const current = await readColumnNames(db);
      if (!current.has(col.name)) throw err;
    }
  }
  if (!(await hasListeningContextColumns(db))) {
    throw new Error('play_history listening context columns are missing after migration');
  }
  return true;
}

async function ensureListeningContextColumns(db) {
  let pending = inflight.get(db);
  if (!pending) {
    pending = addMissingColumns(db).finally(() => {
      if (inflight.get(db) === pending) inflight.delete(db);
    });
    inflight.set(db, pending);
  }
  return pending;
}

module.exports = {
  sanitizeListeningContext,
  hasListeningContextColumns,
  ensureListeningContextColumns,
};

