import { useCallback, useEffect, useRef, useState } from 'react';
import { resolveStartSec } from './audioCues.js';

// Audio de vista previa del Resumen.
// · Un único <audio> propio (no es el del reproductor: sin registro de escucha).
// · Cada petición invalida fades, esperas de metadatos y callbacks anteriores.
// · play() se llama de forma síncrona dentro del gesto cuando es posible (iOS).
// · Silenciado con `muted` hasta situar la sección (iOS ignora `volume`).
const METADATA_TIMEOUT_MS = 4000;
const FADE_OUT_MS = 220;
const FADE_IN_MS = 450;
const VOLUME_FADE_MS = 320;
const MAX_PREFETCH = 4;

function connectionAllowsPrefetch() {
  const c = typeof navigator !== 'undefined' ? navigator.connection : null;
  if (!c) return true;
  if (c.saveData) return false;
  return !/(^|-)2g$/.test(c.effectiveType || '');
}

export function usePreviewAudio({ disabled = false } = {}) {
  const audioRef = useRef(null);
  const tokenRef = useRef(0);
  const fadeRef = useRef(null);
  const waitRef = useRef(null);
  const currentRef = useRef(null);
  const desiredRef = useRef(null);
  const pausedRef = useRef(false);
  const mutedRef = useRef(disabled);
  const poolRef = useRef(new Map());
  const [status, setStatus] = useState(disabled ? 'off' : 'idle');
  const [muted, setMutedState] = useState(disabled);

  const ensureAudio = useCallback(() => {
    if (audioRef.current) return audioRef.current;
    const a = new Audio();
    a.preload = 'auto';
    a.addEventListener('waiting', () => {
      if (currentRef.current && !pausedRef.current && !mutedRef.current) setStatus('loading');
    });
    a.addEventListener('playing', () => {
      if (!a.muted && currentRef.current) setStatus('playing');
    });
    audioRef.current = a;
    return a;
  }, []);

  const cancelFade = useCallback(() => {
    const f = fadeRef.current;
    if (!f) return;
    fadeRef.current = null;
    clearInterval(f.timer);
    f.resolve(false);
  }, []);

  const cancelWait = useCallback(() => {
    const done = waitRef.current;
    if (done) { waitRef.current = null; done(false); }
  }, []);

  const fadeTo = useCallback((target, ms) => new Promise((resolve) => {
    cancelFade();
    const a = audioRef.current;
    if (!a) { resolve(false); return; }
    const from = a.volume;
    if (ms <= 0 || Math.abs(from - target) < 0.01) {
      try { a.volume = target; } catch { /* iOS */ }
      resolve(true);
      return;
    }
    const t0 = performance.now();
    const f = { resolve, timer: 0 };
    f.timer = setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      try { a.volume = Math.max(0, Math.min(1, from + (target - from) * k)); } catch { /* volumen de solo lectura */ }
      if (k >= 1) {
        clearInterval(f.timer);
        if (fadeRef.current === f) fadeRef.current = null;
        resolve(true);
      }
    }, 30);
    fadeRef.current = f;
  }), [cancelFade]);

  const waitMetadata = useCallback((a) => new Promise((resolve) => {
    cancelWait();
    if (a.readyState >= 1 && Number.isFinite(a.duration) && a.duration > 0) { resolve(true); return; }
    let timer = 0;
    const onOk = () => done(true);
    const onErr = () => done(false);
    function done(ok) {
      clearTimeout(timer);
      a.removeEventListener('loadedmetadata', onOk);
      a.removeEventListener('error', onErr);
      if (waitRef.current === done) waitRef.current = null;
      resolve(ok);
    }
    a.addEventListener('loadedmetadata', onOk);
    a.addEventListener('error', onErr);
    timer = setTimeout(() => done(false), METADATA_TIMEOUT_MS);
    waitRef.current = done;
  }), [cancelWait]);

  const playChecked = useCallback((a, token, onPlaying) => {
    let p;
    try { p = a.play(); } catch (err) { p = Promise.reject(err); }
    if (!p || typeof p.then !== 'function') { if (onPlaying) onPlaying(); return; }
    p.then(() => { if (token === tokenRef.current && onPlaying) onPlaying(); })
      .catch((err) => {
        if (token !== tokenRef.current || !err || err.name === 'AbortError') return;
        setStatus(err.name === 'NotAllowedError' ? 'blocked' : 'error');
      });
  }, []);

  const startCue = useCallback((cue) => {
    const a = ensureAudio();
    const token = ++tokenRef.current;
    cancelFade();
    cancelWait();
    const prev = currentRef.current;
    const sameUrl = Boolean(prev && prev.url === cue.url && a.getAttribute('src'));
    currentRef.current = { url: cue.url, key: cue.key, volume: cue.volume };
    setStatus('loading');

    const begin = () => {
      if (token !== tokenRef.current) return;
      if (!sameUrl) a.src = cue.url;
      a.muted = true;
      try { a.volume = 0; } catch { /* iOS */ }
      if (!pausedRef.current) playChecked(a, token, null);
      waitMetadata(a).then((ok) => {
        if (token !== tokenRef.current) return;
        if (!ok) { a.pause(); a.muted = false; setStatus('error'); return; }
        try { a.currentTime = resolveStartSec({ section: cue.section, chorusStartMs: cue.chorusStartMs, durationSec: a.duration }); } catch { /* fuera de rango */ }
        a.muted = false;
        if (pausedRef.current) { setStatus('paused'); return; }
        const fadeIn = () => { setStatus('playing'); fadeTo(cue.volume, FADE_IN_MS); };
        if (a.paused) playChecked(a, token, fadeIn); else fadeIn();
      });
    };

    // Fundido de salida solo si algo suena; si no, todo es síncrono (gesto).
    if (prev && !a.paused && a.volume > 0.02) fadeTo(0, FADE_OUT_MS).then(begin);
    else begin();
  }, [ensureAudio, cancelFade, cancelWait, waitMetadata, fadeTo, playChecked]);

  const request = useCallback((cue) => {
    desiredRef.current = cue || null;
    if (mutedRef.current || !cue || !cue.url) return; // sin muestra: no se corta lo que suena
    const cur = currentRef.current;
    const a = audioRef.current;
    if (cur && a && cur.key === cue.key) { // misma pista y sección: continúa
      cur.volume = cue.volume;
      if (!pausedRef.current) {
        if (a.paused) playChecked(a, tokenRef.current, () => { setStatus('playing'); fadeTo(cue.volume, VOLUME_FADE_MS); });
        else fadeTo(cue.volume, VOLUME_FADE_MS);
      }
      return;
    }
    startCue(cue);
  }, [startCue, fadeTo, playChecked]);

  const setPaused = useCallback((paused) => {
    if (pausedRef.current === paused) return;
    pausedRef.current = paused;
    const a = audioRef.current;
    if (!a || !currentRef.current || mutedRef.current) return;
    if (paused) {
      cancelFade();
      a.pause();
      setStatus('paused');
    } else if (!a.muted) {
      const token = tokenRef.current;
      playChecked(a, token, () => { setStatus('playing'); fadeTo(currentRef.current ? currentRef.current.volume : 0.5, VOLUME_FADE_MS); });
    }
  }, [cancelFade, fadeTo, playChecked]);

  const setMuted = useCallback((m) => {
    if (disabled) return;
    mutedRef.current = m;
    setMutedState(m);
    const a = audioRef.current;
    if (m) {
      tokenRef.current += 1;
      cancelFade();
      cancelWait();
      if (a) a.pause();
      currentRef.current = null;
      setStatus('muted');
    } else {
      currentRef.current = null;
      setStatus('idle');
      if (desiredRef.current) startCue(desiredRef.current); // dentro del gesto
    }
  }, [disabled, cancelFade, cancelWait, startCue]);

  const retry = useCallback(() => {
    if (mutedRef.current || !desiredRef.current) return;
    currentRef.current = null;
    startCue(desiredRef.current);
  }, [startCue]);

  const prefetch = useCallback((urls) => {
    const pool = poolRef.current;
    const allowed = !mutedRef.current && connectionAllowsPrefetch();
    const wanted = new Set(allowed ? urls.filter(Boolean).slice(0, MAX_PREFETCH) : []);
    for (const [url, el] of pool) {
      if (!wanted.has(url)) {
        try { el.removeAttribute('src'); el.load(); } catch { /* liberado */ }
        pool.delete(url);
      }
    }
    for (const url of wanted) {
      if (pool.has(url) || pool.size >= MAX_PREFETCH || (currentRef.current && currentRef.current.url === url)) continue;
      const el = new Audio();
      el.preload = 'metadata';
      el.src = url;
      pool.set(url, el);
    }
  }, []);

  const release = useCallback(() => {
    tokenRef.current += 1;
    cancelFade();
    cancelWait();
    const a = audioRef.current;
    if (a) {
      try { a.pause(); a.removeAttribute('src'); a.load(); } catch { /* ignorar */ }
    }
    currentRef.current = null;
    desiredRef.current = null;
    for (const el of poolRef.current.values()) {
      try { el.removeAttribute('src'); el.load(); } catch { /* ignorar */ }
    }
    poolRef.current.clear();
  }, [cancelFade, cancelWait]);

  useEffect(() => release, [release]);

  return { status, muted, request, setPaused, setMuted, retry, prefetch, release };
}
