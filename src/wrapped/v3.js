'use strict';
const { recordAlbum, rankAlbums } = require('./albums');

const SCHEMA_VERSION = 3;
const TIME_ZONE = 'Europe/Madrid';
const QUALIFIED_MS = 10_000;
const MAX_PLAY_MS = 4 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const TOP_LIMIT = 10;
const PLAYLIST_LIMIT = 5;
const PLAYLIST_MIN_PLAYS = 3;
const HOUR_MIN_PLAYS = 5;
const HOUR_MIN_DAYS = 3;
const READY_MIN_QUALIFIED = 10;
const RETRO_MIN_PLAYS = 10;
const RETRO_MAX_PERIODS = 5;
const BANDS = Object.freeze([
  Object.freeze({ from: 0, to: 6, key: 'night', label: 'Madrugada' }),
  Object.freeze({ from: 6, to: 12, key: 'morning', label: 'Mañana' }),
  Object.freeze({ from: 12, to: 18, key: 'afternoon', label: 'Tarde' }),
  Object.freeze({ from: 18, to: 24, key: 'evening', label: 'Noche' }),
]);

const WEEKDAYS = Object.freeze({ Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 });
const partsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  weekday: 'short',
});

const SQLITE_UTC_RE = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3})\d*)?)?$/;
const ISO_ZONED_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/i;

function pad2(n) {
  return String(n).padStart(2, '0');
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function compareIds(a, b) {
  const na = Number(a);
  const nb = Number(b);
  if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
  const sa = String(a);
  const sb = String(b);
  return sa < sb ? -1 : sa > sb ? 1 : 0;
}

function zonedParts(ms) {
  const out = {};
  for (const { type, value } of partsFormatter.formatToParts(new Date(ms))) {
    if (type === 'weekday') out.weekday = WEEKDAYS[value];
    else if (type !== 'literal') out[type] = Number(value);
  }
  return {
    year: out.year,
    month: out.month,
    day: out.day,
    hour: out.hour === 24 ? 0 : out.hour,
    minute: out.minute,
    second: out.second,
    weekday: out.weekday,
  };
}

function offsetAt(ms) {
  const p = zonedParts(ms);
  const wallAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return wallAsUtc - Math.floor(ms / 1000) * 1000;
}

function zonedToUtc(year, month, day, hour = 0, minute = 0, second = 0) {
  const wall = Date.UTC(year, month - 1, day, hour, minute, second);
  const firstGuess = wall - offsetAt(wall);
  // Second pass corrects guesses that land on the other side of a DST transition.
  return wall - offsetAt(firstGuess);
}

function iso(ms) {
  return ms == null || !Number.isFinite(ms) ? null : new Date(ms).toISOString();
}

function toSqlUtc(ms) {
  return ms == null || !Number.isFinite(ms)
    ? null
    : new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
}

function parseYearParam(value) {
  if (value === undefined || value === null) return { kind: 'default' };
  if (typeof value !== 'string' && typeof value !== 'number') return { error: true };
  const s = String(value).trim().toLowerCase();
  if (s === '') return { kind: 'default' };
  if (s === 'all') return { kind: 'all' };
  if (/^\d{4}$/.test(s)) {
    const year = Number(s);
    if (year >= 1970) return { kind: 'year', year };
  }
  return { error: true };
}

function parsePlayedAt(value) {
  if (value instanceof Date) {
    const t = value.getTime();
    return Number.isFinite(t) ? t : null;
  }
  if (typeof value !== 'string') return null;
  const s = value.trim();
  const m = SQLITE_UTC_RE.exec(s);
  if (m) {
    const [, y, mo, d, h, mi, se = '0', frac = '0'] = m;
    const ms = Number(frac.padEnd(3, '0'));
    const t = Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(se), ms);
    const check = new Date(t);
    if (
      !Number.isFinite(t) ||
      check.getUTCFullYear() !== Number(y) ||
      check.getUTCMonth() !== Number(mo) - 1 ||
      check.getUTCDate() !== Number(d) ||
      check.getUTCHours() !== Number(h) ||
      check.getUTCMinutes() !== Number(mi) ||
      check.getUTCSeconds() !== Number(se)
    ) {
      return null;
    }
    return t;
  }
  if (ISO_ZONED_RE.test(s)) {
    const t = Date.parse(s);
    return Number.isFinite(t) ? t : null;
  }
  return null;
}

