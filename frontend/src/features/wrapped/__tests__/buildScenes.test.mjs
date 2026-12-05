// buildScenes.test.mjs — run with: node --test
// Assumed contract: buildScenes(payload) -> [{ id, durationMs?, manual? }],
// automaticDurationMs(scenes) -> ms of auto-advancing scenes,
// storyPosition(scenes, index) -> { number, total }.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { buildScenes, automaticDurationMs, storyPosition } from '../buildScenes.js';
import { createDemoPayload } from '../fixture.js';

const MINUTE = 60_000;

function makeTracks(count) {
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    title: `Canción ${i + 1}`,
    artist: `Artista ${(i % 5) + 1}`,
    cover: `https://img.test/track-${i + 1}.jpg`,
    media: null,
    rank: i + 1,
    listenedMs: (count - i) * 10 * MINUTE,
    plays: (count - i) * 4,
    qualifiedPlays: (count - i) * 4,
  }));
}

function makeArtists(count) {
  return Array.from({ length: count }, (_, i) => ({
    name: `Artista ${i + 1}`,
    cover: `https://img.test/artist-${i + 1}.jpg`,
    rank: i + 1,
    listenedMs: (count - i) * 30 * MINUTE,
    plays: (count - i) * 12,
    qualifiedPlays: (count - i) * 12,
  }));
}

function makeAlbums(count) {
  return Array.from({ length: count }, (_, i) => ({
    name: `Álbum ${i + 1}`,
    artist: `Artista ${i + 1}`,
    cover: `https://img.test/album-${i + 1}.jpg`,
    topTrack: {
      id: i + 1,
      title: `Canción ${i + 1}`,
      artist: `Artista ${i + 1}`,
      cover: `https://img.test/track-${i + 1}.jpg`,
      media: null,
    },
    distinctTracks: 4 + i,
    listenedMs: (count - i) * 45 * MINUTE,
    qualifiedPlays: (count - i) * 15,
  }));
}

function richPayload({ tracks = 20, artists = 5, albums = 3 } = {}) {
  const base = createDemoPayload();
  const trackList = makeTracks(tracks);
  return {
    ...base,
    status: base.status && base.status !== 'empty' ? base.status : 'ready',
    tracks: trackList,
    artists: makeArtists(artists),
    albums: makeAlbums(albums),
    totals: {
      ...(base.totals || {}),
      listenedMs: trackList.reduce((sum, t) => sum + t.listenedMs, 0),
      plays: trackList.reduce((sum, t) => sum + t.plays, 0),
      tracks: tracks,
      artists,
      albums,
    },
  };
}

function withoutAlbums(payload) {
  const { albums: _omitted, ...rest } = payload;
  return rest;
}

function sparsePayload() {
  const base = createDemoPayload();
  return {
    ...base,
    status: base.status && base.status !== 'empty' ? base.status : 'ready',
    tracks: [],
    artists: [],
    albums: [],
    totals: { listenedMs: 0, plays: 0, qualifiedPlays: 0, tracks: 0, artists: 0, albums: 0 },
  };
}

const idsOf = (scenes) => scenes.map((scene) => scene.id);
const isManual = (scene) => scene.manual === true || !(scene.durationMs > 0);
const isRankingId = (id) =>
  /^song-\d+$/.test(id) ||
  id === 'top-track' ||
  /^artist-\d+$/.test(id) ||
  /^album-\d+$/.test(id) ||
  id.startsWith('chart-');

function assertFrame(ids) {
  assert.ok(ids.length >= 2, 'debe haber al menos portada y cierre');
  assert.equal(ids[0], 'cover');
  assert.equal(ids.at(-1), 'final');
  assert.equal(new Set(ids).size, ids.length, 'los ids de escena deben ser únicos');
}

