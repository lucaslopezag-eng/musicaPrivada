// Demo explícita: datos y nombres ficticios, sin portadas reales ni audio.
const TRACKS = [
  ['Andén de las nueve', 'Las Mareas Quietas', 'Indie pop', 212, 214000],
  ['Cartografía', 'Nube Baja', 'Electrónica', 180, 241000],
  ['Septiembre en el patio', 'Coro de Patio', 'Folk', 151, 198000],
  ['Luz de cocina', 'Las Mareas Quietas', 'Indie pop', 133, 187000],
  ['Respira hondo', 'Ámbar Ruiz', 'Soul', 120, 226000],
];

export function createDemoPayload({ year = 2026 } = {}) {
  const tracks = TRACKS.map(([title, artist, genre, plays, len], i) => ({
    rank: i + 1, id: -(i + 1), title, artist, genre, cover: null, media: null,
    qualifiedPlays: plays, listenedMs: plays * len,
    receipt: {
      qualifiedPlays: plays, listenedMs: plays * len, activeDays: 40 + i * 7,
      topMonth: `${year}-${String(3 + i).padStart(2, '0')}`,
      firstPlayedAt: `${year}-0${1 + i}-1${i}T18:20:00.000Z`, firstEverAt: null,
    },
  }));
  const ref = (t) => ({ id: t.id, title: t.title, artist: t.artist, cover: null, media: null, qualifiedPlays: t.qualifiedPlays, listenedMs: t.listenedMs });
  const artistNames = [['Las Mareas Quietas', [0, 3]], ['Nube Baja', [1]], ['Coro de Patio', [2]], ['Ámbar Ruiz', [4]], ['Faro Norte', [1]]];
  const artists = artistNames.map(([name, idx], i) => ({
    rank: i + 1, key: name.toLowerCase(), name,
    listenedMs: idx.reduce((n, k) => n + tracks[k].listenedMs, 0) - i * 900000,
    qualifiedPlays: idx.reduce((n, k) => n + tracks[k].qualifiedPlays, 0),
    activeDays: 90 - i * 11, distinctTracks: 12 - i * 2, cover: null, topTrack: ref(tracks[idx[0]]),
  }));
  const genres = [['Indie pop', 0], ['Electrónica', 1], ['Folk', 2], ['Soul', 4], ['Jazz', 1]].map(([name, k], i) => ({
    rank: i + 1, key: name.toLowerCase(), name, listenedMs: 90000000 - i * 15000000,
    qualifiedPlays: 400 - i * 60, activeDays: 120 - i * 15, distinctTracks: 30 - i * 4, sample: ref(tracks[k]),
  }));
  const hourly = [1, 0, 0, 0, 0, 0, 1, 3, 4, 5, 6, 6, 7, 5, 5, 6, 8, 9, 11, 13, 15, 12, 7, 3]
    .map((n, hour) => ({ hour, qualifiedPlays: n * 9, listenedMs: n * 9 * 200000 }));
  const listenedMs = 302400000;
  return {
    schemaVersion: 3,
    status: 'ready',
    demo: true,
    generatedAt: `${year}-12-31T12:00:00.000Z`,
    availableYears: [String(year), String(year - 1)],
    historyStart: `${year - 1}-02-03T10:00:00.000Z`,
    period: {
      key: String(year), type: 'year', year, timeZone: 'Europe/Madrid',
      start: `${year - 1}-12-31T23:00:00.000Z`, end: `${year}-12-31T23:00:00.000Z`,
      firstDay: `${year}-01-01`, lastDay: `${year}-12-31`,
    },
    totals: {
      listenedMs, minutes: Math.floor(listenedMs / 60000), validPlays: 1710, qualifiedPlays: 1544, activeDays: 241,
      qualifiedDays: 238, distinctTracks: 412, distinctArtists: 133, distinctGenres: 21,
      aiPlays: 0, unattributedPlays: 0, deletedTrackPlays: 0, excluded: { invalidDate: 0, invalidDuration: 0, outlier: 0 },
    },
    eligible: {
      opening: true, firstTrack: true, minutes: true, genres: true, topTrack: true, trackMoments: true,
      artists: true, listeningMap: true, playlists: true, retrospective: true, final: true,
    },
    firstTrack: { ...ref(tracks[2]), playedAt: `${year}-01-01T10:42:00.000Z`, localDate: `${year}-01-01`, historyBeginsInPeriod: false },
    firstTrackStatus: 'ok',
    tracks, artists, genres,
    highlights: {
      listening: {
        mode: 'hour', hourly,
        dominantHour: { hour: 20, qualifiedPlays: 135, activeDays: 88 },
        dominantBand: { key: 'noche', label: 'Noche', from: 19, to: 24, qualifiedPlays: 450, listenedMs: 90000000 },
        peakDay: { date: `${year}-08-14`, listenedMs: 21600000, plays: 96 },
        streak: { longest: 23, endDay: `${year}-07-30` },
        thresholds: { minPlays: 5, minDays: 3 },
      },
      months: Array.from({ length: 12 }, (_, i) => ({ month: `${year}-${String(i + 1).padStart(2, '0')}`, listenedMs: 18000000 + ((i * 7919) % 11) * 1500000 })),
    },
    playlists: {
      eligible: true, coverageStart: `${year}-03-01T09:00:00.000Z`, partialCoverage: true, recordedPlays: 520,
      items: [['Para cocinar', 214], ['Viajes en tren', 160], ['Concentración', 98]]
        .map(([name, n], i) => ({ id: -(i + 1), name, qualifiedPlays: n, listenedMs: n * 200000, covers: [] })),
    },
    retrospective: {
      mode: 'comparable', eligible: true, minPlays: 10,
      periods: [
        { key: String(year - 1), year: year - 1, lastDay: `${year - 1}-12-31`, listenedMs: 251000000, qualifiedPlays: 1300, partial: false, current: false },
        { key: String(year), year, lastDay: `${year}-12-31`, listenedMs, qualifiedPlays: 1544, partial: false, current: true },
      ],
    },
    methodology: { timeZone: 'Europe/Madrid', qualifiedMs: 10000 },
  };
}
