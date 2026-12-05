'use strict';
// Pruebas puras del contrato v3 (sin base de datos). Ejecutar: node --test test/
const assert = require('node:assert/strict');
const test = typeof globalThis.test === 'function' ? globalThis.test : require('node:test').test;
const v3 = require('../src/wrapped/v3');

const NOW_2027 = Date.UTC(2027, 1, 1);
let pid = 0;
const song = (id, extra = {}) => ({
  s_id: id, title: `Pista ${id}`, artist: 'Artista Uno', genre: 'Pop', cover_url: null,
  chorus_start_ms: null, duration: 200000, rev: 1, ...extra,
});
const play = (at, songId, ms, extra = {}) => ({
  id: ++pid, song_id: songId, played_at: at, ms, is_ai: 0, play_context: null, play_context_id: null,
  ...(songId === null ? { s_id: null } : song(songId)), ...extra,
});
const period2026 = (nowMs = NOW_2027) => v3.resolvePeriod({ kind: 'year', year: 2026 }, { availableYears: ['2026'], nowMs });
const compute = (plays, extra = {}) => v3.computeWrapped({ plays, period: period2026(), availableYears: ['2026'], nowMs: NOW_2027, ...extra });
const many = (n, songId, ms, startDay = 1, extra = {}) => Array.from({ length: n }, (_, i) =>
  play(`2026-05-${String(startDay + i).padStart(2, '0')} 10:00:00`, songId, ms, extra));

test('parseYearParam acepta año, all y vacío; rechaza el resto', () => {
  assert.deepEqual(v3.parseYearParam(undefined), { kind: 'default' });
  assert.deepEqual(v3.parseYearParam('all'), { kind: 'all' });
  assert.deepEqual(v3.parseYearParam('2025'), { kind: 'year', year: 2025 });
  assert.ok(v3.parseYearParam('20x5').error);
  assert.ok(v3.parseYearParam('1800').error);
  assert.ok(v3.parseYearParam(['2025', '2026']).error);
});

test('periodo anual en Europe/Madrid y año en curso cortado en ahora', () => {
  const p = period2026();
  assert.equal(new Date(p.startMs).toISOString(), '2025-12-31T23:00:00.000Z');
  assert.equal(new Date(p.endMs).toISOString(), '2026-12-31T23:00:00.000Z');
  assert.equal(p.type, 'year');
  const now = Date.UTC(2026, 11, 5, 10);
  const ytd = period2026(now);
  assert.equal(ytd.type, 'ytd');
  assert.equal(ytd.endMs, now);
  assert.equal(new Date(v3.zonedToUtc(2026, 3, 29)).toISOString(), '2026-03-28T23:00:00.000Z');
});

test('tramo comparable del año en curso, incluido 29 de febrero', () => {
  const ytd = v3.resolvePeriod({ kind: 'year', year: 2028 }, { availableYears: [], nowMs: Date.UTC(2028, 1, 29, 12) });
  const r = v3.comparableRange(ytd, 2027);
  assert.equal(new Date(r.startMs).toISOString(), '2026-12-31T23:00:00.000Z');
  assert.equal(new Date(r.endMs).toISOString(), '2027-02-28T12:00:00.000Z');
});

test('límites de año local (Nochevieja/Año Nuevo)', () => {
  const r = compute([
    play('2025-12-31 22:59:00', 1, 60000),
    play('2025-12-31 23:30:00', 1, 60000),
    play('2026-12-31 22:30:00', 1, 60000),
    play('2026-12-31T23:10:00Z', 1, 60000),
  ]);
  assert.equal(r.totals.validPlays, 2);
  assert.equal(r.firstTrack.localDate, '2026-01-01');
});

test('ranking de canciones: reproducciones, tiempo, id', () => {
  const r = compute([
    ...many(3, 1, 100000, 1),
    ...many(3, 3, 200000, 4),
    ...many(3, 2, 200000, 7),
    ...many(4, 4, 20000, 10),
  ]);
  assert.deepEqual(r.tracks.map(t => t.id), [4, 2, 3, 1]);
  assert.equal(r.status, 'ready');
  assert.equal(r.tracks[0].receipt.topMonth, '2026-05');
});

