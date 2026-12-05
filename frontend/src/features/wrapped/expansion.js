// expansion.js
const NEW_MS = 6000;

export const list = (v) => (Array.isArray(v) ? v.filter(Boolean) : []);
export const pos = (v) => (Number.isFinite(+v) && +v > 0 ? +v : 0);

const best = (items, key = 'listenedMs') =>
  list(items).reduce((top, x) => (pos(x[key]) > pos(top?.[key]) ? x : top), null);

export const genreLeader = (payload) => best(payload?.genres);
export const peakMonth = (payload) => best(payload?.highlights?.months);

export function leaderShare(payload) {
  const genre = genreLeader(payload);
  const total = pos(payload?.totals?.listenedMs);
  if (!genre || !total || pos(genre.listenedMs) > total) return null;
  const pct = Math.round((pos(genre.listenedMs) / total) * 100);
  return pct >= 1 ? { genre, pct } : null;
}

export function expandScenes(baseScenes, payload) {
  const p = payload || {};
  const T = p.totals || {};
  const L = p.highlights?.listening || {};
  const tracks = list(p.tracks);
  const albums = list(p.albums);
  const artists = list(p.artists);
  const base = list(baseScenes).filter((s) => s.id);
  const byId = new Map(base.map((s) => [s.id, s]));
  const used = new Set(['final']);
  const out = [];

  const keep = (id) => {
    const s = byId.get(id);
    if (s && !used.has(id)) {
      used.add(id);
      out.push({ ...s });
    }
  };
  const add = (ok, id, title, tone, kind, extra = {}) => {
    if (ok) out.push({ id, title, tone, durationMs: NEW_MS, manual: false, expanded: true, kind, ...extra });
  };
  const count = (ok, id, title, tone, metric) => add(ok, id, title, tone, 'count', { metric });

  keep('cover');
  keep('opening');
  keep('first-track');
  keep('minutes');
  count(pos(T.activeDays), 'days-active', 'Días con música', 'lilac', 'days');
  count(pos(T.distinctGenres), 'genre-total', 'Géneros escuchados', 'blue', 'genres');
  keep('genres');
  add(leaderShare(p), 'genre-share', 'Tu género dominante', 'coral', 'share');
  count(pos(T.distinctTracks), 'track-count', 'Canciones distintas', 'ink', 'tracks');
  add(tracks[2], 'song-3', 'Tu canción n.º 3', 'lilac', 'podium', { rank: 3 });
  add(tracks[1], 'song-2', 'Tu canción n.º 2', 'blue', 'podium', { rank: 2 });

  const top = byId.get('top-track');
  used.add('top-track');
  if (top && tracks[0]) {
    out.push({
      ...top,
      title: 'Tu canción n.º 1',
      tone: top.tone || 'coral',
      durationMs: Math.max(pos(top.durationMs), NEW_MS),
      expanded: true,
      kind: 'podium',
      rank: 1,
    });
  } else if (top) {
    out.push({ ...top });
  } else {
    add(tracks[0], 'top-track', 'Tu canción n.º 1', 'coral', 'podium', { rank: 1 });
  }

  add(tracks.length >= 3, 'chart-five', `Tu top ${Math.min(5, tracks.length)}`, 'ink', 'chart');
  add(tracks.length > 5, 'chart-twenty', `Tu top ${Math.min(20, tracks.length)}`, 'paper', 'list', { manual: true, durationMs: null });
  keep('track-moments');
  keep('playlists');
  [3, 2, 1].forEach((r) =>
    add(albums[r - 1], `album-${r}`, `Tu álbum n.º ${r}`, ['coral', 'lilac', 'blue'][r - 1], 'album', { rank: r })
  );
  keep('listening-map');
  count(
    L.peakDay?.date && (pos(L.peakDay.listenedMs) || pos(L.peakDay.plays)),
    'peak-day',
    'Tu día récord',
    'blue',
    'day'
  );
  count(pos(T.distinctArtists), 'artist-count', 'Artistas distintos', 'lilac', 'artists');
  [5, 4, 3, 2, 1].forEach((r) =>
    add(artists[r - 1], `artist-${r}`, `Artista n.º ${r}`, r % 2 ? 'ink' : 'blue', 'artist', { rank: r })
  );
  keep('artists');
  count(pos(peakMonth(p)?.listenedMs), 'peak-month', 'Tu mes más intenso', 'coral', 'month');
  count(pos(L.streak?.longest) > 1, 'streak', 'Tu racha más larga', 'lilac', 'streak');
  keep('retrospective');
  base.forEach((s) => keep(s.id));
  const fin = byId.get('final');
  if (fin) out.push({ ...fin });

  return out.map((s, i) => ({ ...s, number: String(i).padStart(2, '0') }));
}

export function expandedMedia(scene, payload) {
  if (!scene?.expanded) return null;
  const p = payload || {};
  const tracks = list(p.tracks);
  const i = (scene.rank || 1) - 1;
  if (scene.kind === 'podium' || scene.kind === 'chart') return tracks[i]?.media ?? null;
  if (scene.kind === 'artist') return list(p.artists)[i]?.topTrack?.media ?? null;
  if (scene.kind === 'album') {
    const album = list(p.albums)[i];
    const t = album?.topTrack;
    if (!t) return null;
    if (typeof t === 'object' && t.media) return t.media;
    const title = typeof t === 'string' ? t : t.title;
    const hit = tracks.find((x) => x.title === title && (!album.artist || x.artist === album.artist));
    return hit?.media ?? null;
  }
  return null;
}
