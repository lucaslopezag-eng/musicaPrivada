import { formatListened, formatNumber, periodTitle, storyTitle } from './format.js';

// Tarjeta PNG 1080 × 1920 a partir del payload (estado final determinista).
// Sin usuario, rutas internas, enlaces a streams ni horarios.
export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1920;
const C = { ink: '#171522', paper: '#F8F2E7', lilac: '#C5B5FF', coral: '#FF876E', blue: '#264A86' };
const DISPLAY = '"Archivo Narrow", "Arial Narrow", "Roboto Condensed", system-ui, sans-serif';
const BODY = '"Atkinson Hyperlegible Next", "Atkinson Hyperlegible", system-ui, -apple-system, "Segoe UI", sans-serif';

function ellipsize(measure, text, maxWidth) {
  if (measure(text) <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && measure(`${t}…`) > maxWidth) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

export function wrapLines(measure, text, maxWidth, maxLines = 2) {
  const words = String(text ?? '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (!current || measure(candidate) <= maxWidth) current = candidate;
    else { lines.push(current); current = word; }
  }
  if (current) lines.push(current);
  const out = lines.slice(0, maxLines).map(l => ellipsize(measure, l, maxWidth));
  if (lines.length > maxLines) out[maxLines - 1] = ellipsize(measure, lines.slice(maxLines - 1).join(' '), maxWidth);
  return out;
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function fontsReady(timeoutMs = 1500) {
  if (typeof document === 'undefined' || !document.fonts || !document.fonts.ready) return;
  await Promise.race([document.fonts.ready.catch(() => {}), sleep(timeoutMs)]);
}

export function loadImage(src, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    const timer = setTimeout(() => reject(new Error('timeout')), timeoutMs);
    img.onload = () => { clearTimeout(timer); resolve(img); };
    img.onerror = () => { clearTimeout(timer); reject(new Error('image')); };
    img.src = src;
  });
}

// Esquinas enfrentadas: pequeñas arriba-izq/abajo-der, grandes en las otras.
function cornerPath(ctx, x, y, w, h, small, big) {
  ctx.beginPath();
  ctx.moveTo(x + small, y);
  ctx.lineTo(x + w - big, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + big);
  ctx.lineTo(x + w, y + h - small);
  ctx.quadraticCurveTo(x + w, y + h, x + w - small, y + h);
  ctx.lineTo(x + big, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - big);
  ctx.lineTo(x, y + small);
  ctx.quadraticCurveTo(x, y, x + small, y);
  ctx.closePath();
}

function toBlob(canvas) {
  return new Promise((resolve, reject) => {
    try { canvas.toBlob(b => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/png'); } catch (e) { reject(e); }
  });
}

function drawCard(payload, { cover, includeNames }) {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  const measure = (t) => ctx.measureText(t).width;
  const X = 88;
  const W = CARD_WIDTH - X * 2;

  ctx.fillStyle = C.ink;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  ctx.fillStyle = C.paper;
  for (let i = 0; i < 14; i += 1) ctx.fillRect(X + i * 64, 120, 6, i % 4 === 0 ? 44 : 22);
  ctx.fillStyle = C.lilac;
  ctx.fillRect(0, 214, CARD_WIDTH * 0.72, 34);
  ctx.fillStyle = C.coral;
  ctx.fillRect(CARD_WIDTH * 0.42, CARD_HEIGHT - 190, CARD_WIDTH * 0.58, 30);

  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = C.paper;
  ctx.font = `700 132px ${DISPLAY}`;
  ctx.fillText(periodTitle(payload.period), X, 400);
  ctx.font = `600 46px ${BODY}`;
  ctx.fillText(storyTitle(payload.period), X, 470);

  const L = formatListened(payload.totals && payload.totals.listenedMs);
  ctx.fillStyle = C.lilac;
  ctx.font = `800 210px ${DISPLAY}`;
  ctx.fillText(ellipsize(measure, L.value, W), X, 730);
  ctx.fillStyle = C.paper;
  ctx.font = `600 50px ${BODY}`;
  ctx.fillText(`${L.unit} escuchados`, X, 810);

  const top = payload.tracks && payload.tracks[0];
  const artist = payload.artists && payload.artists[0];
  if (includeNames && top) {
    const py = 900; const ph = 480;
    ctx.fillStyle = C.paper;
    cornerPath(ctx, X, py, W, ph, 8, 48);
    ctx.fill();
    const size = 300;
    const cx = X + 40; const cy = py + 90;
    if (cover) {
      ctx.save();
      cornerPath(ctx, cx, cy, size, size, 4, 28);
      ctx.clip();
      const s = Math.min(cover.naturalWidth || size, cover.naturalHeight || size);
      ctx.drawImage(cover, ((cover.naturalWidth || s) - s) / 2, ((cover.naturalHeight || s) - s) / 2, s, s, cx, cy, size, size);
      ctx.restore();
    } else {
      ctx.fillStyle = C.coral;
      cornerPath(ctx, cx, cy, size, size, 4, 28);
      ctx.fill();
      ctx.fillStyle = C.ink;
      for (let i = 0; i < 6; i += 1) ctx.fillRect(cx + 30 + i * 42, cy + size - 70 - (i % 3) * 30, 18, 40 + (i % 3) * 30);
    }
    const tx = cx + size + 40; const tw = X + W - 40 - tx;
    ctx.fillStyle = C.ink;
    ctx.font = `600 30px ${BODY}`;
    ctx.fillText('Canción más escuchada', tx, cy + 30);
    ctx.font = `800 62px ${DISPLAY}`;
    wrapLines(measure, top.title, tw, 3).forEach((line, i) => ctx.fillText(line, tx, cy + 110 + i * 66));
    ctx.font = `500 36px ${BODY}`;
    ctx.fillText(ellipsize(measure, top.artist || '', tw), tx, cy + 330);
  }

  let y = includeNames && top ? 1500 : 980;
  ctx.fillStyle = C.paper;
  if (includeNames && artist) {
    ctx.font = `600 32px ${BODY}`;
    ctx.fillText('Artista principal', X, y);
    ctx.font = `800 76px ${DISPLAY}`;
    wrapLines(measure, artist.name, W, 2).forEach((line, i) => ctx.fillText(line, X, y + 84 + i * 80));
  } else {
    const t = payload.totals || {};
    ctx.font = `700 64px ${DISPLAY}`;
    ctx.fillText(`${formatNumber(t.distinctTracks)} canciones distintas`, X, y);
    ctx.fillText(`${formatNumber(t.activeDays)} días con música`, X, y + 90);
    y += 180;
  }
  ctx.font = `600 30px ${BODY}`;
  ctx.fillStyle = C.lilac;
  ctx.fillText('musicaPrivada', X, CARD_HEIGHT - 90);
  return toBlob(canvas);
}

export async function renderShareCard(payload, { includeNames = true, imageLoader = loadImage } = {}) {
  await fontsReady();
  const top = payload.tracks && payload.tracks[0];
  let cover = null;
  let coverOmitted = false;
  if (includeNames && top && top.cover) {
    try { cover = await imageLoader(top.cover); } catch { coverOmitted = true; }
  }
  try {
    return { blob: await drawCard(payload, { cover, includeNames }), coverOmitted };
  } catch (err) {
    if (!cover) throw err; // lienzo contaminado (CORS): se repite sin portada
    return { blob: await drawCard(payload, { cover: null, includeNames }), coverOmitted: true };
  }
}
