// WrappedTab.jsx
import { useId } from 'react';
import {
  formatListened,
  periodTitle,
  periodRangeLabel,
  storyTitle,
  initialsOf,
} from '../../features/wrapped/format.js';
import { Frame } from '../../features/wrapped/scenes.jsx';

const ALL_KEY = 'all';
const MOSAIC_SIZE = 3;

function buildYearChips(data) {
  const currentYear = new Date().getFullYear();
  const years = new Set();
  const add = (value) => {
    const year = String(value ?? '').trim();
    // Only real, non-future years: never offer a selector for a year without data.
    if (/^\d{4}$/.test(year) && Number(year) <= currentYear) years.add(year);
  };

  if (Array.isArray(data?.availableYears)) data.availableYears.forEach(add);
  if (data?.period?.type === 'year' && data.status !== 'empty') add(data.period.year);

  const sorted = [...years].sort((a, b) => Number(b) - Number(a));
  return [
    { key: ALL_KEY, label: 'Todo' },
    ...sorted.map((year) => ({ key: year, label: year })),
  ];
}

function selectedKey(year, period) {
  if (year !== null && year !== undefined && String(year).trim()) return String(year);
  if (period?.type === 'year' && period.year != null) return String(period.year);
  return ALL_KEY;
}

function errorText(error) {
  if (!error) return '';
  if (typeof error === 'string') return error;
  return typeof error.message === 'string' ? error.message : '';
}

export function WrappedTab({ wrapped, onOpenStory }) {
  const uid = useId();
  const titleId = `${uid}-title`;
  const cardTitleId = `${uid}-card-title`;

  const { year = null, data = null, load, status, error, canOpen } = wrapped || {};
  const period = data?.period || null;
  const tracks = Array.isArray(data?.tracks) ? data.tracks : [];

  const isLoading = status === 'loading' || (!data && status !== 'error');
  const isError = !isLoading && status === 'error';
  const isEmpty =
    !isLoading && !isError && (!data || data.status === 'empty');
  const isReady = !isLoading && !isError && !isEmpty;

  const chips = buildYearChips(data);
  const active = selectedKey(year, period);
  const requestLoad = (key) => {
    if (typeof load === 'function') load(key);
  };
  const retry = () => requestLoad(year ?? null);

  const heading = period ? periodTitle(period) : 'Tu resumen musical';
  const range = period ? periodRangeLabel(period, data?.historyStart) : '';
  const listened = formatListened(data?.totals?.listenedMs ?? 0);
  const mosaic = tracks.slice(0, MOSAIC_SIZE);
  const message = errorText(error);

  return (
    <section className="wrapped-season" aria-labelledby={titleId} aria-busy={isLoading}>
      <header className="wss-head">
        <p>Tu historia en música</p>
        <h2 id={titleId}>{heading}</h2>
        {range ? <p>{range}</p> : null}
      </header>

      <nav className="wss-years" aria-label="Elegir periodo">
        {chips.map((chip) => {
          const pressed = chip.key === active;
          return (
            <button
              key={chip.key}
              type="button"
              className="wss-year"
              aria-pressed={pressed}
              disabled={isLoading}
              onClick={() => {
                if (!pressed) requestLoad(chip.key);
              }}
            >
              {chip.label}
            </button>
          );
        })}
      </nav>

      {isLoading ? (
        <p className="wss-status" role="status" aria-live="polite">
          Preparando tu resumen…
        </p>
      ) : null}

      {isError ? (
        <div className="wss-status" role="alert">
          <p>No pudimos cargar tu resumen.</p>
          {message ? <p>{message}</p> : null}
          <button type="button" onClick={retry}>
            Reintentar
          </button>
        </div>
      ) : null}

      {isEmpty ? (
        <p className="wss-status" role="status" aria-live="polite">
          Todavía no hay escuchas suficientes en este periodo. Sigue escuchando y vuelve pronto.
        </p>
      ) : null}

      {isReady ? (
        <article className="wss-card" aria-labelledby={cardTitleId}>
          <div className="wss-mosaic" aria-hidden="true">
                {mosaic.length ? mosaic.map(t => <Frame key={t.id} src={t.cover} initials={initialsOf(t.title)} />) : <Frame />}
              </div>
          <div className="wss-info">
            <h3 id={cardTitleId}>{storyTitle(period)}</h3>
            <p>
              <strong>{listened.value}</strong> {listened.unit} de música escuchada
            </p>
            <button
              type="button"
              className="ws-cta"
              disabled={canOpen === false}
              onClick={() => {
                if (typeof onOpenStory === 'function') onOpenStory();
              }}
            >
              Comenzar mi resumen
            </button>
          </div>
        </article>
      ) : null}
    </section>
  );
}

export default WrappedTab;