test('IA y pistas borradas suman tiempo sin atribuirse; primera pista borrada omite la escena', () => {
  const r = compute([
    play('2026-02-01 09:00:00', null, 60000, { is_ai: 1 }),
    play('2026-02-02 09:00:00', 77, 60000, { s_id: null, title: null }),
    play('2026-02-03 09:00:00', 1, 60000),
  ]);
  assert.equal(r.totals.listenedMs, 180000);
  assert.equal(r.totals.aiPlays, 1);
  assert.equal(r.totals.deletedTrackPlays, 1);
  assert.deepEqual(r.tracks.map(t => t.id), [1]);
  assert.equal(r.firstTrack, null);
  assert.equal(r.firstTrackStatus, 'deleted');
  assert.equal(r.eligible.firstTrack, false);
  assert.equal(r.status, 'sparse');
});

test('sin escuchas: empty y ninguna escena elegible', () => {
  const r = compute([]);
  assert.equal(r.status, 'empty');
  assert.ok(Object.values(r.eligible).every(v => v === false));
});

test('duraciones nulas, negativas y outliers se excluyen y se informan', () => {
  const r = compute([
    play('2026-03-01 10:00:00', 1, -5),
    play('2026-03-01 11:00:00', 1, 0),
    play('2026-03-01 12:00:00', 1, null),
    play('2026-03-01 13:00:00', 1, 5 * 3600 * 1000),
    play('2026-03-01 14:00:00', 1, 30000),
  ]);
  assert.deepEqual(r.totals.excluded, { invalidDate: 0, invalidDuration: 3, outlier: 1 });
  assert.equal(r.totals.listenedMs, 30000);
});

test('artistas: normalización estable, vacíos fuera, cadenas múltiples intactas', () => {
  const r = compute([
    play('2026-04-01 10:00:00', 1, 60000, { artist: 'Rosalía ' }),
    play('2026-04-02 10:00:00', 2, 60000, { artist: 'rosalía' }),
    play('2026-04-03 10:00:00', 3, 30000, { artist: '' }),
    play('2026-04-04 10:00:00', 4, 30000, { artist: 'A & B' }),
  ]);
  assert.deepEqual(r.artists.map(a => a.key), ['rosalía', 'a & b']);
  assert.equal(r.artists[0].distinctTracks, 2);
  assert.equal(r.artists[0].topTrack.id, 1);
});

test('géneros vacíos no habilitan la escena', () => {
  const r = compute(many(12, 1, 60000, 1, { genre: '  ' }));
  assert.equal(r.genres.length, 0);
  assert.equal(r.eligible.genres, false);
});

test('mapa de escucha: hora dominante con 5 escuchas en 3 días; si no, día pico', () => {
  const hourPlays = ['05', '05', '06', '07', '07'].map((d, i) => play(`2026-01-${d} 20:${String(10 + i).padStart(2, '0')}:00`, 1, 60000));
  const r = compute(hourPlays);
  assert.equal(r.highlights.listening.mode, 'hour');
  assert.equal(r.highlights.listening.dominantHour.hour, 21);
  const r2 = compute(hourPlays.slice(0, 4));
  assert.equal(r2.highlights.listening.mode, 'day');
});

test('cambio de hora de octubre: ambas 02:xx locales', () => {
  const r = compute([play('2026-10-25 00:30:00', 1, 60000), play('2026-10-25 01:30:00', 1, 60000)]);
  assert.equal(r.highlights.listening.hourly[2].qualifiedPlays, 2);
});

test('listas solo con contexto registrado, sin inferir el historial previo', () => {
  const ctx = { play_context: 'playlist', play_context_id: 5 };
  const plays = [
    ...many(3, 1, 60000, 1, ctx),
    ...many(5, 2, 60000, 10),
  ];
  const without = compute(plays, { playlists: [{ id: 5, name: 'Tren' }] });
  assert.equal(without.eligible.playlists, false);
  const withCov = compute(plays, {
    playlists: [{ id: 5, name: 'Tren' }],
    contextCoverageStartMs: Date.UTC(2026, 4, 1),
  });
  assert.equal(withCov.eligible.playlists, true);
  assert.equal(withCov.playlists.partialCoverage, true);
  assert.deepEqual(withCov.playlists.items.map(i => [i.name, i.qualifiedPlays]), [['Tren', 3]]);
});

test('retrospectiva comparable exige muestra mínima en ambos periodos', () => {
  const plays = many(12, 1, 60000, 1);
  const ok = compute(plays, { comparisons: [{ year: 2025, startMs: 0, endMs: 1, listenedMs: 900000, qualifiedPlays: 15 }] });
  assert.equal(ok.eligible.retrospective, true);
  assert.deepEqual(ok.retrospective.periods.map(p => p.key), ['2025', '2026']);
  const low = compute(plays, { comparisons: [{ year: 2025, startMs: 0, endMs: 1, listenedMs: 9000, qualifiedPlays: 2 }] });
  assert.equal(low.eligible.retrospective, false);
});
