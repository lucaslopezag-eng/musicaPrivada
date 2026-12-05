// node --test frontend/src/features/wrapped/__tests__/
import assert from 'node:assert/strict';
import { buildScenes, automaticDurationMs, storyPosition } from '../buildScenes.js';
import { createDemoPayload } from '../fixture.js';
const { test } = typeof globalThis.test === 'function' ? { test: globalThis.test } : await import('node:test');

const withEligible = (patch) => {
  const p = createDemoPayload();
  return { ...p, eligible: { ...p.eligible, ...patch } };
};

test('recorrido completo: 60 s automáticos con listas y retrospectiva', () => {
  const scenes = buildScenes(createDemoPayload());
  assert.deepEqual(scenes.map(s => s.number), ['00', '01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11']);
  assert.equal(automaticDurationMs(scenes), 60000);
  assert.equal(scenes[0].manual, true);
  assert.equal(scenes.at(-1).manual, true);
});

test('escenas base: 47 s sin escenas opcionales', () => {
  const scenes = buildScenes(withEligible({ playlists: false, retrospective: false }));
  assert.equal(automaticDurationMs(scenes), 47000);
  assert.equal(storyPosition(scenes, 3).position, 3);
  assert.equal(storyPosition(scenes, 3).total, 9);
});

test('datos escasos: salta directamente a la primera escena válida', () => {
  const p = withEligible({ firstTrack: false, genres: false, listeningMap: false, playlists: false, retrospective: false });
  const ids = buildScenes({ ...p, status: 'sparse' }).map(s => s.id);
  assert.deepEqual(ids, ['cover', 'opening', 'minutes', 'top-track', 'track-moments', 'artists', 'final']);
});

test('payload vacío o ausente no genera escenas', () => {
  assert.deepEqual(buildScenes({ ...createDemoPayload(), status: 'empty' }), []);
  assert.deepEqual(buildScenes(null), []);
});

test('la elegibilidad del servidor no basta sin datos', () => {
  const p = createDemoPayload();
  const ids = buildScenes({ ...p, genres: [], playlists: { ...p.playlists, items: [] } }).map(s => s.id);
  assert.ok(!ids.includes('genres'));
  assert.ok(!ids.includes('playlists'));
});