function resolvePeriod(selection, { availableYears = [], nowMs = Date.now() } = {}) {
  if (!selection || selection.error) return null;
  const currentYear = zonedParts(nowMs).year;

  if (selection.kind === 'all') {
    return { type: 'all', key: 'all', year: null, startMs: null, endMs: nowMs };
  }

  let year;
  if (selection.kind === 'year') {
    year = selection.year;
  } else {
    const years = (availableYears || [])
      .map(Number)
      .filter((y) => Number.isInteger(y) && y <= currentYear);
    year = years.length ? Math.max(...years) : currentYear;
  }
  if (!Number.isInteger(year) || year > currentYear) return null;

  const startMs = zonedToUtc(year, 1, 1);
  if (year === currentYear) {
    return { type: 'ytd', key: String(year), year, startMs, endMs: nowMs };
  }
  return { type: 'year', key: String(year), year, startMs, endMs: zonedToUtc(year + 1, 1, 1) };
}

function comparableRange(period, year) {
  if (!period || period.type === 'all' || !Number.isInteger(year)) return null;
  const startMs = zonedToUtc(year, 1, 1);
  const yearEndMs = zonedToUtc(year + 1, 1, 1);
  if (period.type === 'year') return { year, startMs, endMs: yearEndMs };

  const p = zonedParts(period.endMs);
  const day = p.month === 2 && p.day === 29 && !isLeapYear(year) ? 28 : p.day;
  const subSecond = ((period.endMs % 1000) + 1000) % 1000;
  const endMs = zonedToUtc(year, p.month, day, p.hour, p.minute, p.second) + subSecond;
  return { year, startMs, endMs: Math.max(startMs, Math.min(endMs, yearEndMs)) };
}

function publicPeriod(period, historyStartMs) {
  const startMs = period.type === 'all' ? numberOrNull(historyStartMs) : period.startMs;
  const lastMs = period.endMs - 1;
  const hasLastDay = Number.isFinite(lastMs) && (startMs == null || lastMs >= startMs);
  return {
    key: period.key,
    type: period.type,
    year: period.year,
    start: iso(startMs),
    end: iso(period.endMs),
    lastDay: hasLastDay ? dayKeyOf(zonedParts(lastMs)) : null,
    timeZone: TIME_ZONE,
  };
}

function normalizeName(name) {
  if (typeof name !== 'string') return '';
  return name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('es');
}

function compareTracks(a, b) {
  return (
    b.qualifiedPlays - a.qualifiedPlays ||
    b.listenedMs - a.listenedMs ||
    compareIds(a.id, b.id)
  );
}

function compareGroups(a, b) {
  return b.listenedMs - a.listenedMs || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
}

