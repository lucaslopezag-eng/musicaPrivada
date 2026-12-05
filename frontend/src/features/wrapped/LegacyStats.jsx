// Estadísticas complementarias del contrato v2 (acceso preservado tras el rediseño).
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const n = (v) => new Intl.NumberFormat('es-ES').format(Math.round(Number(v) || 0));
const fmtDay = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  return m ? `${Number(m[3])} de ${MONTHS[Number(m[2]) - 1]} de ${m[1]}` : '';
};

// Misma regla que la pantalla de persona del motor anterior.
// eslint-disable-next-line react-refresh/only-export-components -- HMR is disabled (vite.config.js)
export function legacyPersona(d) {
  const skip = d.skipStats || { completed: 0, skipped: 0 };
  const time = d.timeStats || {};
  const discovered = ((d.advanced && d.advanced.discovery) || [])
    .filter(x => x.discovered_via && x.discovered_via !== 'manual').reduce((s, x) => s + (x.count || 0), 0);
  if (skip.skipped > skip.completed * 2) return ['El Saltador Inquieto', 'Siempre buscando la siguiente canción perfecta.'];
  if (time.topTimeOfDay === 'Madrugada') return ['El Búho Nocturno', 'La noche es tu hábitat musical.'];
  if (discovered > 50) return ['El Explorador', 'Tu biblioteca crece con descubrimientos.'];
  if (skip.completed > skip.skipped * 2) return ['El Oyente Dedicado', 'Cuando le das al play, escuchas hasta el final.'];
  return ['El Especialista', 'Un gusto muy particular y fiel.'];
}

function Rows({ rows }) {
  const shown = rows.filter(r => r && r[1] !== undefined && r[1] !== null && r[1] !== '');
  if (!shown.length) return <p>Sin datos suficientes.</p>;
  return <dl>{shown.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}

export default function LegacyStats({ legacy, onRetry }) {
  if (legacy.status === 'idle' || legacy.status === 'loading') return <p className="wss-status" aria-busy="true">Cargando estadísticas…</p>;
  if (legacy.status === 'error') {
    return <p className="wss-status">No se pudieron cargar. <button type="button" className="ws-link" onClick={onRetry}>Reintentar</button></p>;
  }
  const d = legacy.data;
  if (!d || d.isDemo) return <p className="wss-status">Todavía no hay escuchas suficientes para las estadísticas complementarias.</p>;
  const a = d.advanced || {};
  const skip = d.skipStats || { completed: 0, skipped: 0, total: 0 };
  const skipPct = skip.total > 0 ? Math.round((skip.skipped / skip.total) * 100) : null;
  const avgSecs = skip.total > 0 ? Math.round((d.totalMinutesListened * 60) / skip.total) : null;
  const [persona, personaDesc] = legacyPersona(d);
  const weekday = Array.isArray(a.weekday) && a.weekday.length === 7
    ? a.weekday.reduce((best, x, i) => (x.plays > a.weekday[best].plays ? i : best), 0) : null;
  const ai = (a.discovery || []).filter(x => x.discovered_via && x.discovered_via !== 'manual');
  const c = a.counts || {};
  return (
    <div className="ws-legacy">
      <section>
        <h4>Perfil de escucha</h4>
        <p><strong>{persona}</strong></p>
        <p>{personaDesc}</p>
        <Rows rows={[['Equivale a', `${(d.totalMinutesListened / 1440).toFixed(1)} días`]]} />
      </section>
      <section>
        <h4>Repeticiones y maratones</h4>
        <Rows rows={[
          a.loopRecord && ['Récord en bucle', `${a.loopRecord.title} · ${a.loopRecord.consecutive_plays} seguidas`],
          a.marathonDay && ['Día maratón', `${fmtDay(a.marathonDay.day)} · ${n(a.marathonDay.total_minutes)} min`],
          a.streak && a.streak.longest ? ['Racha', `${n(a.streak.longest)} días`] : null,
          weekday !== null && ['Día favorito', DAYS[weekday]],
        ].filter(Boolean)} />
      </section>
      <section>
        <h4>Saltos</h4>
        <Rows rows={[
          skipPct !== null && ['Canciones saltadas', `${skipPct} %`],
          avgSecs !== null && ['Media por reproducción', `${n(avgSecs)} s`],
          a.mostSkipped && ['Más saltada', `${a.mostSkipped.title} (${n(a.mostSkipped.skip_rate)} %)`],
        ].filter(Boolean)} />
      </section>
      <section>
        <h4>Descubrimientos</h4>
        <p>Según la procedencia registrada al añadir cada canción.</p>
        <Rows rows={[
          ...ai.map(x => [`Vía ${x.discovered_via}`, `${n(x.count)} canciones`]),
          d.aiTopSong && ['Más escuchada descubierta', `${d.aiTopSong.title} · ${d.aiTopSong.artist}`],
          ['Artistas nuevos', c.newArtists !== undefined ? n(c.newArtists) : null],
        ].filter(Boolean)} />
      </section>
      <section>
        <h4>Estaciones y meses</h4>
        <Rows rows={[
          ...(a.seasonal || []).map(s => [s.season, s.dominant_genre || '—']),
          ...(a.monthlyVibe || []).map(m => [MONTHS[Number(m.month) - 1], m.dominant_genre || '—']),
        ]} />
      </section>
      <section>
        <h4>Diversidad</h4>
        <Rows rows={[
          ['Canciones distintas', c.songs !== undefined ? n(c.songs) : null],
          ['Artistas distintos', c.artists !== undefined ? n(c.artists) : null],
          ['Géneros', c.genres !== undefined ? n(c.genres) : null],
          ['Días con música', c.activeDays !== undefined ? n(c.activeDays) : null],
        ]} />
      </section>
      <section>
        <h4>Ranking extendido · canciones</h4>
        <p>Ordenado por tiempo escuchado (criterio anterior).</p>
        <ol>{(d.topSongs || []).map(s => <li key={s.id}>{s.title} · {s.artist}</li>)}</ol>
      </section>
      <section>
        <h4>Ranking extendido · artistas</h4>
        <ol>{(d.topArtists || []).map(x => <li key={x.artist}>{x.artist} · {n((x.total_time_ms || 0) / 60000)} min</li>)}</ol>
      </section>
    </div>
  );
}
