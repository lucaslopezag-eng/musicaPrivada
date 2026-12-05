import { API_BASE, streamUrlFor } from '../../lib/media.js';
import { withParams } from '../../pwa.js';

// Mismo stream autenticado (propietario) que el reproductor, fuera del Service
// Worker para no cachear previews bajo una clave compartida. Este <audio> no
// tiene manejadores de escucha: nunca genera POST /stats/listen.
export function previewUrlFor(media) {
  const id = Number(media && media.songId);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  let url = null;
  try { url = streamUrlFor({ id, rev: media.rev ?? undefined }); } catch { url = null; }
  return withParams(url || `${API_BASE}/stream/${id}`, { bypass_sw: '1' });
}
