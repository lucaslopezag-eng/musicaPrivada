import { expandScenes } from './expansion.js';
// Manifiesto de escenas: puro, filtra por disponibilidad ANTES de contar segmentos.
export const SCENE_ORDER = [
  'cover', 'opening', 'first-track', 'minutes', 'genres', 'top-track',
  'track-moments', 'artists', 'listening-map', 'playlists', 'retrospective', 'final',
];

export const SCENE_DURATIONS_MS = Object.freeze({
  opening: 3500, 'first-track': 5500, minutes: 5500, genres: 6500, 'top-track': 6000,
  'track-moments': 7000, artists: 7000, 'listening-map': 6000, playlists: 6000, retrospective: 7000,
});

const META = {
  cover: { number: '00', title: 'Portada', tone: 'ink' },
  opening: { number: '01', title: 'Apertura', tone: 'ink' },
  'first-track': { number: '02', title: 'Primera canción', tone: 'lilac' },
  minutes: { number: '03', title: 'Tiempo escuchado', tone: 'paper' },
  genres: { number: '04', title: 'Géneros', tone: 'coral' },
  'top-track': { number: '05', title: 'Canción más escuchada', tone: 'ink' },
  'track-moments': { number: '06', title: 'Momentos de tus canciones', tone: 'paper' },
  artists: { number: '07', title: 'Artistas', tone: 'lilac' },
  'listening-map': { number: '08', title: 'Mapa de escucha', tone: 'blue' },
  playlists: { number: '09', title: 'Listas', tone: 'coral' },
  retrospective: { number: '10', title: 'Años anteriores', tone: 'paper' },
  final: { number: '11', title: 'Tu tarjeta', tone: 'ink' },
};

const len = (a) => (Array.isArray(a) ? a.length : 0);

export function sceneEligibility(payload) {
  const e = (payload && payload.eligible) || {};
  const live = Boolean(payload && payload.period && payload.status && payload.status !== 'empty');
  return {
    cover: live,
    opening: live && e.opening !== false,
    'first-track': live && e.firstTrack === true && Boolean(payload.firstTrack && payload.firstTrack.title),
    minutes: live && e.minutes === true && ((payload.totals && payload.totals.listenedMs) || 0) > 0,
    genres: live && e.genres === true && len(payload.genres) > 0,
    'top-track': live && e.topTrack === true && len(payload.tracks) > 0,
    'track-moments': live && e.trackMoments === true && len(payload.tracks) > 0,
    artists: live && e.artists === true && len(payload.artists) > 0,
    'listening-map': live && e.listeningMap === true && Boolean(payload.highlights && payload.highlights.listening && payload.highlights.listening.mode),
    playlists: live && e.playlists === true && len(payload.playlists && payload.playlists.items) > 0,
    retrospective: live && e.retrospective === true && len(payload.retrospective && payload.retrospective.periods) >= 2,
    final: live,
  };
}

function baseManifest(payload) {
  const e = sceneEligibility(payload);
  if (!e.cover) return [];
  return SCENE_ORDER.filter(id => e[id]).map((id) => {
    const d = SCENE_DURATIONS_MS[id];
    return Object.freeze({ id, ...META[id], durationMs: d === undefined ? null : d, manual: d === undefined });
  });
}

export const automaticDurationMs = (scenes) => scenes.reduce((n, s) => n + (s.durationMs || 0), 0);

// "Historia 3 de 9": la portada no cuenta como historia.
export function storyPosition(scenes, index) {
  const story = scenes.filter(s => s.id !== 'cover');
  const s = scenes[index];
  return { position: s && s.id !== 'cover' ? story.indexOf(s) + 1 : 0, total: story.length };
}

export function buildScenes(payload) {
  const base = baseManifest(payload);
  if (!base || (Array.isArray(base) && base.length === 0)) return [];
  return expandScenes(base, payload);
}
