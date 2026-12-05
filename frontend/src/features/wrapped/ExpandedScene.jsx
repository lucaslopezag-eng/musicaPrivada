// ExpandedScene.jsx
import React, { useState } from 'react';
import './expansion.css';
import { list, pos, genreLeader, leaderShare, peakMonth } from './expansion.js';

const NF = new Intl.NumberFormat('es-ES');
const fmt = (n) => NF.format(Math.round(+n || 0));
const mins = (ms) => Math.round(pos(ms) / 60000);
const w = (n, one, many) => (Math.round(+n) === 1 ? one : many);
const pl = (n, one, many) => `${fmt(n)} ${w(n, one, many)}`;
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
const PCT = '\u00a0%';
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DAY = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long' });
const WEEKDAY = new Intl.DateTimeFormat('es-ES', { weekday: 'long' });
const TONES = ['ink', 'paper', 'coral', 'lilac', 'blue'];
const JACKETS = [['#d4ff3a', '#241c3d'], ['#c7b6ff', '#1b1436'], ['#ff7a5c', '#2b0e16'], ['#8fa6ff', '#0b1446'], ['#f3efe6', '#3b2c52']];
const SCROLL_KEYS = ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '];
const stop = (e) => e.stopPropagation();
const keepKeys = (e) => SCROLL_KEYS.includes(e.key) && e.stopPropagation();

const periodText = (v) =>
  (v == null ? '' : typeof v === 'object' ? String(v.label ?? v.year ?? v.name ?? '') : String(v)).trim();

function monthName(m) {
  if (m == null || m === '') return '';
  const s = String(m).trim();
  const iso = s.match(/^\d{4}-(\d{1,2})/);
  const k = iso ? +iso[1] : /^\d{1,2}$/.test(s) ? +s : 0;
  return k >= 1 && k <= 12 ? MONTHS[k - 1] : s.toLowerCase();
}

function toDate(v) {
  if (!v) return null;
  const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
  const d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}
const dayText = (v) => {
  const d = toDate(v);
  return d ? DAY.format(d) : '';
};

const realSrc = (s) => typeof s === 'string' && /^(https?:|data:image\/|blob:|\/|\.\.?\/)/i.test(s.trim());
const hash = (s) => Array.from(String(s || '')).reduce((h, c) => (Math.imul(h, 31) + c.codePointAt(0)) >>> 0, 7);
function initials(name) {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean);
  const first = (x) => Array.from(x).find((ch) => /[\p{L}\p{N}]/u.test(ch)) || '';
  return (words.length > 1 ? words.slice(0, 2) : words).map(first).join('').toUpperCase() || '♪';
}

function Art({ src, name, className = '' }) {
  const [broken, setBroken] = useState(false);
  if (realSrc(src) && !broken) {
    return (
      <img className={`wx-art ${className}`} src={src} alt="" loading="lazy" decoding="async"
        draggable="false" onError={() => setBroken(true)} />
    );
  }
  const h = hash(name);
  const [a, b] = JACKETS[h % JACKETS.length];
  return (
    <span className={`wx-art wx-jacket ${className}`} style={{ '--ja': a, '--jb': b, '--jr': `${h % 180}deg` }} aria-hidden="true">
      <span className="wx-ini">{initials(name)}</span>
    </span>
  );
}

function Count({ value, suffix = '' }) {
  const n = Math.round(+value || 0);
  if (n >= 10000) return <span className="wx-count"><span className="wx-static">{fmt(n)}{suffix}</span></span>;
  return (
    <span className="wx-count">
      <span className="wx-tick" aria-hidden="true" data-suffix={suffix} style={{ '--to': n }} />
      <span className="wx-sr">{fmt(n)}{suffix}</span>
    </span>
  );
}

const WAVE = (y) => `M0 ${y}Q25 ${y - 18} 50 ${y}` + [100, 150, 200, 250, 300, 350, 400, 450, 500].map((x) => `T${x} ${y}`).join('');
const Halo = () => (
  <div className="wx-halo" aria-hidden="true">
    <span className="wx-ring" />
    <span className="wx-ring wx-r2" />
    <svg className="wx-wave" viewBox="0 0 400 60" preserveAspectRatio="none">
      <path d={WAVE(28)} />
      <path className="wx-w2" d={WAVE(40)} />
    </svg>
  </div>
);

const Facts = ({ items }) =>
  items.length ? (
    <ul className="wx-facts">
      {items.map(([b, t]) => <li key={`${b}${t}`}><b>{b}</b> {t}</li>)}
    </ul>
  ) : null;

const Fallback = ({ scene, tid }) => (
  <h2 tabIndex={-1} id={tid} className="wx-h"><span className="wx-disp">{scene.title}</span></h2>
);