describe('buildScenes: manifiesto', () => {
  test('mantiene la portada al principio y el cierre al final', () => {
    assertFrame(idsOf(buildScenes(richPayload())));
  });

  test('con 3 o más canciones incluye song-3, song-2 y top-track en ese orden', () => {
    for (const count of [3, 20]) {
      const ids = idsOf(buildScenes(richPayload({ tracks: count })));
      const positions = ['song-3', 'song-2', 'top-track'].map((id) => ids.indexOf(id));
      positions.forEach((pos, i) => assert.ok(pos > 0, `falta ${['song-3', 'song-2', 'top-track'][i]} con ${count} canciones`));
      assert.ok(positions[0] < positions[1] && positions[1] < positions[2], `orden incorrecto: ${ids.join(', ')}`);
    }
  });

  test('los artistas aparecen como cuenta atrás descendente hasta el número 1', () => {
    const ids = idsOf(buildScenes(richPayload()));
    const ranks = ids
      .map((id) => /^artist-(\d+)$/.exec(id))
      .filter(Boolean)
      .map((match) => Number(match[1]));
    assert.ok(ranks.length > 0, 'debe haber escenas de artistas');
    for (let i = 1; i < ranks.length; i += 1) {
      assert.ok(ranks[i] < ranks[i - 1], `ranking no descendente: ${ranks.join(', ')}`);
    }
    assert.equal(ranks.at(-1), 1);
  });

  test('incluye la escena de álbumes solo cuando se proporcionan álbumes', () => {
    assert.ok(idsOf(buildScenes(richPayload())).includes('album-1'));
    assert.ok(!idsOf(buildScenes(withoutAlbums(richPayload()))).includes('album-1'));
    assert.ok(!idsOf(buildScenes(richPayload({ albums: 0 }))).includes('album-1'));
  });

  test('chart-five siempre con canciones y chart-twenty solo con más de cinco', () => {
    const five = idsOf(buildScenes(richPayload({ tracks: 5 })));
    assert.ok(five.includes('chart-five'));
    assert.ok(!five.includes('chart-twenty'));

    const six = idsOf(buildScenes(richPayload({ tracks: 6 })));
    assert.ok(six.includes('chart-five'));
    assert.ok(six.includes('chart-twenty'));

    const twenty = idsOf(buildScenes(richPayload({ tracks: 20 })));
    assert.ok(twenty.indexOf('chart-five') < twenty.indexOf('chart-twenty'));
  });

  test('con datos escasos omite todos los rankings pero conserva portada y cierre', () => {
    const ids = idsOf(buildScenes(sparsePayload()));
    assertFrame(ids);
    assert.deepEqual(ids.filter(isRankingId), [], `rankings inesperados: ${ids.join(', ')}`);
  });

  test('el estado vacío devuelve una lista sin escenas', () => {
    assert.deepEqual(buildScenes({ ...createDemoPayload(), status: 'empty' }), []);
  });
});

describe('buildScenes: posición y tiempos', () => {
  test('storyPosition numera las escenas de forma secuencial desde 1', () => {
    const scenes = buildScenes(richPayload());
    scenes.forEach((_, index) => {
      const position = storyPosition(scenes, index);
      assert.equal(position.position, index);
      assert.equal(position.total, scenes.length - 1);
    });
  });

  test('el cierre es manual y las demás escenas avanzan solas', () => {
    const scenes = buildScenes(richPayload());
    assert.ok(isManual(scenes.at(-1)), 'la escena final debe esperar al usuario');
    scenes.slice(1, -1).filter(s => s.id !== 'chart-twenty').forEach((scene) => {
      assert.ok(scene.durationMs > 0, `la escena ${scene.id} necesita duración automática`);
    });
  });

  test('automaticDurationMs suma solo las escenas automáticas', () => {
    const scenes = buildScenes(richPayload());
    const expected = scenes
      .filter((scene) => !isManual(scene))
      .reduce((sum, scene) => sum + scene.durationMs, 0);
    assert.equal(automaticDurationMs(scenes), expected);
  });

  test('una historia rica dura más de 60 s y más que una escasa', () => {
    const rich = automaticDurationMs(buildScenes(richPayload()));
    const sparse = automaticDurationMs(buildScenes(sparsePayload()));
    assert.ok(Number.isFinite(rich));
    assert.ok(rich > MINUTE, `duración rica demasiado corta: ${rich} ms`);
    assert.ok(rich > sparse, `rica (${rich} ms) debería superar a escasa (${sparse} ms)`);
  });

  test('una lista vacía no tiene duración automática', () => {
    assert.equal(automaticDurationMs([]), 0);
  });
});
