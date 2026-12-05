import ExpandedScene from './ExpandedScene.jsx';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, Volume2, VolumeX, X } from 'lucide-react';
import { buildScenes, storyPosition } from './buildScenes.js';
import { createStoryClock, runState } from './storyClock.js';
import { baseCues, selectionCue, prefetchUrls } from './audioCues.js';
import { previewUrlFor } from './previewUrl.js';
import { usePreviewAudio } from './usePreviewAudio.js';
import { useReducedMotion } from './motion.js';
import { storyTitle } from './format.js';
import { SCENE_COMPONENTS } from './scenes.jsx';
import SceneDetails from './SceneDetails.jsx';
import ExportPreview from './ExportPreview.jsx';
import './wrapped-story.css';
import './chapter-light.css';

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const INTERACTIVE = 'button, a, input, select, textarea, label, [role="tab"], [data-no-nav]';
const HOLD_MS = 250;
const EXIT_MS = 170;
const FLIP_MS = 360;
const noUrl = () => null;

function SceneView({ scene, state, dir, ...props }) {
  const Comp = scene.expanded ? ExpandedScene : SCENE_COMPONENTS[scene.id];
  const markInert = useCallback((el) => { if (el && state === 'leaving') el.setAttribute('inert', ''); }, [state]);
  const idBase = state === 'current' ? `ws-${scene.id}` : `wsx-${scene.id}`;
  return (
    <section ref={markInert} className={`ws-scene is-${state} ws-scene-${scene.id}`} data-dir={dir} style={{ '--dir': dir }}
      aria-hidden={state === 'leaving' ? 'true' : undefined}
      aria-labelledby={state === 'current' ? `${idBase}-title` : undefined}>
      <Comp scene={scene} idBase={idBase} isCurrent={state === 'current'} {...props} />
    </section>
  );
}