function numberOrNull(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function dayKeyOf(parts) {
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
}

function trackRef(tr) {
  if (!tr) return null;
  return {
    id: tr.id,
    title: tr.title ?? null,
    artist: tr.artist ?? null,
    cover: tr.cover ?? null,
    media: tr.media ?? null,
  };
}

function addToGroup(map, name, id, ms, day) {
  const key = normalizeName(name);
  if (!key) return null;
  let group = map.get(key);
  if (!group) {
    group = { key, names: new Map(), tracks: new Map(), days: new Set(), qualifiedPlays: 0, listenedMs: 0 };
    map.set(key, group);
  }
  const shown = String(name).trim().replace(/\s+/g, ' ');
  group.names.set(shown, (group.names.get(shown) || 0) + 1);

  let track = group.tracks.get(id);
  if (!track) {
    track = { id, qualifiedPlays: 0, listenedMs: 0 };
    group.tracks.set(id, track);
  }
  track.qualifiedPlays += 1;
  track.listenedMs += ms;

  group.days.add(day);
  group.qualifiedPlays += 1;
  group.listenedMs += ms;
  return group;
}

function displayName(g) {
  let best = null;
  let bestCount = -1;
  for (const [name, count] of g.names || []) {
    if (count > bestCount) {
      best = name;
      bestCount = count;
    }
  }
  return best ?? g.key;
}

function topMonth(map) {
  let bestKey = null;
  let bestMs = -1;
  for (const [key, value] of map) {
    const ms = typeof value === 'number' ? value : (value && value.listenedMs) || 0;
    if (ms > bestMs || (ms === bestMs && bestKey !== null && key < bestKey)) {
      bestKey = key;
      bestMs = ms;
    }
  }
  return bestKey;
}

function longestStreak(activeDays) {
  const days = [...activeDays].sort();
  let best = { days: 0, start: null, end: null };
  let runStart = null;
  let runLength = 0;
  let previous = null;
  for (const key of days) {
    const [y, m, d] = key.split('-').map(Number);
    const dayNumber = Date.UTC(y, m - 1, d) / DAY_MS;
    if (previous !== null && dayNumber === previous + 1) {
      runLength += 1;
    } else {
      runLength = 1;
      runStart = key;
    }
    previous = dayNumber;
    if (runLength > best.days) best = { days: runLength, start: runStart, end: key };
  }
  return { longest: best.days, startDay: best.start, endDay: best.end };
}

function computeWrapped({
  plays,
  period,
  nowMs,
  availableYears,
  historyStartMs = null,
  contextCoverageStartMs = null,
  playlists = [],
  comparisons = [],
}) {
  const excluded = { invalidDate: 0, invalidDuration: 0, outlier: 0 };

  const rows = [];
  for (const row of plays || []) {
    const t = parsePlayedAt(row && row.played_at);
    if (t == null) {
      excluded.invalidDate += 1;
      continue;
    }
    if (period.startMs !== null && t < period.startMs) continue;
    if (t >= period.endMs) continue;
    rows.push({ row, t });
  }
  rows.sort((a, b) => a.t - b.t || compareIds(a.row.id, b.row.id));

  let validPlays = 0;
  let listenedMs = 0;
  let qualifiedPlays = 0;
  let contextRecordedPlays = 0;
  let aiPlays = 0;
  let unattributedPlays = 0;
  let deletedTrackPlays = 0;

  const activeDays = new Set();
  const qualifiedDays = new Set();
  const months = new Map();
  const dayTotals = new Map();
  const years = new Map();
  const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, qualifiedPlays: 0, listenedMs: 0, days: new Set() }));
  const tracks = new Map();
  const artists = new Map();
  const albums = new Map();
  const genres = new Map();
  const contexts = new Map();
  let first = null;

  for (const { row, t } of rows) {
    const ms = row.ms === null || row.ms === undefined || row.ms === '' ? NaN : Number(row.ms);
    if (!Number.isFinite(ms) || ms <= 0) { excluded.invalidDuration += 1; continue; }
    if (ms > MAX_PLAY_MS) { excluded.outlier += 1; continue; }
    const p = zonedParts(t);
    const day = dayKeyOf(p);
    const month = day.slice(0, 7);
    validPlays += 1;
    listenedMs += ms;
    activeDays.add(day);
    months.set(month, (months.get(month) || 0) + ms);
    const dt = dayTotals.get(day) || { listenedMs: 0, plays: 0 };
    dt.listenedMs += ms; dt.plays += 1;
    dayTotals.set(day, dt);
    const yr = years.get(p.year) || { listenedMs: 0, qualifiedPlays: 0 };
    yr.listenedMs += ms;
    years.set(p.year, yr);
    hours[p.hour].listenedMs += ms;
    if (ms <= QUALIFIED_MS) continue;

    qualifiedPlays += 1;
    yr.qualifiedPlays += 1;
    qualifiedDays.add(day);
    hours[p.hour].qualifiedPlays += 1;
    hours[p.hour].days.add(day);
    if (row.play_context !== null && row.play_context !== undefined) contextRecordedPlays += 1;
    if (row.song_id === null || row.song_id === undefined) {
      if (Number(row.is_ai) === 1) aiPlays += 1; else unattributedPlays += 1;
      continue;
    }
    if (!first) first = { row, t, day };
    if (row.s_id === null || row.s_id === undefined) { deletedTrackPlays += 1; continue; }

    const id = Number(row.s_id);
    let tr = tracks.get(id);
    if (!tr) {
      tr = {
        id, title: row.title || '', artist: row.artist || '', genre: row.genre || null,
        cover: row.cover_url || null,
        media: { songId: id, rev: numberOrNull(row.rev), chorusStartMs: numberOrNull(row.chorus_start_ms), durationMs: numberOrNull(row.duration) },
        qualifiedPlays: 0, listenedMs: 0, days: new Set(), months: new Map(), firstAt: t,
      };
      tracks.set(id, tr);
    }
    tr.qualifiedPlays += 1;
    tr.listenedMs += ms;
    tr.days.add(day);
    tr.months.set(month, (tr.months.get(month) || 0) + ms);
    recordAlbum(albums, row, id, ms);
    addToGroup(artists, row.artist, id, ms, day);
    addToGroup(genres, row.genre, id, ms, day);

    const ctxId = numberOrNull(row.play_context_id);
    if (row.play_context === 'playlist' && ctxId !== null) {
      const c = contexts.get(ctxId) || { id: ctxId, qualifiedPlays: 0, listenedMs: 0, tracks: new Map() };
      c.qualifiedPlays += 1;
      c.listenedMs += ms;
      const ct = c.tracks.get(id) || { id, qualifiedPlays: 0, listenedMs: 0 };
      ct.qualifiedPlays += 1; ct.listenedMs += ms;
      c.tracks.set(id, ct);
      contexts.set(ctxId, c);
    }
  }

  const tracksOut = [...tracks.values()].sort(compareTracks).slice(0, 20).map((tr, i) => ({
    rank: i + 1,
    ...trackRef(tr),
    genre: tr.genre,
    qualifiedPlays: tr.qualifiedPlays,
    listenedMs: tr.listenedMs,
    receipt: {
      qualifiedPlays: tr.qualifiedPlays,
      listenedMs: tr.listenedMs,
      activeDays: tr.days.size,
      topMonth: topMonth(tr.months),
      firstPlayedAt: iso(tr.firstAt),
      firstEverAt: null,
    },
  }));

  const groupOut = (map) => [...map.values()].sort(compareGroups).slice(0, TOP_LIMIT).map((g, i) => {
    const rep = [...g.tracks.values()].sort(compareTracks)[0];
    const repTrack = rep ? tracks.get(rep.id) : null;
    return {
      rank: i + 1,
      key: g.key,
      name: displayName(g),
      listenedMs: g.listenedMs,
      qualifiedPlays: g.qualifiedPlays,
      activeDays: g.days.size,
      distinctTracks: g.tracks.size,
      cover: repTrack ? repTrack.cover : null,
      topTrack: repTrack ? { ...trackRef(repTrack), qualifiedPlays: rep.qualifiedPlays, listenedMs: rep.listenedMs } : null,
    };
  });
  const artistsOut = groupOut(artists);
  const genresOut = groupOut(genres).map(({ topTrack, cover, ...g }) => ({ ...g, sample: topTrack }));

  // Mapa de escucha: hora dominante solo con muestra suficiente; si no, el día pico.
  let dominant = null;
  for (const h of hours) {
    if (h.qualifiedPlays === 0) continue;
    if (!dominant || h.qualifiedPlays > dominant.qualifiedPlays
      || (h.qualifiedPlays === dominant.qualifiedPlays && h.listenedMs > dominant.listenedMs)) dominant = h;
  }
  const hourEligible = Boolean(dominant && dominant.qualifiedPlays >= HOUR_MIN_PLAYS && dominant.days.size >= HOUR_MIN_DAYS);
  let dominantBand = null;
  for (const b of BANDS) {
    let q = 0; let bms = 0;
    for (let h = b.from; h < b.to; h += 1) { q += hours[h].qualifiedPlays; bms += hours[h].listenedMs; }
    if (q > 0 && (!dominantBand || q > dominantBand.qualifiedPlays || (q === dominantBand.qualifiedPlays && bms > dominantBand.listenedMs))) {
      dominantBand = { key: b.key, label: b.label, from: b.from, to: b.to, qualifiedPlays: q, listenedMs: bms };
    }
  }
  let peakDay = null;
  for (const [date, v] of [...dayTotals].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (!peakDay || v.listenedMs > peakDay.listenedMs) peakDay = { date, listenedMs: v.listenedMs, plays: v.plays };
  }
  const listening = {
    mode: hourEligible ? 'hour' : (activeDays.size >= 2 && peakDay ? 'day' : null),
    hourly: hours.map(h => ({ hour: h.hour, qualifiedPlays: h.qualifiedPlays, listenedMs: h.listenedMs })),
    dominantHour: dominant ? { hour: dominant.hour, qualifiedPlays: dominant.qualifiedPlays, activeDays: dominant.days.size } : null,
    dominantBand,
    peakDay,
    streak: longestStreak(activeDays),
    thresholds: { minPlays: HOUR_MIN_PLAYS, minDays: HOUR_MIN_DAYS },
  };

  // Listas: solo con telemetría de contexto, desde su implantación.
  const playlistsOut = { eligible: false, coverageStart: null, partialCoverage: false, recordedPlays: contextRecordedPlays, items: [] };
  if (contextCoverageStartMs !== null && contextCoverageStartMs < period.endMs) {
    const baseStart = period.startMs !== null ? period.startMs : historyStartMs;
    const effective = baseStart !== null ? Math.max(contextCoverageStartMs, baseStart) : contextCoverageStartMs;
    const names = new Map(playlists.map(p => [Number(p.id), p]));
    const known = [...contexts.values()].filter(c => names.has(c.id));
    playlistsOut.coverageStart = iso(effective);
    playlistsOut.partialCoverage = baseStart === null || contextCoverageStartMs > baseStart;
    playlistsOut.items = known
      .sort((a, b) => (b.qualifiedPlays - a.qualifiedPlays) || (b.listenedMs - a.listenedMs) || (a.id - b.id))
      .slice(0, PLAYLIST_LIMIT)
      .map(c => ({
        id: c.id,
        name: names.get(c.id).name,
        qualifiedPlays: c.qualifiedPlays,
        listenedMs: c.listenedMs,
        covers: [...c.tracks.values()].sort(compareTracks).map(t => tracks.get(t.id)?.cover).filter(Boolean).slice(0, 3),
      }));
    const total = known.reduce((n, c) => n + c.qualifiedPlays, 0);
    playlistsOut.eligible = playlistsOut.items.length > 0 && total >= PLAYLIST_MIN_PLAYS;
  }

  // Retrospectiva: tramos comparables (o años completos en Histórico).
  const currentYear = zonedParts(nowMs).year;
  const retrospective = { mode: period.type === 'all' ? 'years' : 'comparable', eligible: false, minPlays: RETRO_MIN_PLAYS, periods: [] };
  if (period.type === 'all') {
    retrospective.periods = [...years].sort((a, b) => a[0] - b[0]).map(([y, v]) => ({
      key: String(y), year: y, listenedMs: v.listenedMs, qualifiedPlays: v.qualifiedPlays, partial: y === currentYear, current: false,
    }));
    retrospective.eligible = retrospective.periods.filter(p => !p.partial && p.qualifiedPlays >= RETRO_MIN_PLAYS).length >= 2;
  } else {
    const prev = comparisons
      .filter(c => c.qualifiedPlays >= RETRO_MIN_PLAYS)
      .sort((a, b) => a.year - b.year)
      .map(c => ({
        key: String(c.year), year: c.year, start: iso(c.startMs), end: iso(c.endMs),
        lastDay: dayKeyOf(zonedParts(c.endMs - 1)), listenedMs: c.listenedMs, qualifiedPlays: c.qualifiedPlays,
        partial: period.type === 'ytd', current: false,
      }));
    retrospective.periods = [...prev, {
      key: period.key, year: period.year, start: iso(period.startMs), end: iso(period.endMs),
      lastDay: dayKeyOf(zonedParts(period.endMs - 1)), listenedMs, qualifiedPlays,
      partial: period.type === 'ytd', current: true,
    }];
    retrospective.eligible = qualifiedPlays >= RETRO_MIN_PLAYS && prev.length >= 1;
  }

  let firstTrack = null;
  let firstTrackStatus = 'none';
  if (first) {
    const tr = first.row.s_id === null || first.row.s_id === undefined ? null : tracks.get(Number(first.row.s_id));
    if (!tr) firstTrackStatus = 'deleted';
    else {
      firstTrackStatus = 'ok';
      firstTrack = {
        ...trackRef(tr),
        playedAt: iso(first.t),
        localDate: first.day,
        historyBeginsInPeriod: period.startMs === null || (historyStartMs !== null && historyStartMs >= period.startMs),
      };
    }
  }

  const status = validPlays === 0 ? 'empty'
    : (qualifiedPlays < READY_MIN_QUALIFIED || tracksOut.length === 0 ? 'sparse' : 'ready');
  const live = status !== 'empty';

  return {
    schemaVersion: SCHEMA_VERSION,
    status,
    generatedAt: iso(nowMs),
    availableYears,
    historyStart: iso(historyStartMs),
    period: publicPeriod(period, historyStartMs),
    totals: {
      listenedMs,
      minutes: Math.floor(listenedMs / 60000),
      validPlays,
      qualifiedPlays,
      activeDays: activeDays.size,
      qualifiedDays: qualifiedDays.size,
      distinctTracks: tracks.size,
      distinctArtists: artists.size,
      distinctGenres: genres.size,
      aiPlays,
      unattributedPlays,
      deletedTrackPlays,
      excluded,
    },
    eligible: {
      opening: live,
      firstTrack: live && firstTrack !== null,
      minutes: live && listenedMs > 0,
      genres: live && genresOut.length > 0,
      topTrack: live && tracksOut.length > 0,
      trackMoments: live && tracksOut.length > 0,
      artists: live && artistsOut.length > 0,
      listeningMap: live && listening.mode !== null,
      playlists: live && playlistsOut.eligible,
      retrospective: live && retrospective.eligible,
      final: live,
    },
    firstTrack,
    firstTrackStatus,
    tracks: tracksOut,
    albums: rankAlbums(albums, tracks),
    artists: artistsOut,
    genres: genresOut,
    highlights: {
      listening,
      months: [...months].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([month, ms]) => ({ month, listenedMs: ms })),
    },
    playlists: playlistsOut,
    retrospective,
    methodology: {
      timeZone: TIME_ZONE,
      qualifiedMs: QUALIFIED_MS,
      maxPlayMs: MAX_PLAY_MS,
      trackRanking: 'qualifiedPlays DESC, listenedMs DESC, id ASC',
      groupRanking: 'listenedMs DESC, normalizedKey ASC',
    },
  };
}

