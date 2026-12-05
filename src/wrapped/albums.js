// src/wrapped/albums.js
'use strict';

const UNKNOWN_ARTIST_KEY = '\u0001unknown';
const MAX_ALBUMS = 3;

function clean(value) {
  if (value === null || value === undefined) return '';
  return String(value).normalize('NFKC').replace(/\s+/g, ' ').trim();
}

function normalize(value) {
  return clean(value).toLowerCase();
}

function compareKeys(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function isValidId(id) {
  return typeof id === 'number' && Number.isFinite(id);
}

function isPositiveMs(ms) {
  return typeof ms === 'number' && Number.isFinite(ms) && ms > 0;
}

/**
 * Records one qualified play of track `id` (lasting `ms`) into its album bucket.
 * Albums are grouped by normalized album title + normalized artist; a missing
 * artist groups under an "unknown" bucket that never collides with a real name.
 * Returns the album bucket, or null when the row cannot be attributed.
 */
function recordAlbum(albums, row, id, ms) {
  if (!(albums instanceof Map) || !row || typeof row !== 'object') return null;
  if (!isValidId(id) || !isPositiveMs(ms)) return null;

  const name = clean(row.album);
  if (!name) return null;

  const artist = clean(row.artist);
  const key = `${normalize(name)}\u0000${artist ? normalize(artist) : UNKNOWN_ARTIST_KEY}`;
  const cover = clean(row.cover_url);
  const title = clean(row.title);

  let album = albums.get(key);
  if (!album) {
    album = {
      key,
      name,
      artist: artist || null,
      cover: null,
      listenedMs: 0,
      qualifiedPlays: 0,
      tracks: new Map(),
    };
    albums.set(key, album);
  }
  if (!album.cover && cover) album.cover = cover;
  album.listenedMs += ms;
  album.qualifiedPlays += 1;

  let track = album.tracks.get(id);
  if (!track) {
    track = {
      id,
      title: title || null,
      artist: artist || null,
      cover: cover || null,
      qualifiedPlays: 0,
      listenedMs: 0,
    };
    album.tracks.set(id, track);
  } else {
    if (!track.title && title) track.title = title;
    if (!track.cover && cover) track.cover = cover;
  }
  track.qualifiedPlays += 1;
  track.listenedMs += ms;

  return album;
}

function compareAlbums(a, b) {
  return (
    b.listenedMs - a.listenedMs ||
    b.qualifiedPlays - a.qualifiedPlays ||
    compareKeys(a.key, b.key)
  );
}

function compareTracks(a, b) {
  return (
    b.listenedMs - a.listenedMs ||
    b.qualifiedPlays - a.qualifiedPlays ||
    a.id - b.id
  );
}

function representativeTrack(album, catalog) {
  const ranked = [...album.tracks.values()].sort(compareTracks);
  if (ranked.length === 0) return null;
  // Prefer the best track that really exists in the catalog; fall back to the
  // best recorded track so the album still points at an actual listened song.
  const chosen = ranked.find((t) => catalog.has(t.id)) || ranked[0];
  const entry = catalog.get(chosen.id) || null;

  return {
    id: chosen.id,
    title: clean(entry && entry.title) || chosen.title || null,
    artist: clean(entry && entry.artist) || chosen.artist || album.artist || null,
    cover: clean(entry && entry.cover) || chosen.cover || album.cover || null,
    media: entry && entry.media !== undefined ? entry.media : null,
  };
}

/**
 * Returns up to 3 ranked albums:
 * {name, artist, cover, topTrack:{id,title,artist,cover,media}, distinctTracks, listenedMs, qualifiedPlays}
 */
function rankAlbums(albums, tracks) {
  if (!(albums instanceof Map)) return [];
  const catalog = tracks instanceof Map ? tracks : new Map();

  return [...albums.values()]
    .filter(
      (album) =>
        album &&
        clean(album.name) &&
        album.listenedMs > 0 &&
        album.tracks instanceof Map &&
        album.tracks.size > 0
    )
    .sort(compareAlbums)
    .slice(0, MAX_ALBUMS)
    .map((album) => {
      const topTrack = representativeTrack(album, catalog);
      return {
        name: album.name,
        artist: album.artist,
        cover: album.cover || (topTrack && topTrack.cover) || null,
        topTrack,
        distinctTracks: album.tracks.size,
        listenedMs: album.listenedMs,
        qualifiedPlays: album.qualifiedPlays,
      };
    });
}

module.exports = { recordAlbum, rankAlbums };