export default function StoryOverlay({ payload, demo = false, onClose, onShowStats }) {
  const [snapshot] = useState(payload); // instantánea: una actualización llega al siguiente recorrido
  const scenes = useMemo(() => buildScenes(snapshot), [snapshot]);
  const urlFor = demo ? noUrl : previewUrlFor;
  const cues = useMemo(() => baseCues(scenes, snapshot, urlFor), [scenes, snapshot, urlFor]);
  const reduced = useReducedMotion();
  const { status: audioStatus, muted, request, setPaused: setAudioPaused, setMuted, retry, prefetch, release } = usePreviewAudio({ disabled: demo });
  const [clock] = useState(() => createStoryClock());

  const [view, setView] = useState({ index: 0, dir: 1 });
  const [started, setStarted] = useState(false);
  const [pausedUi, setPausedUi] = useState(false);
  const [selections, setSelections] = useState({});
  const [detail, setDetail] = useState(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [leaving, setLeaving] = useState(null);

  const rootRef = useRef(null);
  const fillRef = useRef(null);
  const indexRef = useRef(0);
  const startedRef = useRef(false);
  const reducedRef = useRef(reduced);
  const reasonsRef = useRef(new Set());
  const selectionsRef = useRef({});
  const sharedRectsRef = useRef(new Map());
  const leaveTimerRef = useRef(0);
  const openerRef = useRef(null);
  const holdRef = useRef({ down: false, active: false, timer: 0, x: 0, y: 0, id: null });

  const applyRunState = useCallback(() => {
    const scene = scenes[indexRef.current];
    const st = runState(reasonsRef.current, { started: startedRef.current, reduced: reducedRef.current, manual: !scene || scene.manual });
    if (st.clockRunning) clock.resume(); else clock.pause();
    setAudioPaused(st.audioPaused);
    setPausedUi(st.showPaused);
  }, [scenes, clock, setAudioPaused]);

  const addReason = useCallback((r) => { reasonsRef.current.add(r); applyRunState(); }, [applyRunState]);
  const removeReason = useCallback((r) => { reasonsRef.current.delete(r); applyRunState(); }, [applyRunState]);

  useEffect(() => { reducedRef.current = reduced; applyRunState(); }, [reduced, applyRunState]);

  const cueAt = useCallback((i) => {
    const s = scenes[i];
    const sel = s ? selectionsRef.current[s.id] : undefined;
    return (sel !== undefined && selectionCue(s.id, snapshot, sel, urlFor)) || cues[i] || null;
  }, [scenes, snapshot, urlFor, cues]);

  const captureShared = useCallback(() => {
    const m = new Map();
    const root = rootRef.current;
    if (root) root.querySelectorAll('.ws-scene.is-current [data-shared]').forEach(el => m.set(el.dataset.shared, el.getBoundingClientRect()));
    sharedRectsRef.current = m;
  }, []);

  const goTo = useCallback((target) => {
    const from = indexRef.current;
    if (!startedRef.current || target === from || target < 1 || target >= scenes.length) return;
    captureShared();
    clearTimeout(leaveTimerRef.current);
    const dir = target > from ? 1 : -1;
    if (reducedRef.current) setLeaving(null);
    else {
      setLeaving({ index: from, dir, key: `${from}-${target}-${Date.now()}` });
      leaveTimerRef.current = setTimeout(() => setLeaving(null), EXIT_MS + 20);
    }
    reasonsRef.current.delete('explore');
    reasonsRef.current.delete('detail');
    setDetail(null);
    setExportOpen(false);
    indexRef.current = target;
    setView({ index: target, dir });
    clock.reset(scenes[target].durationMs || 0, false);
    applyRunState();
    request(cueAt(target));
    prefetch(prefetchUrls(cues, target, 2));
    const pos = storyPosition(scenes, target);
    setAnnouncement(`Historia ${pos.position} de ${pos.total}: ${scenes[target].title}`);
  }, [scenes, captureShared, clock, applyRunState, request, cueAt, prefetch, cues]);

  const start = useCallback((withSound) => {
    if (startedRef.current) return;
    startedRef.current = true;
    setStarted(true);
    if (!withSound) setMuted(true);
    goTo(1); // síncrono dentro del gesto: desbloquea el audio
  }, [goTo, setMuted]);

  const restart = useCallback(() => {
    selectionsRef.current = {};
    setSelections({});
    goTo(1);
  }, [goTo]);

  const select = useCallback((sceneId, value, text) => {
    selectionsRef.current = { ...selectionsRef.current, [sceneId]: value };
    setSelections(selectionsRef.current);
    addReason('explore');
    const cue = selectionCue(sceneId, snapshot, value, urlFor);
    if (cue) request(cue);
    if (text) setAnnouncement(text);
  }, [addReason, snapshot, urlFor, request]);

  const togglePause = useCallback(() => {
    const r = reasonsRef.current;
    if (r.has('user') || r.has('explore') || r.has('hold')) { r.delete('user'); r.delete('explore'); r.delete('hold'); } else r.add('user');
    applyRunState();
  }, [applyRunState]);

  const toggleMute = useCallback(() => { if (!demo) setMuted(!muted); }, [demo, muted, setMuted]);

  const restoreOpener = () => {
    const opener = openerRef.current;
    openerRef.current = null;
    requestAnimationFrame(() => { if (opener && opener.isConnected) opener.focus(); });
  };
  const openDetail = useCallback((d) => { openerRef.current = document.activeElement; setDetail(d); addReason('detail'); }, [addReason]);
  const closeDetail = useCallback(() => { setDetail(null); removeReason('detail'); restoreOpener(); }, [removeReason]);
  const openExport = useCallback(() => { openerRef.current = document.activeElement; setExportOpen(true); addReason('detail'); }, [addReason]);
  const closeExport = useCallback(() => { setExportOpen(false); removeReason('detail'); restoreOpener(); }, [removeReason]);

  const closeOverlay = useCallback(() => { clearTimeout(holdRef.current.timer); release(); if (onClose) onClose(); }, [release, onClose]);
  const showStats = useMemo(() => (onShowStats ? () => { release(); onShowStats(); } : undefined), [onShowStats, release]);

  // Avance automático: el mismo reloj alimenta la barra y la frontera.
  useEffect(() => {
    if (!started) return undefined;
    let raf = 0;
    const tick = () => {
      if (fillRef.current) fillRef.current.style.transform = `scaleX(${clock.progress()})`;
      if (clock.isRunning() && clock.isDone()) {
        const i = indexRef.current;
        if (i < scenes.length - 1) goTo(i + 1); else clock.pause();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [started, clock, goTo, scenes.length]);

  useEffect(() => {
    const onVis = () => { if (document.visibilityState === 'hidden') addReason('hidden'); else removeReason('hidden'); };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [addReason, removeReason]);

  // Montaje: foco inicial, bloqueo de scroll y devolución de foco al cerrar.
  useLayoutEffect(() => {
    const returnTo = document.activeElement;
    const body = document.body;
    const prevOverflow = body.style.overflow;
    body.style.overflow = 'hidden';
    const root = rootRef.current;
    const auto = root && root.querySelector('[data-autofocus]');
    if (auto) auto.focus(); else if (root) root.focus();
    const hold = holdRef.current;
    return () => {
      body.style.overflow = prevOverflow;
      clearTimeout(leaveTimerRef.current);
      clearTimeout(hold.timer);
      if (returnTo && returnTo.isConnected && typeof returnTo.focus === 'function') returnTo.focus();
    };
  }, []);

  // Tras cambiar de escena: transición compartida de portada (FLIP) y foco.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || !startedRef.current) return;
    const rects = sharedRectsRef.current;
    sharedRectsRef.current = new Map();
    if (!reducedRef.current && rects.size) {
      root.querySelectorAll('.ws-scene.is-current [data-shared]').forEach((el) => {
        const from = rects.get(el.dataset.shared);
        if (!from || typeof el.animate !== 'function') return;
        const to = el.getBoundingClientRect();
        if (!to.width || !to.height) return;
        el.dataset.flipped = '1';
        el.animate([
          { transformOrigin: '0 0', transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})` },
          { transformOrigin: '0 0', transform: 'none' },
        ], { duration: FLIP_MS, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
        root.querySelectorAll('.ws-scene.is-leaving [data-shared]').forEach((old) => {
          if (old.dataset.shared === el.dataset.shared) old.style.visibility = 'hidden';
        });
      });
    }
    const active = document.activeElement;
    if (!active || active === document.body || !root.contains(active) || active.closest('.is-leaving')) {
      const h = root.querySelector('.ws-scene.is-current [id$="-title"]');
      if (h) h.focus({ preventScroll: true });
    }
  }, [view.index]);

  const trapFocus = (e) => {
    const root = rootRef.current;
    const scope = (root && root.querySelector('.ws-sheet, .ws-export')) || root;
    if (!scope) return;
    const els = [...scope.querySelectorAll(FOCUSABLE)].filter(el => !el.closest('.is-leaving') && el.getClientRects().length > 0);
    if (!els.length) { e.preventDefault(); return; }
    const first = els[0];
    const last = els[els.length - 1];
    const inside = scope.contains(document.activeElement);
    if (e.shiftKey && (document.activeElement === first || !inside)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (document.activeElement === last || !inside)) { e.preventDefault(); first.focus(); }
  };

  const onKeyDown = (e) => {
    e.stopPropagation(); // los atajos del reproductor principal no actúan bajo el diálogo
    if (e.key === 'Tab') { trapFocus(e); return; }
    if (e.key === 'Escape') {
      e.preventDefault();
      if (exportOpen) closeExport(); else if (detail) closeDetail(); else closeOverlay();
      return;
    }
    if (detail || exportOpen || !startedRef.current || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    const inTabs = t && t.closest && t.closest('[role="tablist"]');
    switch (e.key) {
      case 'ArrowRight':
      case 'PageDown':
        if (inTabs) return;
        e.preventDefault(); goTo(indexRef.current + 1); break;
      case 'ArrowLeft':
      case 'PageUp':
        if (inTabs) return;
        e.preventDefault(); goTo(indexRef.current - 1); break;
      case ' ':
      case 'Spacebar':
        if (t && t.closest && t.closest('button, a, input, select, textarea, [role="tab"]')) return;
        e.preventDefault(); togglePause(); break;
      case 'm':
      case 'M':
        e.preventDefault(); toggleMute(); break;
      default:
    }
  };

  const onPointerDown = (e) => {
    if (!startedRef.current || detail || exportOpen) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target && e.target.closest && e.target.closest(INTERACTIVE)) return;
    const h = holdRef.current;
    clearTimeout(h.timer);
    Object.assign(h, { down: true, active: false, x: e.clientX, y: e.clientY, id: e.pointerId });
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* sin captura */ }
    h.timer = setTimeout(() => { h.active = true; addReason('hold'); }, HOLD_MS);
  };
  const finishPointer = (e, cancelled) => {
    const h = holdRef.current;
    if (!h.down || (e && e.pointerId !== h.id)) return;
    h.down = false;
    clearTimeout(h.timer);
    if (h.active) { h.active = false; removeReason('hold'); return; } // la pausa no es un toque
    if (cancelled) return;
    const dx = e.clientX - h.x;
    const dy = e.clientY - h.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { goTo(indexRef.current + (dx < 0 ? 1 : -1)); return; }
    if (Math.hypot(dx, dy) > 12) return;
    const rect = e.currentTarget.getBoundingClientRect();
    goTo(indexRef.current + (e.clientX - rect.left < rect.width * 0.3 ? -1 : 1));
  };

  const setFill = useCallback((el) => { fillRef.current = el; }, []);

  if (!scenes.length) {
    return (
      <div ref={rootRef} className="wrapped-story" role="dialog" aria-modal="true" aria-labelledby="ws-empty-title" tabIndex={-1} onKeyDown={onKeyDown} data-reduced={reduced ? 'true' : 'false'}>
        <div className="ws-stage" data-tone="ink">
          <div className="ws-empty">
            <h2 id="ws-empty-title" className="ws-title">Todavía no hay datos</h2>
            <p className="ws-sub">Cuando registres escuchas en este periodo, aquí aparecerá tu resumen.</p>
            <button type="button" className="ws-cta" data-autofocus onClick={closeOverlay}>Cerrar</button>
          </div>
        </div>
      </div>
    );
  }

  const { index, dir } = view;
  const scene = scenes[index];
  const storyScenes = scenes.filter(s => s.id !== 'cover');
  const pos = storyPosition(scenes, index);
  const actions = { start: () => start(true), startMuted: () => start(false), openDetail, openExport, showStats, restart };
  const sceneProps = (s, isCurrent) => ({
    payload: snapshot,
    demo,
    reduced,
    selection: selections[s.id],
    audioStatus: isCurrent && !muted ? audioStatus : 'idle',
    actions: { ...actions, select: (value, text) => select(s.id, value, text) },
  });

  return (
    <div ref={rootRef} className="wrapped-story" role="dialog" aria-modal="true" aria-label={storyTitle(snapshot.period)}
      tabIndex={-1} onKeyDown={onKeyDown} data-reduced={reduced ? 'true' : 'false'} data-paused={pausedUi}>
      <div className="ws-stage" data-tone={scene.tone}>
        <div className="ws-top">
          {started && (
            <div className="ws-progress" aria-hidden="true">
              {storyScenes.map((s, i) => {
                const state = i < pos.position - 1 ? 'is-done' : i === pos.position - 1 ? 'is-current' : 'is-next';
                const full = state === 'is-done' || (state === 'is-current' && s.manual);
                return (
                  <span key={`${s.id}-${state}`} className={`ws-seg ${state}`}>
                    <span className="ws-seg-fill" ref={state === 'is-current' && !s.manual ? setFill : undefined}
                      style={full ? { transform: 'scaleX(1)' } : undefined} />
                  </span>
                );
              })}
            </div>
          )}
          <div className="ws-toolbar">
            <p className="ws-counter" aria-hidden="true">{started ? `${scene.number} · ${scene.title}` : ''}</p>
            <div className="ws-tools">
              {started && !demo && !muted && audioStatus === 'blocked' && (
                <button type="button" className="ws-audio-pill" onClick={retry}>Activar sonido</button>
              )}
              {started && !demo && !muted && audioStatus === 'loading' && <span className="ws-audio-pill is-quiet">Cargando audio…</span>}
              {started && !demo && !muted && audioStatus === 'playing' && <span className="ws-eq" aria-hidden="true"><i /><i /><i /></span>}
              {started && (
                <button type="button" className="ws-icon-btn" onClick={togglePause} aria-label={pausedUi ? 'Reanudar' : 'Pausar'}>
                  {pausedUi ? <Play size={20} aria-hidden="true" /> : <Pause size={20} aria-hidden="true" />}
                </button>
              )}
              {started && !demo && (
                <button type="button" className="ws-icon-btn" onClick={toggleMute} aria-pressed={muted} aria-label={muted ? 'Activar sonido' : 'Silenciar'}>
                  {muted ? <VolumeX size={20} aria-hidden="true" /> : <Volume2 size={20} aria-hidden="true" />}
                </button>
              )}
              <button type="button" className="ws-icon-btn" onClick={closeOverlay} aria-label="Cerrar resumen">
                <X size={22} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        <div className="ws-scenes" onPointerDown={onPointerDown}
          onPointerUp={(e) => finishPointer(e, false)}
          onPointerCancel={(e) => finishPointer(e, true)}
          onLostPointerCapture={(e) => finishPointer(e, true)}>
          {leaving && scenes[leaving.index] && (
            <SceneView key={leaving.key} scene={scenes[leaving.index]} state="leaving" dir={leaving.dir} {...sceneProps(scenes[leaving.index], false)} />
          )}
          <SceneView key={`scene-${scene.id}`} scene={scene} state="current" dir={dir} {...sceneProps(scene, true)} />
        </div>

        {started && (
          <div className="ws-nav">
            <button type="button" className="ws-nav-btn" onClick={() => goTo(indexRef.current - 1)} disabled={index <= 1} aria-label="Escena anterior">
              <ChevronLeft size={22} aria-hidden="true" />
            </button>
            <span className="ws-hint">{reduced && !scene.manual ? 'Avance manual' : pausedUi ? 'En pausa' : ''}</span>
            <button type="button" className="ws-nav-btn" onClick={() => goTo(indexRef.current + 1)} disabled={index >= scenes.length - 1} aria-label="Escena siguiente">
              <ChevronRight size={22} aria-hidden="true" />
            </button>
          </div>
        )}

        {(detail || exportOpen) && (
          <button type="button" className="ws-backdrop" tabIndex={-1} aria-label="Cerrar panel"
            onClick={exportOpen ? closeExport : closeDetail} />
        )}
        {detail && <SceneDetails detail={detail} payload={snapshot} onClose={closeDetail} />}
        {exportOpen && <ExportPreview payload={snapshot} onClose={closeExport} />}
        <p className="ws-sr" aria-live="polite" aria-atomic="true">{announcement}</p>
      </div>
    </div>
  );
}

