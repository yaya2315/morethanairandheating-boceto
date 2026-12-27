/* Recortador del panel: antes de subir, la foto se acomoda dentro de un
   recuadro con la forma exacta del espacio donde va (4:3, 4:5...). Así
   siempre cuadra en el sitio.
   - Arrastrar (mouse o dedo) mueve la foto; el control "Acercar", la rueda
     del mouse o pellizcar acercan.
   - Con el teclado: flechas para mover, + y − para acercar. */

import { L } from './lang.js';

let dialog;
let stage;
let img;
let zoomInput;
let state = null;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function els() {
  if (dialog) return;
  dialog = document.querySelector('[data-crop]');
  stage = dialog.querySelector('[data-crop-stage]');
  img = dialog.querySelector('[data-crop-img]');
  zoomInput = dialog.querySelector('[data-crop-zoom]');
  bindGestures();
}

/** Escala mínima para que la foto cubra todo el recuadro. */
function coverScale() {
  return Math.max(state.stageW / state.natW, state.stageH / state.natH);
}

function apply() {
  const scale = coverScale() * state.zoom;
  const w = state.natW * scale;
  const h = state.natH * scale;
  state.x = clamp(state.x, state.stageW - w, 0);
  state.y = clamp(state.y, state.stageH - h, 0);
  img.style.width = `${state.natW}px`;
  img.style.height = `${state.natH}px`;
  img.style.transform = `translate(${state.x}px, ${state.y}px) scale(${scale})`;
}

/** Cambia el acercamiento manteniendo fijo el punto (px, py) del recuadro. */
function zoomTo(next, px = state.stageW / 2, py = state.stageH / 2) {
  const before = coverScale() * state.zoom;
  state.zoom = clamp(next, 1, 4);
  const after = coverScale() * state.zoom;
  state.x = px - ((px - state.x) / before) * after;
  state.y = py - ((py - state.y) / before) * after;
  zoomInput.value = String(state.zoom);
  apply();
}

function measure() {
  const rect = stage.getBoundingClientRect();
  const oldW = state.stageW;
  state.stageW = rect.width;
  state.stageH = rect.height;
  if (oldW) {
    const k = rect.width / oldW;
    state.x *= k;
    state.y *= k;
  }
  apply();
}

function bindGestures() {
  const pointers = new Map();
  let pinch = null;

  stage.addEventListener('pointerdown', (event) => {
    if (!state) return;
    stage.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom: state.zoom };
    }
  });

  stage.addEventListener('pointermove', (event) => {
    if (!state || !pointers.has(event.pointerId)) return;
    const prev = pointers.get(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2 && pinch) {
      const [a, b] = [...pointers.values()];
      const rect = stage.getBoundingClientRect();
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      zoomTo(pinch.zoom * (dist / pinch.dist), (a.x + b.x) / 2 - rect.left, (a.y + b.y) / 2 - rect.top);
    } else if (pointers.size === 1) {
      state.x += event.clientX - prev.x;
      state.y += event.clientY - prev.y;
      apply();
    }
  });

  const end = (event) => {
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinch = null;
  };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);

  stage.addEventListener('wheel', (event) => {
    if (!state) return;
    event.preventDefault();
    const rect = stage.getBoundingClientRect();
    zoomTo(state.zoom * (event.deltaY < 0 ? 1.08 : 1 / 1.08), event.clientX - rect.left, event.clientY - rect.top);
  }, { passive: false });

  stage.addEventListener('keydown', (event) => {
    if (!state) return;
    const step = event.shiftKey ? 40 : 10;
    const moves = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (moves[event.key]) {
      event.preventDefault();
      state.x += moves[event.key][0];
      state.y += moves[event.key][1];
      apply();
    } else if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      zoomTo(state.zoom * 1.1);
    } else if (event.key === '-') {
      event.preventDefault();
      zoomTo(state.zoom / 1.1);
    }
  });

  zoomInput.addEventListener('input', () => {
    if (state) zoomTo(Number(zoomInput.value));
  });

  window.addEventListener('resize', () => {
    if (state && dialog.open) measure();
  });
}

