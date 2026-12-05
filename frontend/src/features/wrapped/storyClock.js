// Reloj monotónico: elapsed = antesDePausa + (ahora - inicio). Progreso y avance
// automático leen el mismo reloj, así un toque y el fin de segmento no se duplican.
const defaultNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export function createStoryClock(now = defaultNow) {
  let duration = 0;
  let before = 0;
  let startedAt = null;
  const elapsed = () => Math.min(duration, before + (startedAt === null ? 0 : Math.max(0, now() - startedAt)));
  return {
    reset(durationMs, running = false) {
      duration = Math.max(0, Number(durationMs) || 0);
      before = 0;
      startedAt = running && duration > 0 ? now() : null;
    },
    pause() { if (startedAt !== null) { before = elapsed(); startedAt = null; } },
    resume() { if (startedAt === null && duration > 0 && before < duration) startedAt = now(); },
    isRunning: () => startedAt !== null,
    elapsed,
    progress: () => (duration > 0 ? elapsed() / duration : 0),
    isDone: () => duration > 0 && elapsed() >= duration,
  };
}

// Motivos de pausa: user (botón/espacio), hold (pulsación), hidden (pestaña),
// explore (selección dentro de la escena), detail (panel o exportación).
export const AUDIO_PAUSE_REASONS = Object.freeze(['user', 'hold', 'hidden']);

export function runState(reasons, { started, reduced, manual }) {
  const list = [...reasons];
  return {
    clockRunning: Boolean(started && !reduced && !manual && list.length === 0),
    audioPaused: list.some(r => AUDIO_PAUSE_REASONS.includes(r)),
    showPaused: list.some(r => r === 'user' || r === 'hold' || r === 'explore'),
  };
}
