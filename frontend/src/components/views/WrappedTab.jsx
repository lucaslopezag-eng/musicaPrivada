import { useEffect, useMemo, useRef, useState } from 'react';
import LegacyStats from '../../features/wrapped/LegacyStats.jsx';
import { Frame } from '../../features/wrapped/scenes.jsx';
import { formatListened, initialsOf, periodRangeLabel, periodTitle, storyTitle } from '../../features/wrapped/format.js';
import '../../features/wrapped/wrapped-story.css';

// Portada de temporada: año, estado, vista previa y una acción principal.
export default function WrappedTab({ wrapped, statsSignal = 0, onOpenStory, onOpenDemo, onOpenClassic }) {
  const { status, year, data, error, canOpen, load, legacy, loadLegacy } = wrapped;
  const [showStats, setShowStats] = useState(false);
  const statsHeadingRef = useRef(null);
  const legacyYear = year || 'all';

  const years = useMemo(() => {
    const list = ((data && data.availableYears) || []).map(String);
    if (year && year !== 'all' && !list.includes(year)) list.unshift(year);
    return [...list, 'all'];
  }, [data, year]);

  useEffect(() => {
    if (statsSignal > 0) {
      setShowStats(true);
      requestAnimationFrame(() => { if (statsHeadingRef.current) statsHeadingRef.current.focus(); });
    }
  }, [statsSignal]);

  useEffect(() => {
    if (showStats && status !== 'loading' && legacy.year !== legacyYear) loadLegacy(legacyYear);
  }, [showStats, status, legacyYear, legacy.year, loadLegacy]);

  const mosaic = useMemo(() => {
    if (!data) return [];
    const seen = new Set();
    return [data.firstTrack, ...(data.tracks || [])].filter(t => t && !seen.has(t.id) && seen.add(t.id)).slice(0, 3);
  }, [data]);

  const busy = status === 'loading';
  const empty = data && data.status === 'empty';
  const L = data ? formatListened(data.totals.listenedMs) : null;
  const top = data && data.tracks && data.tracks[0];

  return (
    <div className="wrapped-season">
      <div className="wss-head">
        <h2>{data ? storyTitle(data.period) : 'Tu año en música'}</h2>
        <p>Un recorrido breve por lo que más sonó, con tus propios datos.</p>
      </div>

      {years.length > 1 && (
        <div className="wss-years" role="group" aria-label="Periodo">
          {years.map(y => (
            <button key={y} type="button" className="wss-year" aria-pressed={year === y} onClick={() => load(y)}>
              {y === 'all' ? 'Histórico' : y}
            </button>
          ))}
        </div>
      )}

      {!data && busy && <p className="wss-status" aria-busy="true">Cargando tu resumen…</p>}
      {status === 'error' && (
        <p className="wss-status" role="alert">
          {error} <button type="button" className="ws-link" onClick={() => load(year)}>Reintentar</button>
        </p>
      )}

      {data && (
        <div className="wss-card" aria-busy={busy}>
          {empty ? (
            <div className="wss-info" style={{ gridColumn: '1 / -1' }}>
              <h3>{periodTitle(data.period)}</h3>
              <p>No hay escuchas registradas en este periodo. {data.availableYears.length ? 'Prueba con otro año de la lista.' : 'Cuando escuches música aparecerá aquí.'}</p>
            </div>
          ) : (
            <>
              <div className="wss-mosaic" aria-hidden="true">
                {mosaic.length ? mosaic.map(t => <Frame key={t.id} src={t.cover} initials={initialsOf(t.title)} />) : <Frame />}
              </div>
              <div className="wss-info">
                <h3>{periodTitle(data.period)}</h3>
                <p className="wss-figure"><strong>{L.value}</strong> {L.unit}</p>
                {top && <p>Más escuchada: {top.title} · {top.artist}</p>}
                <p>{periodRangeLabel(data.period, data.historyStart)}</p>
                {data.status === 'sparse' && <p>Aún hay pocas escuchas: el resumen mostrará solo lo que tenga datos.</p>}
              </div>
            </>
          )}
          <div className="wss-actions">
            {!empty && (
              <button type="button" className="ws-cta" onClick={onOpenStory} disabled={!canOpen}>
                {busy ? 'Actualizando…' : 'Abrir resumen'}
              </button>
            )}
            <button type="button" className="ws-link" onClick={onOpenDemo}>Ver demostración</button>
            {!empty && (
              <button type="button" className="ws-link" aria-expanded={showStats} aria-controls="wss-stats"
                onClick={() => setShowStats(s => !s)}>Más estadísticas</button>
            )}
            <button type="button" className="ws-link" onClick={onOpenClassic}>Versión clásica</button>
          </div>
        </div>
      )}

      {showStats && (
        <section id="wss-stats" className="wss-stats" aria-labelledby="wss-stats-title">
          <h3 id="wss-stats-title" ref={statsHeadingRef} tabIndex={-1}>
            Estadísticas complementarias · {legacyYear === 'all' ? 'Histórico' : legacyYear}
          </h3>
          <LegacyStats legacy={legacy} onRetry={() => loadLegacy(legacyYear)} />
        </section>
      )}
    </div>
  );
}