function toBlob(canvas, type, quality) {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/** Dibuja el recorte elegido en cada tamaño de salida. */
async function render(outputs) {
  const scale = coverScale() * state.zoom;
  const sx = -state.x / scale;
  const sy = -state.y / scale;
  const sw = state.stageW / scale;
  const sh = state.stageH / scale;
  const results = [];
  for (const out of outputs) {
    // Nunca se agranda una foto chica (se vería borrosa): se queda en su tamaño
    const k = Math.min(1, sw / out.width);
    const width = Math.round(out.width * k);
    const height = Math.round(out.height * k);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, width, height);
    let blob = await toBlob(canvas, 'image/webp', out.quality ?? 0.82);
    if (!blob || blob.type !== 'image/webp') blob = await toBlob(canvas, 'image/jpeg', out.quality ?? 0.82);
    results.push({ blob, width, height, type: blob.type, ext: blob.type === 'image/webp' ? 'webp' : 'jpg' });
  }
  return results;
}

/**
 * Abre el recortador.
 * options: { ratio: [4, 3], shape: 'Horizontal 4:3', outputs: [{ width, height, quality }], remaining }
 * Devuelve las imágenes recortadas, 'skip' (saltar esta foto) o null (cancelar todo).
 */
export async function cropImage(file, { ratio, shape, outputs, remaining = 0 }) {
  els();
  const url = URL.createObjectURL(file);
  try {
    img.src = url;
    await img.decode();
  } catch {
    URL.revokeObjectURL(url);
    throw new Error('decode');
  }

  const main = outputs[0];
  stage.style.aspectRatio = `${ratio[0]} / ${ratio[1]}`;
  // Que quepa a lo alto en pantallas bajas sin perder la forma
  stage.style.width = `min(100%, calc(58dvh * ${ratio[0]} / ${ratio[1]}))`;
  dialog.querySelector('[data-crop-shape]').textContent = L(`${shape}. Se guarda en ${main.width} × ${main.height} px.`, `${shape}. Saved at ${main.width} × ${main.height} px.`);
  const warn = dialog.querySelector('[data-crop-warn]');
  const small = img.naturalWidth < main.width * 0.6 || img.naturalHeight < main.height * 0.6;
  warn.hidden = !small;
  warn.textContent = small
    ? L(`Esta foto es chica (${img.naturalWidth} × ${img.naturalHeight} px) y puede verse borrosa. Si tienes una más grande, usa esa.`, `This photo is small (${img.naturalWidth} × ${img.naturalHeight} px) and may look blurry. If you have a larger one, use it.`)
    : '';
  const skip = dialog.querySelector('[data-crop-skip]');
  skip.hidden = remaining === 0;
  dialog.querySelector('[data-crop-count]').textContent = remaining ? L(`Quedan ${remaining} fotos más después de esta.`, `${remaining} more photos after this one.`) : '';

  state = { natW: img.naturalWidth, natH: img.naturalHeight, zoom: 1, x: 0, y: 0, stageW: 0, stageH: 0 };
  zoomInput.value = '1';
  dialog.returnValue = 'cancel';
  const opener = document.activeElement;
  dialog.showModal();
  measure();
  // Centra la foto en el recuadro
  const scale = coverScale();
  state.x = (state.stageW - state.natW * scale) / 2;
  state.y = (state.stageH - state.natH * scale) / 2;
  apply();
  stage.focus();

  const choice = await new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue), { once: true });
  });

  let result = null;
  if (choice === 'ok') result = await render(outputs);
  else if (choice === 'skip') result = 'skip';
  state = null;
  img.removeAttribute('src');
  URL.revokeObjectURL(url);
  if (opener?.isConnected) opener.focus();
  return result;
}
