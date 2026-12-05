import { useEffect, useRef } from 'react';
import { formatInstantDate, formatMinutesShort, formatMonthKey, formatNumber, periodTitle } from './format.js';

// Panel inferior de "recibos". Foco propio; Escape lo cierra antes que la historia.
export default function SceneDetails({ detail, payload, onClose }) {
  const headingRef = useRef(null);
  useEffect(() => { if (headingRef.current) headingRef.current.focus(); }, [detail]);

  let title = '';
  let rows = [];
  let bars = null;
  if (detail.type === 'track') {
    const t = (payload.tracks || []).find(x => x.id === detail.id);
    if (t) {
      const r = t.receipt || {};
      title = t.title;
      rows = [
        ['Artista', t.artist],
        ['Reproducciones', formatNumber(r.qualifiedPlays)],
        ['Tiempo escuchado', formatMinutesShort(r.listenedMs)],
        ['Días con escucha', formatNumber(r.activeDays)],
        r.topMonth && ['Mes más fuerte', formatMonthKey(r.topMonth)],
        r.firstPlayedAt && ['Primera escucha del periodo', formatInstantDate(r.firstPlayedAt)],
        r.firstEverAt && ['Primera escucha registrada (todo tu historial)', formatInstantDate(r.firstEverAt)],
      ].filter(Boolean);
    }
  } else if (detail.type === 'artist') {
    const a = (payload.artists || []).find(x => x.key === detail.key);
    if (a) {
      title = a.name;
      rows = [
        ['Tiempo escuchado', formatMinutesShort(a.listenedMs)],
        ['Reproducciones', formatNumber(a.qualifiedPlays)],
        ['Días con escucha', formatNumber(a.activeDays)],
        ['Canciones distintas', formatNumber(a.distinctTracks)],
        a.topTrack && ['Canción destacada', a.topTrack.title],
      ].filter(Boolean);
    }
  } else if (detail.type === 'months') {
    const months = ((payload.highlights && payload.highlights.months) || []).slice(-24);
    const max = Math.max(1, ...months.map(m => m.listenedMs));
    title = 'Mes a mes';
    bars = (
      <ol className="ws-month-list">
        {months.map(m => (
          <li key={m.month}>
            <span className="ws-month-name">{formatMonthKey(m.month)}</span>
            <span className="ws-month-bar" style={{ '--w': m.listenedMs / max }} aria-hidden="true" />
            <span className="ws-month-val">{formatMinutesShort(m.listenedMs)}</span>
          </li>
        ))}
      </ol>
    );
  }

  return (
    <div className="ws-sheet" role="dialog" aria-modal="true" aria-labelledby="ws-detail-title" data-no-nav>
      <div className="ws-sheet-head">
        <h3 id="ws-detail-title" ref={headingRef} tabIndex={-1}>{title}</h3>
        <button type="button" className="ws-icon-btn" onClick={onClose} aria-label="Cerrar detalle">✕</button>
      </div>
      {rows.length > 0 && (
        <dl className="ws-receipt">
          {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
      )}
      {bars}
      <p className="ws-foot">
        Cuentan las escuchas de más de 10 segundos en {payload.period.type === 'all' ? 'todo tu historial' : periodTitle(payload.period)}, hora de Madrid.
      </p>
    </div>
  );
}