function CountScene({ scene, p, tid }) {
  const T = p.totals || {};
  const L = p.highlights?.listening || {};
  const per = periodText(p.period);
  const inPer = per ? ` en ${per}` : '';
  let head = '';
  let value = 0;
  let lead = '';
  let foot = '';
  switch (scene.metric) {
    case 'days':
      value = pos(T.activeDays);
      lead = `${w(value, 'día', 'días')} con música${inPer}`;
      if (mins(T.listenedMs) && value) foot = `Una media de ${pl(mins(T.listenedMs) / value, 'minuto', 'minutos')} en cada uno de esos días.`;
      break;
    case 'genres': {
      value = pos(T.distinctGenres);
      lead = `${w(value, 'género distinto', 'géneros distintos')} en tu escucha${inPer}`;
      const g = genreLeader(p);
      if (g?.name) foot = `Al frente de todos: ${g.name}.`;
      break;
    }
    case 'tracks':
      value = pos(T.distinctTracks);
      lead = w(value, 'canción distinta escuchada', 'canciones distintas escuchadas');
      if (pos(T.distinctArtists)) foot = `De ${pl(T.distinctArtists, 'artista', 'artistas distintos')}.`;
      break;
    case 'artists':
      value = pos(T.distinctArtists);
      lead = `${w(value, 'artista', 'artistas distintos')} en tu escucha${inPer}`;
      if (list(p.artists).length >= 5) foot = 'Cinco destacan sobre el resto.';
      break;
    case 'day': {
      const d = L.peakDay || {};
      const dt = toDate(d.date);
      head = dt ? cap(`${WEEKDAY.format(dt)}, ${DAY.format(dt)}`) : String(d.date || '');
      if (mins(d.listenedMs)) {
        value = mins(d.listenedMs);
        lead = `${w(value, 'minuto', 'minutos')} de música en un solo día`;
        if (pos(d.plays)) foot = `${pl(d.plays, 'reproducción', 'reproducciones')} ese día.`;
      } else {
        value = pos(d.plays);
        lead = `${w(value, 'reproducción', 'reproducciones')} en un solo día`;
      }
      break;
    }
    case 'month': {
      const m = peakMonth(p);
      if (!m) return <Fallback scene={scene} tid={tid} />;
      const name = monthName(m.month);
      head = cap(name);
      value = mins(m.listenedMs);
      lead = `${w(value, 'minuto escuchado', 'minutos escuchados')} en ${name}`;
      const share = pos(T.listenedMs) ? Math.round((pos(m.listenedMs) / pos(T.listenedMs)) * 100) : 0;
      if (share >= 1) foot = `El ${share}${PCT} de todo tu tiempo de escucha${inPer}.`;
      break;
    }
    case 'streak': {
      const s = L.streak || {};
      value = pos(s.longest);
      lead = 'días seguidos con música';
      const end = dayText(s.endDay);
      if (end) foot = `La racha terminó el ${end}.`;
      break;
    }
    default:
      return <Fallback scene={scene} tid={tid} />;
  }
  return (
    <>
      <Halo />
      <h2 tabIndex={-1} id={tid} className="wx-h">
        <span className="wx-kick">{scene.title}</span>
        {head && <span className="wx-disp wx-fringe">{head}</span>}
      </h2>
      <p className="wx-metric"><Count value={value} /><span className="wx-lead">{lead}</span></p>
      {foot && <p className="wx-foot">{foot}</p>}
    </>
  );
}

function Share({ scene, p, tid }) {
  const s = leaderShare(p);
  if (!s) return <Fallback scene={scene} tid={tid} />;
  const per = periodText(p.period);
  return (
    <>
      <Halo />
      <h2 tabIndex={-1} id={tid} className="wx-h">
        <span className="wx-kick">{scene.title}</span>
        <span className="wx-disp wx-fringe wx-clamp">{s.genre.name}</span>
      </h2>
      <div className="wx-dial" style={{ '--pct': s.pct }}>
        <span className="wx-ring-p" aria-hidden="true" />
        <Count value={s.pct} suffix={PCT} />
      </div>
      <p className="wx-lead">de todo tu tiempo de escucha{per ? ` en ${per}` : ''}</p>
      <p className="wx-foot">
        {fmt(mins(s.genre.listenedMs))} de {pl(mins(p.totals.listenedMs), 'minuto escuchado', 'minutos escuchados')}.
      </p>
    </>
  );
}

function trackFacts(t) {
  const r = t.receipt || {};
  const month = monthName(r.topMonth);
  const first = dayText(r.firstPlayedAt);
  return [
    pos(t.qualifiedPlays) && [fmt(t.qualifiedPlays), w(t.qualifiedPlays, 'reproducción', 'reproducciones')],
    mins(t.listenedMs) && [fmt(mins(t.listenedMs)), 'min escuchados'],
    pos(r.activeDays) && [fmt(r.activeDays), w(r.activeDays, 'día', 'días distintos')],
    month && ['Sobre todo', `en ${month}`],
    first && ['Primera escucha:', first],
  ].filter(Boolean).slice(0, 4);
}