const AGG_SQL = `
  SELECT
    COALESCE(SUM(CASE WHEN listen_duration_ms > 0 AND listen_duration_ms <= ? THEN listen_duration_ms ELSE 0 END), 0) AS ms,
    COALESCE(SUM(CASE WHEN listen_duration_ms > ? AND listen_duration_ms <= ? THEN 1 ELSE 0 END), 0) AS qualified
  FROM play_history
  WHERE username = ? AND played_at >= ? AND played_at < ?
    AND datetime(played_at) >= ? AND datetime(played_at) < ?`;

async function buildWrappedV3({ db, user, selection, nowMs = Date.now(), hasContext = false }) {
  // 1 de enero nunca cae en horario de verano: +1 h da el año local exacto.
  const [yearRows, historyRow] = await Promise.all([
    db.all("SELECT DISTINCT strftime('%Y', datetime(played_at, '+1 hour')) AS y FROM play_history WHERE username = ? AND played_at IS NOT NULL", [user]),
    db.get('SELECT MIN(played_at) AS first FROM play_history WHERE username = ?', [user]),
  ]);
  const availableYears = (yearRows || []).map(r => r.y).filter(y => /^\d{4}$/.test(y || '')).sort().reverse();
  const historyStartMs = historyRow && historyRow.first ? parsePlayedAt(historyRow.first) : null;
  const period = resolvePeriod(selection, { availableYears, nowMs });

  const cols = `p.id, p.song_id, p.played_at, p.listen_duration_ms AS ms, p.is_ai,
    s.id AS s_id, s.title, s.artist, s.genre, s.album, s.cover_url, s.chorus_start_ms, s.duration, s.rev${hasContext ? ', p.play_context, p.play_context_id' : ''}`;
  let where = 'p.username = ?';
  const params = [user];
  if (period.startMs !== null) {
    where += ' AND p.played_at >= ? AND p.played_at < ?';
    params.push(toSqlUtc(period.startMs - DAY_MS), toSqlUtc(period.endMs + DAY_MS));
  }
  const playsQuery = `SELECT ${cols} FROM play_history p
    LEFT JOIN songs s ON s.id = p.song_id AND s.username = p.username
    WHERE ${where}`;

  const prevYears = period.type === 'all' ? [] : availableYears.map(Number).filter(y => y < period.year).slice(0, RETRO_MAX_PERIODS);
  const [plays, coverageRow, playlists, comparisons] = await Promise.all([
    db.all(playsQuery, params),
    hasContext ? db.get('SELECT MIN(played_at) AS first FROM play_history WHERE username = ? AND play_context IS NOT NULL', [user]) : null,
    hasContext ? db.all('SELECT id, name FROM playlists WHERE username = ?', [user]) : [],
    Promise.all(prevYears.map(async (y) => {
      const r = comparableRange(period, y);
      const row = await db.get(AGG_SQL, [
        MAX_PLAY_MS, QUALIFIED_MS, MAX_PLAY_MS, user,
        toSqlUtc(r.startMs - DAY_MS), toSqlUtc(r.endMs + DAY_MS), toSqlUtc(r.startMs), toSqlUtc(r.endMs),
      ]);
      return { year: y, startMs: r.startMs, endMs: r.endMs, listenedMs: Number(row && row.ms) || 0, qualifiedPlays: Number(row && row.qualified) || 0 };
    })),
  ]);

  const result = computeWrapped({
    plays: plays || [],
    period,
    availableYears,
    nowMs,
    historyStartMs,
    contextCoverageStartMs: coverageRow && coverageRow.first ? parsePlayedAt(coverageRow.first) : null,
    playlists: playlists || [],
    comparisons,
  });

  // Primera escucha de toda la vida (etiquetada como tal) para el top.
  const ids = result.tracks.map(t => t.id);
  if (ids.length) {
    const rows = await db.all(
      `SELECT song_id, MIN(played_at) AS first FROM play_history
       WHERE username = ? AND listen_duration_ms > ? AND song_id IN (${ids.map(() => '?').join(',')})
       GROUP BY song_id`,
      [user, QUALIFIED_MS, ...ids]
    );
    const byId = new Map((rows || []).map(r => [Number(r.song_id), parsePlayedAt(r.first)]));
    for (const t of result.tracks) {
      const ms = byId.get(t.id);
      t.receipt.firstEverAt = ms === null || ms === undefined ? null : iso(ms);
    }
  }
  return result;
}

module.exports = {
  SCHEMA_VERSION,
  TIME_ZONE,
  QUALIFIED_MS,
  MAX_PLAY_MS,
  parseYearParam,
  parsePlayedAt,
  resolvePeriod,
  comparableRange,
  zonedToUtc,
  normalizeName,
  compareTracks,
  compareGroups,
  computeWrapped,
  buildWrappedV3,
};


