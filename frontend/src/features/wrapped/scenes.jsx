import { useRef, useState } from 'react';
import {
  formatListened, formatNumber, formatInstantDate, formatDayKey, formatMonthKey, hourLabel,
  periodTitle, periodRangeLabel, storyTitle, initialsOf, formatMinutesShort, plural,
} from './format.js';
import { useCountUp } from './motion.js';

const d = (ms, extra) => ({ '--d': `${ms}ms`, ...extra });

export function Frame({ src, label, shared, className = '', initials = '♪', style }) {
  const [failed, setFailed] = useState(false);
  const show = Boolean(src) && !failed;
  return (
    <div className={`ws-frame ${className}`} data-shared={shared || undefined} style={style}>
      {show ? (
        <img src={src} alt={label || ''} decoding="async" draggable="false" onError={() => setFailed(true)} />
      ) : (
        <span className="ws-frame-fallback" role={label ? 'img' : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : 'true'}>{initials}</span>
      )}
    </div>
  );
}

export function AudioBadge({ status }) {
  if (status === 'loading') return <span className="ws-audio-state">Cargando muestra…</span>;
  if (status === 'blocked') return <span className="ws-audio-state">Sonido bloqueado</span>;
  if (status === 'error') return <span className="ws-audio-state">Muestra no disponible</span>;
  if (status === 'playing') return <span className="ws-eq" aria-hidden="true"><i /><i /><i /></span>;
  return null;
}

function Kicker({ children, delay = 120 }) {
  return <p className="ws-kicker ws-in" style={d(delay)}>{children}</p>;
}

function mosaicItems(payload) {
  const seen = new Set();
  const out = [];
  for (const t of [payload.firstTrack, ...(payload.tracks || [])]) {
    if (!t || seen.has(t.id)) continue;
    seen.add(t.id);
    out.push(t);
    if (out.length === 3) break;
  }
  return out;
}

function CoverScene({ payload, idBase, demo, actions }) {
  const items = mosaicItems(payload);
  return (
    <div className="ws-body ws-cover">
      <p className="ws-cover-year ws-in" style={d(0)} aria-hidden="true">{periodTitle(payload.period)}</p>
      <div className="ws-mosaic" aria-hidden="true">
        {items.length ? items.map((t, i) => (
          <Frame key={t.id} src={t.cover} initials={initialsOf(t.title)}
            shared={i === 0 ? `cover-${t.id}` : undefined}
            className={`ws-in ${i === 0 ? 'is-primary' : `is-secondary is-s${i}`}`} style={d(120 + i * 60)} />
        )) : <Frame className="ws-in is-primary" style={d(120)} />}
      </div>
      <h2 id={`${idBase}-title`} className="ws-title ws-in" tabIndex={-1} style={d(180)}>
        {storyTitle(payload.period)}<span className="ws-sr"> · {periodTitle(payload.period)}</span>
      </h2>
      <p className="ws-meta ws-in" style={d(240)}>{periodRangeLabel(payload.period, payload.historyStart)}</p>
      {demo && <p className="ws-badge">Demostración con datos ficticios · sin sonido</p>}
      {payload.status === 'sparse' && (
        <p className="ws-note">Aún hay pocas escuchas registradas: verás solo las escenas con datos suficientes.</p>
      )}
      <div className="ws-cta-row ws-in" style={d(330)}>
        <button type="button" className="ws-cta" data-autofocus onClick={actions.start}>
          {demo ? 'Ver demostración' : 'Ver mi resumen'}
        </button>
        {!demo && <button type="button" className="ws-link" onClick={actions.startMuted}>Ver sin sonido</button>}
      </div>
    </div>
  );
}

function OpeningScene({ payload, idBase }) {
  const p = payload.period;
  const ref = payload.firstTrack || (payload.tracks || [])[0];
  return (
    <div className="ws-body ws-opening">
      <span className="ws-band ws-band-a" aria-hidden="true" />
      <span className="ws-band ws-band-b" aria-hidden="true" />
      <h2 id={`${idBase}-title`} className="ws-opening-year" tabIndex={-1}>
        <span className="ws-sr">Comienza tu resumen: </span>{periodTitle(p)}
      </h2>
      <p className="ws-opening-line ws-in" style={d(520)}>
        {p.type === 'all' ? 'Todo lo que has registrado, en un recorrido.' : 'Empieza el recorrido.'}
      </p>
      {p.type !== 'year' && <p className="ws-meta ws-in" style={d(620)}>{periodRangeLabel(p, payload.historyStart)}</p>}
      {ref && <Frame className="ws-opening-frame" src={ref.cover} shared={`cover-${ref.id}`} initials={initialsOf(ref.title)} />}
    </div>
  );
}