const CLUSTER = { 3: [[0, 1, 5, 6], 1.5, 1.5], 2: [[3, 4, 8, 9], -1.5, 1.5], 1: [[15, 16, 20, 21], 1.5, -1.5] };

function Podium({ scene, p, tid }) {
  const r = scene.rank || 1;
  const tracks = list(p.tracks);
  const t = tracks[r - 1];
  if (!t) return <Fallback scene={scene} tid={tid} />;
  const [hot, cx, cy] = CLUSTER[r] || CLUSTER[1];
  const pool = [
    ...tracks.filter((x) => x !== t).map((x) => [x.cover, x.title]),
    ...list(p.albums).map((x) => [x.cover, x.name]),
    ...list(p.artists).map((x) => [x.cover, x.name]),
    ...list(p.genres).map((x) => [x.cover, x.name]),
  ].filter((x) => x[1]);
  const cells = Array.from({ length: 25 }, (_, i) =>
    i === 12 ? [t.cover, t.title] : pool.length ? pool[(i * 7 + r * 3) % pool.length] : [null, `${t.title} ${i}`]
  );
  return (
    <>
      <div className="wx-stage" style={{ '--cx': cx, '--cy': cy }} aria-hidden="true">
        <div className="wx-grid">
          {cells.map(([src, name], i) => (
            <div key={i} className={`wx-cell${hot.includes(i) ? ' wx-hot' : ''}${i === 12 ? ' wx-pick' : ''}`}>
              <Art key={`${src}|${name}`} src={src} name={name} />
            </div>
          ))}
        </div>
        <span className="wx-sweep" />
      </div>
      <div className="wx-reveal">
        <h2 tabIndex={-1} id={tid} className="wx-h">
          <span className="wx-kick">{scene.title}</span>
          <span className="wx-disp wx-fringe wx-clamp">{t.title}</span>
        </h2>
        {t.artist && <p className="wx-sub">{t.artist}</p>}
        <Facts items={trackFacts(t)} />
      </div>
    </>
  );
}

const score = (t) => pos(t.listenedMs) || pos(t.qualifiedPlays);
const metric = (t) =>
  pos(t.listenedMs) ? `${fmt(mins(t.listenedMs))} min`
    : pos(t.qualifiedPlays) ? pl(t.qualifiedPlays, 'reproducción', 'reproducciones') : '';

function Rows({ items, bars, className }) {
  const max = Math.max(1, ...items.map(score));
  return (
    <ol className={className} role="list">
      {items.map((t, i) => (
        <li key={t.id ?? i} className="wx-row"
          style={{ '--i': bars ? items.length - 1 - i : Math.min(i, 8), '--w': (score(t) / max).toFixed(3) }}>
          <span className="wx-rk">{i + 1}</span>
          <Art src={t.cover} name={t.title} className="wx-th" />
          <span className="wx-meta">
            <span className="wx-tt">{t.title}</span>
            {t.artist && <span className="wx-ta">{t.artist}</span>}
          </span>
          {metric(t) && <span className="wx-val">{metric(t)}</span>}
          {bars && <span className="wx-bar" aria-hidden="true" />}
        </li>
      ))}
    </ol>
  );
}

function Chart({ scene, p, tid }) {
  const twenty = scene.kind === 'list';
  const items = list(p.tracks).slice(0, twenty ? 20 : 5);
  if (!items.length) return <Fallback scene={scene} tid={tid} />;
  return (
    <>
      <h2 tabIndex={-1} id={tid} className="wx-h wx-left">
        <span className="wx-kick">{twenty ? 'Más allá del podio' : 'Las que más sonaron'}</span>
        <span className="wx-disp wx-fringe">{scene.title}</span>
      </h2>
      {twenty ? (
        <div className="wx-scroll" data-no-nav tabIndex={0} role="region" aria-label={`${scene.title}: lista desplazable`}
          onClick={stop} onKeyDown={keepKeys}>
          <Rows items={items} className="wx-list" />
        </div>
      ) : (
        <Rows items={items} bars className="wx-chart" />
      )}
    </>
  );
}

