import assert from 'node:assert/strict';
import { resolveStartSec, baseCues, selectionCue, prefetchUrls } from '../audioCues.js';
import { buildScenes } from '../buildScenes.js';
import { createDemoPayload } from '../fixture.js';
const { test } = typeof globalThis.test === 'function' ? { test: globalThis.test } : await import('node:test');

const urlFor = (m) => `/s/${m.songId}`;
const media = (id, chorus = null) => ({ songId: id, rev: 1, chorusStartMs: chorus, durationMs: 200000 });

function payloadWithMedia() {
  const p = createDemoPayload();
  const tracks = p.tracks.map((t, i) => ({ ...t, media: media(i + 1, i === 0 ? 60000 : null) }));
  return {
    ...p,
    tracks,
    firstTrack: { ...p.firstTrack, media: media(3) },
    artists: p.artists.map((a, i) => ({ ...a, topTrack: { ...a.topTrack, media: media(i === 0 ? 1 : 2) } })),
    genres: p.genres.map((g, i) => ({ ...g, sample: { ...g.sample, media: media(i + 1) } })),
  };
}

test('entrada al estribillo validada y punto seguro', () => {
  assert.equal(resolveStartSec({ section: 'chorus', chorusStartMs: 60000, durationSec: 200 }), 60);
  assert.equal(resolveStartSec({ section: 'chorus', chorusStartMs: 190000, durationSec: 200 }), 60);
  assert.equal(resolveStartSec({ section: 'chorus', chorusStartMs: 18000, durationSec: 20 }), 0);
  assert.equal(resolveStartSec({ section: 'chorus', chorusStartMs: 42000, durationSec: NaN }), 42);
  assert.equal(resolveStartSec({ section: 'chorus', chorusStartMs: null, durationSec: 200 }), 45);
  assert.equal(resolveStartSec({ section: 'intro', chorusStartMs: null, durationSec: 40 }), 0);
});

test('continuidad: 05 y 06 comparten pista y sección; el cierre baja el volumen una vez', () => {
  const p = payloadWithMedia();
  const scenes = buildScenes(p);
  const cues = baseCues(scenes, p, urlFor);
  const at = (id) => cues[scenes.findIndex(s => s.id === id)];
  assert.equal(at('cover'), null);
  assert.equal(at('opening').key, '3:intro');
  assert.equal(at('minutes').key, at('first-track').key);
  assert.equal(at('top-track').key, at('track-moments').key);
  assert.equal(at('final').volume, 0.2);
  assert.equal(at('final').key, at('retrospective').key);
});

test('demo sin audio: todas las señales son nulas', () => {
  const p = createDemoPayload();
  assert.ok(baseCues(buildScenes(p), p, urlFor).every(c => c === null));
});

test('selección y precarga de pistas distintas', () => {
  const p = payloadWithMedia();
  assert.equal(selectionCue('track-moments', p, p.tracks[1].id, urlFor).key, '2:chorus');
  assert.equal(selectionCue('genres', p, 'folk', urlFor).key, '3:chorus');
  assert.equal(selectionCue('genres', p, 'no-existe', urlFor), null);
  const cues = [{ url: '/a' }, { url: '/a' }, null, { url: '/b' }, { url: '/c' }, { url: '/d' }];
  assert.deepEqual(prefetchUrls(cues, 0, 2), ['/b', '/c']);
});