function FirstTrackScene({ payload, idBase, audioStatus }) {
  const t = payload.firstTrack;
  const p = payload.period;
  const lifetime = p.type === 'all' || t.historyBeginsInPeriod;
  return (
    <div className="ws-body ws-first">
      <Kicker>{lifetime ? 'La primera canción de tu historial registrado' : `Tu primera canción de ${p.year}`}</Kicker>
      <Frame className="ws-first-frame ws-in-frame" src={t.cover} shared={`cover-${t.id}`} initials={initialsOf(t.title)} label={`Portada de ${t.title}`} />
      <p className="ws-date ws-in" style={d(420)}><time dateTime={t.playedAt}>{formatInstantDate(t.playedAt)}</time></p>
      <h2 id={`${idBase}-title`} className="ws-title ws-title-2l ws-mask" style={d(320)} tabIndex={-1}>{t.title}</h2>
      <p className="ws-sub ws-in" style={d(380)}>{t.artist}</p>
      <div className="ws-strip" style={d(600)} aria-hidden="true"><span>{t.title}</span></div>
      <div className="ws-row-end"><AudioBadge status={audioStatus} /></div>
      <p className="ws-foot ws-in" style={d(700)}>
        Primera escucha de más de 10 segundos {lifetime ? 'en tu historial registrado' : 'registrada en este periodo'}.
      </p>
    </div>
  );
}

function CountUp({ value, enabled }) {
  const v = useCountUp(value, { delay: 300, duration: 550, enabled });
  return <span aria-hidden="true">{formatNumber(v)}</span>;
}

function MinutesScene({ payload, idBase, isCurrent, reduced, actions }) {
  const L = formatListened(payload.totals.listenedMs);
  const months = (payload.highlights && payload.highlights.months) || [];
  return (
    <div className="ws-body ws-minutes">
      <Kicker>Tiempo escuchado</Kicker>
      <span className="ws-sweep" aria-hidden="true" />
      <h2 id={`${idBase}-title`} className="ws-figure-block" tabIndex={-1} aria-label={`${L.value} ${L.unit}`}>
        <span className="ws-figure"><CountUp value={L.raw} enabled={isCurrent && !reduced} /></span>
        <span className="ws-unit">{L.unit}</span>
      </h2>
      <p className="ws-foot ws-in" style={d(180)}>{plural(payload.totals.activeDays, 'día', 'días')} con música</p>
      {months.length > 1 && (
        <button type="button" className="ws-chip ws-in" style={d(900)} onClick={() => actions.openDetail({ type: 'months' })}>Ver mes a mes</button>
      )}
    </div>
  );
}

function GenresScene({ payload, idBase, selection, actions, audioStatus }) {
  const genres = payload.genres.slice(0, 5);
  const max = genres[0].listenedMs || 1;
  const compact = genres.length === 1;
  return (
    <div className="ws-body ws-genres">
      <Kicker>Géneros</Kicker>
      <h2 id={`${idBase}-title`} className="ws-title ws-in" style={d(180)} tabIndex={-1}>
        {compact ? 'Un género marcó tu escucha' : 'Lo que más sonó'}
      </h2>
      <ol className={`ws-ladder${selection ? ' has-selection' : ''}${compact ? ' is-compact' : ''}`}>
        {genres.map((g, i) => {
          const isSel = selection === g.key;
          const body = (
            <>
              <span className="ws-rank">{i + 1}</span>
              <span className="ws-ladder-name">{g.name}</span>
              <span className="ws-ladder-val">{formatMinutesShort(g.listenedMs)}</span>
              <span className="ws-ladder-bar" style={{ '--w': g.listenedMs / max }} aria-hidden="true" />
            </>
          );
          return (
            <li key={g.key} className={`ws-ladder-row ws-in${isSel ? ' is-selected' : ''}`} style={d(260 + i * 70)}>
              {g.sample ? (
                <button type="button" className="ws-ladder-btn" aria-pressed={isSel}
                  onClick={() => actions.select(g.key, `Muestra de ${g.name}: ${g.sample.title}`)}>
                  {body}<span className="ws-sr">{isSel ? ' (sonando)' : ' · escuchar una muestra'}</span>
                </button>
              ) : <div className="ws-ladder-btn is-static">{body}</div>}
              {isSel && g.sample && (
                <span className="ws-ladder-status"><AudioBadge status={audioStatus} /><span>{g.sample.title}</span></span>
              )}
            </li>
          );
        })}
      </ol>
      <p className="ws-foot ws-in" style={d(750)}>
        {plural(payload.totals.distinctGenres, 'género distinto', 'géneros distintos')} con etiqueta en tu biblioteca
      </p>
    </div>
  );
}

