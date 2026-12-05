import { expandedMedia } from './expansion.js';
// Plan de audio por escena (puro). La URL la construye `urlFor(media)` (null en demo).
export const CUE_VOLUMES = Object.freeze({ intro: 0.35, firstTrack: 0.45, chorus: 0.55, artist: 0.5, genre: 0.5, final: 0.2 });

// Punto de entrada: estribillo validado si existe; si no, un punto temprano seguro.
export function resolveStartSec({ section, chorusStartMs, durationSec }) {
  const d = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : null;
  const chorus = Number.isFinite(chorusStartMs) && chorusStartMs > 0 ? chorusStartMs / 1000 : null;
  let want;
  if (section === 'chorus') want = chorus !== null ? chorus : (d ? Math.min(45, d * 0.3) : 30);
  else want = d && d >= 60 ? Math.min(6, d * 0.04) : 0;
  if (!d) return Math.max(0, want);
  const max = Math.max(0, d - Math.min(15, d * 0.25));
  if (want > max) want = d < 30 ? 0 : Math.min(d * 0.3, max);
  return Math.max(0, Math.min(want, max));
}

export function cueFromMedia(media, section, volume, urlFor) {
  if (!media || !media.songId) return null;
  const url = urlFor(media);
  if (!url) return null;
  return {
    key: `${media.songId}:${section}`,
    url,
    songId: media.songId,
    section,
    chorusStartMs: Number.isFinite(media.chorusStartMs) ? media.chorusStartMs : null,
    volume,
  };
}

const inherit = (prev, volume) => (prev ? { ...prev, volume: volume === undefined ? prev.volume : volume } : null);

export function baseCues(scenes, payload, urlFor) {
  const first = payload && payload.firstTrack;
  const top = payload && payload.tracks && payload.tracks[0];
  const artist = payload && payload.artists && payload.artists[0];
  const out = [];
  let prev = null;
  for (const s of scenes) {
    let cue;
    switch (s.id) {
      case 'cover': cue = null; break;
      case 'opening': cue = cueFromMedia((first || top || {}).media, 'intro', CUE_VOLUMES.intro, urlFor); break;
      case 'first-track': cue = cueFromMedia(first && first.media, 'intro', CUE_VOLUMES.firstTrack, urlFor) || inherit(prev); break;
      case 'top-track':
      case 'track-moments': cue = cueFromMedia(top && top.media, 'chorus', CUE_VOLUMES.chorus, urlFor) || inherit(prev); break;
      case 'artists': cue = cueFromMedia(artist && artist.topTrack && artist.topTrack.media, 'chorus', CUE_VOLUMES.artist, urlFor) || inherit(prev); break;
      case 'final': cue = inherit(prev, CUE_VOLUMES.final); break; // baja una sola vez
      default: cue = inherit(prev);
    }
    if (s.expanded) cue = cueFromMedia(expandedMedia(s, payload), 'chorus', CUE_VOLUMES.chorus, urlFor) || cue;
    out.push(cue);
    if (cue) prev = cue;
  }
  return out;
}

export function selectionCue(sceneId, payload, value, urlFor) {
  if (value === null || value === undefined || !payload) return null;
  if (sceneId === 'genres') {
    const g = (payload.genres || []).find(x => x.key === value);
    return cueFromMedia(g && g.sample && g.sample.media, 'chorus', CUE_VOLUMES.genre, urlFor);
  }
  if (sceneId === 'track-moments') {
    const t = (payload.tracks || []).find(x => String(x.id) === String(value));
    return cueFromMedia(t && t.media, 'chorus', CUE_VOLUMES.chorus, urlFor);
  }
  if (sceneId === 'artists') {
    const a = (payload.artists || []).find(x => x.key === value);
    return cueFromMedia(a && a.topTrack && a.topTrack.media, 'chorus', CUE_VOLUMES.artist, urlFor);
  }
  return null;
}

// Siguientes pistas DISTINTAS a la actual (metadatos únicamente).
export function prefetchUrls(cues, index, limit = 2) {
  const current = cues[index] && cues[index].url;
  const out = [];
  for (let i = index + 1; i < cues.length && out.length < limit; i += 1) {
    const u = cues[i] && cues[i].url;
    if (u && u !== current && !out.includes(u)) out.push(u);
  }
  return out;
}
