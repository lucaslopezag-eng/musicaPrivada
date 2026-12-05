import { useCallback, useEffect, useRef, useState } from 'react';

// Resumen anual (contrato v3) + estadísticas complementarias (v2, bajo demanda).
// · Estados explícitos: idle | loading | ready | error.
// · Cada petición cancela la anterior (AbortController) y solo aplica su
//   respuesta si sigue siendo la última (identificador de solicitud).
// · `canOpen` exige que el payload corresponda a la selección actual.
const INITIAL = { status: 'idle', year: null, data: null, error: null };
const LEGACY_INITIAL = { status: 'idle', year: null, data: null };

export function useWrapped({ apiFetch, token }) {
  const [state, setState] = useState(INITIAL);
  const [legacy, setLegacy] = useState(LEGACY_INITIAL);
  const yearRef = useRef(null);
  const ctrlRef = useRef(null);
  const reqRef = useRef(0);
  const legacyRef = useRef(LEGACY_INITIAL);
  const legacyCtrlRef = useRef(null);
  const legacyReqRef = useRef(0);

  const load = useCallback(async (y) => {
    if (!token) return;
    const target = y === undefined ? yearRef.current : (y === null ? null : String(y));
    if (ctrlRef.current) ctrlRef.current.abort();
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;
    const id = ++reqRef.current;
    yearRef.current = target;
    setState(s => ({ ...s, status: 'loading', year: target, error: null }));
    try {
      const qs = target ? `?year=${encodeURIComponent(target)}` : '';
      const r = await apiFetch(`/stats/wrapped-v3${qs}`, { signal: ctrl.signal });
      const d = await r.json().catch(() => null);
      if (id !== reqRef.current) return;
      if (!r.ok || !d || d.schemaVersion !== 3 || !d.period) {
        setState(s => ({ ...s, status: 'error', error: (d && d.error) || 'No se pudo cargar el resumen' }));
        return;
      }
      if (target && d.period.key !== target) {
        setState(s => ({ ...s, status: 'error', error: 'La respuesta no corresponde al periodo elegido' }));
        return;
      }
      yearRef.current = d.period.key;
      setState({ status: 'ready', year: d.period.key, data: d, error: null });
    } catch (e) {
      if (id !== reqRef.current || (e && e.name === 'AbortError')) return;
      setState(s => ({ ...s, status: 'error', error: 'Sin conexión' }));
    }
  }, [apiFetch, token]);

  const loadLegacy = useCallback(async (y) => {
    if (!token) return null;
    const target = y ? String(y) : 'all';
    const cur = legacyRef.current;
    if (cur.status === 'ready' && cur.year === target) return cur.data;
    if (legacyCtrlRef.current) legacyCtrlRef.current.abort();
    const ctrl = new AbortController();
    legacyCtrlRef.current = ctrl;
    const id = ++legacyReqRef.current;
    const apply = (next) => { legacyRef.current = next; setLegacy(next); };
    apply({ status: 'loading', year: target, data: null });
    try {
      const r = await apiFetch(`/stats/wrapped-v2?year=${encodeURIComponent(target)}`, { signal: ctrl.signal });
      const d = await r.json().catch(() => null);
      if (id !== legacyReqRef.current) return null;
      if (!r.ok || !d) { apply({ status: 'error', year: target, data: null }); return null; }
      apply({ status: 'ready', year: target, data: d });
      return d;
    } catch (e) {
      if (id === legacyReqRef.current && !(e && e.name === 'AbortError')) apply({ status: 'error', year: target, data: null });
      return null;
    }
  }, [apiFetch, token]);

  const reset = useCallback(() => {
    if (ctrlRef.current) ctrlRef.current.abort();
    if (legacyCtrlRef.current) legacyCtrlRef.current.abort();
    reqRef.current += 1;
    legacyReqRef.current += 1;
    yearRef.current = null;
    legacyRef.current = LEGACY_INITIAL;
    setState(INITIAL);
    setLegacy(LEGACY_INITIAL);
  }, []);

  useEffect(() => () => {
    if (ctrlRef.current) ctrlRef.current.abort();
    if (legacyCtrlRef.current) legacyCtrlRef.current.abort();
  }, []);

  const canOpen = state.status === 'ready' && Boolean(state.data) && state.data.period.key === state.year && state.data.status !== 'empty';
  return {
    status: state.status,
    year: state.year,
    data: state.data,
    error: state.error,
    loading: state.status === 'loading',
    canOpen,
    load,
    reset,
    legacy,
    loadLegacy,
  };
}