function TopTrackScene({ payload, idBase, audioStatus, actions }) {
  const t = payload.tracks[0];
  return (
    <div className="ws-body ws-lead">
      <Kicker>Tu canción más escuchada</Kicker>
      <Frame className="ws-lead-frame ws-frame-double ws-in-frame" src={t.cover} shared={`cover-${t.id}`} initials={initialsOf(t.title)} label={`Portada de ${t.title}`} />
      <h2 id={`${idBase}-title`} className="ws-title ws-title-2l ws-mask" style={d(420)} tabIndex={-1}>{t.title}</h2>
      <p className="ws-sub ws-in" style={d(480)}>{t.artist}</p>
      <p className="ws-stat ws-in" style={d(760)}>
        <strong>{formatNumber(t.qualifiedPlays)}</strong> {t.qualifiedPlays === 1 ? 'reproducción' : 'reproducciones'} · {formatMinutesShort(t.listenedMs)}
      </p>
      <div className="ws-row-end ws-in" style={d(820)}>
        <AudioBadge status={audioStatus} />
        <button type="button" className="ws-chip" onClick={() => actions.openDetail({ type: 'track', id: t.id })}>Ver recibo</button>
      </div>
    </div>
  );
}

function TrackMomentsScene({ payload, idBase, selection, actions, audioStatus }) {
  const tracks = payload.tracks.slice(0, 3);
  const found = tracks.findIndex(t => String(t.id) === String(selection));
  const idx = found >= 0 ? found : 0;
  const t = tracks[idx];
  const tabRefs = useRef([]);
  const multi = tracks.length > 1;
  const onTabsKeyDown = (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    let next = null;
    if (step) next = (idx + step + tracks.length) % tracks.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tracks.length - 1;
    if (next === null) return;
    e.preventDefault();
    actions.select(tracks[next].id, `${tracks[next].title}, número ${next + 1}`);
    requestAnimationFrame(() => tabRefs.current[next] && tabRefs.current[next].focus());
  };
  const r = t.receipt || {};
  return (
    <div className="ws-body ws-moments">
      <Kicker>Momentos de tus canciones</Kicker>
      <h2 id={`${idBase}-title`} className="ws-title ws-in" style={d(180)} tabIndex={-1}>
        {multi ? `Tus ${tracks.length === 2 ? 'dos' : 'tres'} más escuchadas` : 'Tu canción, de cerca'}
      </h2>
      {multi && (
        <div role="tablist" aria-label="Canciones" className="ws-tabs" onKeyDown={onTabsKeyDown}>
          {tracks.map((tr, i) => (
            <button key={tr.id} type="button" role="tab" ref={(el) => { tabRefs.current[i] = el; }}
              id={`${idBase}-tab-${i}`} aria-selected={i === idx} aria-controls={`${idBase}-panel`} tabIndex={i === idx ? 0 : -1}
              className="ws-tab ws-in" style={d(360 + i * 70)}
              onClick={() => actions.select(tr.id, `${tr.title}, número ${i + 1}`)}>
              <span className="ws-tab-num">{i + 1}</span><span className="ws-tab-name">{tr.title}</span>
            </button>
          ))}
        </div>
      )}
      <div key={t.id} id={`${idBase}-panel`} className="ws-card" role={multi ? 'tabpanel' : undefined}
        aria-labelledby={multi ? `${idBase}-tab-${idx}` : undefined}>
        <Frame className="ws-card-frame" src={t.cover} shared={`cover-${t.id}`} initials={initialsOf(t.title)} />
        <div className="ws-card-body">
          <p className="ws-card-title">{t.title}</p>
          <p className="ws-sub">{t.artist}</p>
          <dl className="ws-facts">
            {r.topMonth && <div><dt>Mes más fuerte</dt><dd>{formatMonthKey(r.topMonth)}</dd></div>}
            {r.firstPlayedAt && <div><dt>Primera escucha del periodo</dt><dd>{formatInstantDate(r.firstPlayedAt)}</dd></div>}
            <div><dt>Días con escucha</dt><dd>{formatNumber(r.activeDays)}</dd></div>
          </dl>
          <div className="ws-row-end">
            <AudioBadge status={audioStatus} />
            <button type="button" className="ws-chip" onClick={() => actions.openDetail({ type: 'track', id: t.id })}>Ver recibo</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ArtistDetail({ artist, actions, idBase }) {
  return (
    <div className="ws-reveal">
      <dl className="ws-facts">
        <div><dt>Tiempo</dt><dd>{formatMinutesShort(artist.listenedMs)}</dd></div>
        <div><dt>Días con escucha</dt><dd>{formatNumber(artist.activeDays)}</dd></div>
        <div><dt>Canciones distintas</dt><dd>{formatNumber(artist.distinctTracks)}</dd></div>
        {artist.topTrack && <div><dt>Canción destacada</dt><dd>{artist.topTrack.title}</dd></div>}
      </dl>
      <button type="button" className="ws-chip" id={`${idBase}-receipt`} onClick={() => actions.openDetail({ type: 'artist', key: artist.key })}>Ver recibo</button>
    </div>
  );
}

function ArtistsScene({ payload, idBase, selection, actions, audioStatus }) {
  const artists = payload.artists.slice(0, 5);
  const lead = artists[0];
  const sel = artists.find(a => a.key === selection) || null;
  const pick = (a) => actions.select(a.key, `${a.name}: ${formatMinutesShort(a.listenedMs)}`);
  return (
    <div className="ws-body ws-artists">
      <Kicker>Artistas</Kicker>
      <div className={`ws-dossier ws-in${sel && sel.key === lead.key ? ' is-selected' : ''}`} style={d(180)}>
        <Frame className="ws-dossier-frame" src={lead.cover} initials={initialsOf(lead.name)}
          label={lead.cover ? `Portada de ${lead.topTrack ? lead.topTrack.title : lead.name}` : undefined} />
        <div className="ws-dossier-text">
          <p className="ws-label">Tu artista principal</p>
          <h2 id={`${idBase}-title`} className="ws-title" tabIndex={-1}>{lead.name}</h2>
          <p className="ws-stat">{formatMinutesShort(lead.listenedMs)}</p>
          <button type="button" className="ws-chip" aria-pressed={Boolean(sel && sel.key === lead.key)}
            aria-controls={`${idBase}-detail`} onClick={() => pick(lead)}>Ver ficha</button>
        </div>
      </div>
      {artists.length > 1 && (
        <ol className={`ws-roster${sel ? ' has-selection' : ''}`} start={2}>
          {artists.slice(1).map((a, i) => (
            <li key={a.key} className={`ws-roster-row ws-in${sel && sel.key === a.key ? ' is-selected' : ''}`} style={d(440 + i * 60)}>
              <button type="button" aria-pressed={Boolean(sel && sel.key === a.key)} aria-controls={`${idBase}-detail`} onClick={() => pick(a)}>
                <span className="ws-rank">{i + 2}</span><span className="ws-roster-name">{a.name}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
      <div id={`${idBase}-detail`} className="ws-artist-detail">
        {sel && (
          <>
            <p className="ws-card-title">{sel.name} <AudioBadge status={audioStatus} /></p>
            <ArtistDetail key={sel.key} artist={sel} actions={actions} idBase={idBase} />
          </>
        )}
      </div>
    </div>
  );
}

function ListeningMapScene({ payload, idBase }) {
  const L = payload.highlights.listening;
  const streak = L.streak && L.streak.longest >= 2 ? (
    <p className="ws-foot ws-in" style={d(760)}>
      Racha más larga: {plural(L.streak.longest, 'día seguido', 'días seguidos')}{L.streak.endDay ? `, hasta el ${formatDayKey(L.streak.endDay)}` : ''}.
    </p>
  ) : null;
  if (L.mode === 'hour') {
    const peak = L.dominantHour.hour;
    const max = Math.max(1, ...L.hourly.map(h => h.qualifiedPlays));
    const band = L.dominantBand;
    return (
      <div className="ws-body ws-map">
        <Kicker delay={0}>Mapa de escucha</Kicker>
        <h2 id={`${idBase}-title`} className="ws-title" tabIndex={-1}>{band ? band.label : hourLabel(peak)}</h2>
        <p className="ws-sub">
          A las {hourLabel(peak)} sumaste más escuchas que a cualquier otra hora: {plural(L.dominantHour.qualifiedPlays, 'escucha', 'escuchas')} en {plural(L.dominantHour.activeDays, 'día', 'días')}.
        </p>
        <div className="ws-hours" aria-hidden="true">
          {L.hourly.map(h => (
            <span key={h.hour} className={`ws-hour${h.hour === peak ? ' is-peak' : ''}`}
              style={{ '--h': h.qualifiedPlays / max, '--d': h.hour === peak ? '250ms' : `${400 + Math.abs(h.hour - peak) * 12}ms` }} />
          ))}
        </div>
        <div className="ws-hours-axis" aria-hidden="true"><span>00</span><span>06</span><span>12</span><span>18</span><span>23</span></div>
        <table className="ws-sr">
          <caption>Escuchas por hora del día</caption>
          <tbody>
            {L.hourly.filter(h => h.qualifiedPlays > 0).map(h => (
              <tr key={h.hour}><th scope="row">{hourLabel(h.hour)}</th><td>{h.qualifiedPlays}</td></tr>
            ))}
          </tbody>
        </table>
        {streak}
      </div>
    );
  }
  const pd = L.peakDay;
  return (
    <div className="ws-body ws-map">
      <Kicker delay={0}>Tu día con más música</Kicker>
      <h2 id={`${idBase}-title`} className="ws-title" tabIndex={-1}>{formatDayKey(pd.date)}</h2>
      <p className="ws-sub">{formatMinutesShort(pd.listenedMs)} en {plural(pd.plays, 'escucha', 'escuchas')}.</p>
      <p className="ws-foot">Aún no hay escuchas suficientes para destacar una hora del día.</p>
      {streak}
    </div>
  );
}

function PlaylistsScene({ payload, idBase }) {
  const P = payload.playlists;
  return (
    <div className="ws-body ws-lists">
      <Kicker>Listas</Kicker>
      <h2 id={`${idBase}-title`} className="ws-title ws-in" style={d(180)} tabIndex={-1}>Desde dónde sonó</h2>
      <ol className="ws-spines">
        {P.items.map((it, i) => (
          <li key={it.id} className="ws-spine ws-in" style={d(260 + i * 90)}>
            <div className="ws-spine-stack" aria-hidden="true">
              {it.covers.length
                ? it.covers.slice(0, 3).map((c, j) => <Frame key={c} src={c} initials="" className="ws-spine-cover" style={{ '--j': j }} />)
                : <Frame initials={initialsOf(it.name)} className="ws-spine-cover" />}
            </div>
            <p className="ws-spine-name">{it.name}</p>
            <p className="ws-spine-val">{plural(it.qualifiedPlays, 'escucha', 'escuchas')}</p>
          </li>
        ))}
      </ol>
      <p className="ws-foot ws-in" style={d(600)}>
        {P.partialCoverage
          ? `Registrado desde el ${formatInstantDate(P.coverageStart)}. Antes no se guardaba desde qué lista empezaba cada reproducción.`
          : 'Cuenta las reproducciones que empezaste desde cada lista.'}
      </p>
    </div>
  );
}

function RetrospectiveScene({ payload, idBase, selection, actions }) {
  const R = payload.retrospective;
  if (R.mode === 'years') {
    const periods = R.periods.slice(-6);
    const max = Math.max(1, ...periods.map(p => p.listenedMs));
    return (
      <div className="ws-body ws-retro">
        <Kicker>Años anteriores</Kicker>
        <h2 id={`${idBase}-title`} className="ws-title ws-in" style={d(180)} tabIndex={-1}>Año a año</h2>
        <div className="ws-columns is-many">
          {periods.map((p, i) => (
            <div className="ws-col" key={p.key}>
              <span className="ws-col-val">{formatMinutesShort(p.listenedMs)}</span>
              <span className="ws-col-bar" style={{ '--h': p.listenedMs / max, '--d': `${300 + i * 90}ms` }} aria-hidden="true" />
              <span className="ws-col-year">{p.key}{p.partial ? '*' : ''}</span>
            </div>
          ))}
        </div>
        {periods.some(p => p.partial) && <p className="ws-foot">* Año en curso, todavía incompleto: no se compara con los demás.</p>}
      </div>
    );
  }
  const current = R.periods.find(p => p.current);
  const previous = R.periods.filter(p => !p.current);
  const compare = previous.find(p => p.key === selection) || previous[previous.length - 1];
  const max = Math.max(1, ...R.periods.map(p => p.listenedMs)); // eje fijo entre años
  const diff = current.listenedMs - compare.listenedMs;
  const pct = compare.listenedMs > 0 ? Math.round(Math.abs(diff) / compare.listenedMs * 100) : null;
  const title = diff > 0 ? `Más música que en ${compare.key}` : diff < 0 ? `Menos música que en ${compare.key}` : `Lo mismo que en ${compare.key}`;
  return (
    <div className="ws-body ws-retro">
      <Kicker>Años anteriores</Kicker>
      <h2 id={`${idBase}-title`} className="ws-title ws-in" style={d(180)} tabIndex={-1}>{title}</h2>
      <p className="ws-sub ws-in" style={d(260)}>
        {pct !== null && diff !== 0 ? `${diff > 0 ? '+' : '−'}${pct} % ` : ''}
        {current.partial ? `del 1 de enero al ${formatDayKey(current.lastDay, { year: false })} de cada año` : 'en el año completo'}
      </p>
      <div className="ws-columns">
        {[compare, current].map((p, i) => (
          <div className={`ws-col${p.current ? ' is-current-period' : ' ws-fade'}`} key={p.key}>
            <span className="ws-col-val">{formatMinutesShort(p.listenedMs)}</span>
            <span className="ws-col-bar" style={{ '--h': p.listenedMs / max, '--d': `${300 + i * 160}ms` }} aria-hidden="true" />
            <span className="ws-col-year">{p.key}</span>
          </div>
        ))}
      </div>
      {previous.length > 1 && (
        <div className="ws-segmented" role="group" aria-label="Comparar con">
          {previous.map(p => (
            <button key={p.key} type="button" aria-pressed={p.key === compare.key}
              onClick={() => actions.select(p.key, `Comparando con ${p.key}`)}>{p.key}</button>
          ))}
        </div>
      )}
    </div>
  );
}

function FinalScene({ payload, idBase, actions }) {
  const top = (payload.tracks || [])[0];
  const artist = (payload.artists || [])[0];
  const genre = (payload.genres || [])[0];
  const L = formatListened(payload.totals.listenedMs);
  return (
    <div className="ws-body ws-final">
      <article className="ws-card-final" aria-labelledby={`${idBase}-title`}>
        <p className="ws-final-year">{periodTitle(payload.period)}</p>
        <h2 id={`${idBase}-title`} className="ws-final-title" tabIndex={-1}>{storyTitle(payload.period)}</h2>
        <p className="ws-final-figure"><span>{L.value}</span> {L.unit}</p>
        {top && (
          <div className="ws-final-track">
            <Frame src={top.cover} shared={`cover-${top.id}`} initials={initialsOf(top.title)} className="ws-final-frame" />
            <div>
              <p className="ws-label">Canción más escuchada</p>
              <p className="ws-final-name">{top.title}</p>
              <p className="ws-sub">{top.artist}</p>
            </div>
          </div>
        )}
        <dl className="ws-final-row">
          {artist && <div><dt>Artista principal</dt><dd>{artist.name}</dd></div>}
          {genre && <div><dt>Género</dt><dd>{genre.name}</dd></div>}
        </dl>
      </article>
      <div className="ws-final-actions">
        <button type="button" className="ws-cta" onClick={actions.openExport}>Guardar tarjeta</button>
        {actions.showStats && <button type="button" className="ws-link" onClick={actions.showStats}>Ver estadísticas</button>}
        <button type="button" className="ws-link" onClick={actions.restart}>Volver a empezar</button>
      </div>
    </div>
  );
}

// eslint-disable-next-line react-refresh/only-export-components -- HMR is disabled (vite.config.js)
export const SCENE_COMPONENTS = {
  cover: CoverScene,
  opening: OpeningScene,
  'first-track': FirstTrackScene,
  minutes: MinutesScene,
  genres: GenresScene,
  'top-track': TopTrackScene,
  'track-moments': TrackMomentsScene,
  artists: ArtistsScene,
  'listening-map': ListeningMapScene,
  playlists: PlaylistsScene,
  retrospective: RetrospectiveScene,
  final: FinalScene,
};
