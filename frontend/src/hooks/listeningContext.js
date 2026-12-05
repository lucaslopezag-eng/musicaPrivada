// Procedencia de cada reproducción. Sin contexto explícito → null ("no registrado").
// Nunca se deduce a partir de la lista abierta ni de la pertenencia a listas.
const TYPES = new Set(['playlist', 'library', 'queue', 'search']);

export function normalizeListeningContext(ctx) {
  if (!ctx || typeof ctx !== 'object' || !TYPES.has(ctx.type)) return null;
  if (ctx.type === 'playlist') {
    const id = Number(ctx.id);
    return Number.isSafeInteger(id) && id > 0 ? { type: 'playlist', id } : null;
  }
  return { type: ctx.type };
}

// kind: 'set' (el usuario eligió la pista) | 'advance' (siguiente/anterior/fin).
export function listeningContextFor({ kind, fromQueue = false, prevQueue, nextQueue, song, session, listPlaylistId }) {
  if (!song) return null;
  if (kind === 'set') return fromQueue ? { type: 'queue' } : (session || null);
  const pq = Array.isArray(prevQueue) ? prevQueue : [];
  const nq = Array.isArray(nextQueue) ? nextQueue : [];
  if (pq.length > 0 && nq.length === pq.length - 1 && pq[0] && pq[0].id === song.id) return { type: 'queue' };
  if (!session) return null;
  // La cola automática solo se atribuye mientras la lista que la alimenta sigue siendo la misma.
  if (session.type === 'playlist') return listPlaylistId != null && Number(listPlaylistId) === session.id ? session : null;
  if (session.type === 'library') return listPlaylistId == null ? session : null;
  return null;
}