function Album({ scene, p, tid }) {
  const r = scene.rank || 1;
  const all = list(p.albums);
  const a = all[r - 1];
  if (!a) return <Fallback scene={scene} tid={tid} />;
  const others = all.filter((x) => x !== a);
  const fav = typeof a.topTrack === 'string' ? a.topTrack : a.topTrack?.title;
  const facts = [
    pos(a.distinctTracks) && [fmt(a.distinctTracks), w(a.distinctTracks, 'canción escuchada', 'canciones distintas')],
    mins(a.listenedMs) && [fmt(mins(a.listenedMs)), 'min escuchados'],
    pos(a.qualifiedPlays) && [fmt(a.qualifiedPlays), w(a.qualifiedPlays, 'reproducción', 'reproducciones')],
    fav && ['Favorita:', fav],
  ].filter(Boolean);
  return (
    <>
      <div className="wx-sleeves" aria-hidden="true">
        {[0, 1].map((k) => (
          <div key={k} className={`wx-sleeve wx-back wx-b${k}`} style={{ '--i': k }}>
            <Art src={others[k]?.cover} name={others[k]?.name || `${a.name} ${k + 2}`} />
          </div>
        ))}
        <div className="wx-sleeve wx-front" style={{ '--i': 2 }}>
          <span className="wx-disc" />
          <div className="wx-face"><Art src={a.cover} name={a.name} /></div>
          <span className="wx-flap" />
        </div>
      </div>
      <div className="wx-reveal">
        <h2 tabIndex={-1} id={tid} className="wx-h">
          <span className="wx-kick">{scene.title}</span>
          <span className="wx-disp wx-fringe wx-clamp">{a.name}</span>
        </h2>
        {a.artist && <p className="wx-sub">{a.artist}</p>}
        <Facts items={facts} />
      </div>
    </>
  );
}

function Artist({ scene, p, tid, actions, selection }) {
  const r = scene.rank || 1;
  const a = list(p.artists)[r - 1];
  if (!a) return <Fallback scene={scene} tid={tid} />;
  const back = selection === 'back';
  const flip = (e) => {
    e.stopPropagation();
    const to = back ? 'front' : 'back';
    actions?.select?.(to, to === 'back'
      ? `Reverso de la carta de ${a.name}: sus datos de escucha.`
      : `Anverso de la carta de ${a.name}.`);
  };
  const stats = [
    pos(a.activeDays) && ['Días con su música', fmt(a.activeDays)],
    pos(a.distinctTracks) && ['Canciones distintas', fmt(a.distinctTracks)],
    mins(a.listenedMs) && ['Minutos escuchados', fmt(mins(a.listenedMs))],
    pos(a.qualifiedPlays) && ['Reproducciones', fmt(a.qualifiedPlays)],
  ].filter(Boolean);
  return (
    <>
      <h2 tabIndex={-1} id={tid} className="wx-h">
        <span className="wx-kick">{scene.title}</span>
        <span className="wx-disp wx-fringe wx-clamp">{a.name}</span>
      </h2>
      <ol className="wx-pips" aria-hidden="true">
        {[5, 4, 3, 2, 1].map((n) => (
          <li key={n} className={n === r ? 'wx-pip-on' : n > r ? 'wx-pip-done' : ''}>{n}</li>
        ))}
      </ol>
      <div className="wx-cardwrap">
        <div className={`wx-card${back ? ' wx-flipped' : ''}`}>
          <div className="wx-faceA" aria-hidden="true">
            <Art src={a.cover} name={a.name} className="wx-portrait" />
            <span className="wx-foil" />
            <span className="wx-badge"><small>N.º</small>{r}</span>
            <span className="wx-cname">{a.name}</span>
          </div>
          <div className="wx-faceB" aria-hidden={!back}>
            <p className="wx-btop">N.º {r} · {a.name}</p>
            {stats.length > 0 && (
              <dl className="wx-stats">
                {stats.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
              </dl>
            )}
            {a.topTrack?.title && <p className="wx-fav"><span>La que más le escuchaste</span>{a.topTrack.title}</p>}
          </div>
        </div>
        <button type="button" className="wx-flip" onClick={flip}>
          <span className="wx-hint">{back ? 'Ver anverso' : 'Ver datos'}<span className="wx-sr"> de {a.name}</span></span>
        </button>
      </div>
    </>
  );
}

const VIEWS = { count: CountScene, share: Share, podium: Podium, chart: Chart, list: Chart, album: Album, artist: Artist };

export default function ExpandedScene({ scene, payload, idBase, actions, selection, reduced, isCurrent }) {
  if (!scene) return null;
  const View = VIEWS[scene.kind] || Fallback;
  const tone = TONES.includes(scene.tone) ? scene.tone : 'ink';
  const kind = VIEWS[scene.kind] ? scene.kind : 'none';
  const tid = `${idBase}-title`;
  return (
    <section lang="es" aria-labelledby={tid} data-scene={scene.id}
      className={`wx wx-t-${tone} wx-k-${kind}${isCurrent ? ' wx-on' : ''}${reduced ? ' wx-rm' : ''}`}>
      <div className="wx-bg" aria-hidden="true" />
      <View scene={scene} p={payload || {}} tid={tid} actions={actions} selection={selection} />
    </section>
  );
}

