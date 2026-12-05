import { useEffect, useRef, useState } from 'react';
import { renderShareCard } from './exportCard.js';

// Vista previa obligatoria antes de compartir o descargar.
export default function ExportPreview({ payload, onClose }) {
  const [includeNames, setIncludeNames] = useState(true);
  const [state, setState] = useState({ status: 'working', url: null, blob: null, coverOmitted: false });
  const headingRef = useRef(null);
  const fileName = `tu-ano-en-musica-${payload.period.key}.png`;

  useEffect(() => { if (headingRef.current) headingRef.current.focus(); }, []);

  useEffect(() => {
    let cancelled = false;
    let url = null;
    setState(s => ({ ...s, status: 'working' }));
    renderShareCard(payload, { includeNames })
      .then(({ blob, coverOmitted }) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setState({ status: 'ready', url, blob, coverOmitted });
      })
      .catch(() => { if (!cancelled) setState({ status: 'error', url: null, blob: null, coverOmitted: false }); });
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
  }, [payload, includeNames]);

  const file = () => new File([state.blob], fileName, { type: 'image/png' });
  let canShareFile = false;
  if (state.blob && typeof navigator !== 'undefined' && typeof navigator.canShare === 'function') {
    try { canShareFile = navigator.canShare({ files: [file()] }); } catch { canShareFile = false; }
  }

  const download = () => {
    if (!state.url) return;
    const a = document.createElement('a');
    a.href = state.url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };
  const share = async () => {
    try { await navigator.share({ files: [file()], title: 'Tu año en música' }); } catch (e) { if (!e || e.name !== 'AbortError') download(); }
  };

  return (
    <div className="ws-export" role="dialog" aria-modal="true" aria-labelledby="ws-export-title" data-no-nav>
      <div className="ws-sheet-head">
        <h3 id="ws-export-title" ref={headingRef} tabIndex={-1}>Guardar tarjeta</h3>
        <button type="button" className="ws-icon-btn" onClick={onClose} aria-label="Cerrar">✕</button>
      </div>
      <div className="ws-export-preview" aria-busy={state.status === 'working'}>
        {state.status === 'working' && <p>Preparando imagen…</p>}
        {state.status === 'error' && <p role="alert">No se pudo generar la imagen. Prueba sin canción ni artista.</p>}
        {state.status === 'ready' && <img src={state.url} alt="Vista previa de la tarjeta que se va a guardar" />}
      </div>
      <label className="ws-check">
        <input type="checkbox" checked={includeNames} onChange={(e) => setIncludeNames(e.target.checked)} />
        Incluir canción y artista
      </label>
      {state.coverOmitted && <p className="ws-foot">La portada no estaba disponible: la tarjeta se guarda sin ella.</p>}
      <div className="ws-export-actions">
        {canShareFile && <button type="button" className="ws-cta" onClick={share}>Compartir…</button>}
        <button type="button" className={canShareFile ? 'ws-link' : 'ws-cta'} onClick={download} disabled={state.status !== 'ready'}>Descargar imagen</button>
      </div>
      <p className="ws-foot">La imagen no incluye tu usuario, enlaces ni horarios de escucha.</p>
    </div>
  );
}
