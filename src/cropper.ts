import { t } from './i18n';
import { isLowResolution, turnContext, turnVector, type CropRect, type Turns } from './images';

const MAX_ZOOM = 8;
const PAD_RATIO = 0.08; // space around the crop frame, as a fraction of the canvas

/**
 * Modal crop editor: a fixed square frame, the image is panned, zoomed and turned beneath it.
 * Resolves with the chosen crop, or null when cancelled.
 */
export function openCropDialog(source: ImageBitmap, initial: CropRect): Promise<CropRect | null> {
  const dialog = document.createElement('dialog');
  dialog.className = 'crop-dialog';
  dialog.innerHTML = `
    <h2>${t('cropTitle')}</h2>
    <p class="hint">${t('cropHint')}</p>
    <canvas class="crop-canvas"></canvas>
    <div class="crop-tools">
      <label class="zoom">${t('zoom')} <input type="range" min="1" max="${MAX_ZOOM}" step="0.01" /></label>
      <button type="button" class="secondary" data-act="rotate" title="${t('rotate')}" aria-label="${t('rotate')}">↻ 90°</button>
    </div>
    <p class="low-resolution" role="status"></p>
    <div class="dialog-actions">
      <button type="button" class="secondary" data-act="cancel">${t('cancel')}</button>
      <button type="button" class="primary" data-act="apply">${t('apply')}</button>
    </div>`;
  document.body.appendChild(dialog);

  const canvas = dialog.querySelector('canvas')!;
  const slider = dialog.querySelector<HTMLInputElement>('input[type=range]')!;
  const warning = dialog.querySelector('.low-resolution')!;
  const ctx = canvas.getContext('2d')!;

  const minSide = Math.min(source.width, source.height);
  // Crop state in source pixels: centre and side length. Turning the image leaves them unchanged.
  let cx = initial.x + initial.size / 2;
  let cy = initial.y + initial.size / 2;
  let size = initial.size;
  let turns = initial.turns;

  let cssSize = 0;
  const geometry = () => {
    const pad = cssSize * PAD_RATIO;
    const frame = cssSize - 2 * pad;
    return { pad, frame, k: frame / size }; // k: CSS px per source px
  };

  const clamp = () => {
    size = Math.min(minSide, Math.max(minSide / MAX_ZOOM, size));
    const h = size / 2;
    cx = Math.min(source.width - h, Math.max(h, cx));
    cy = Math.min(source.height - h, Math.max(h, cy));
  };

  const draw = () => {
    const dpr = window.devicePixelRatio || 1;
    const { pad, frame, k } = geometry();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#222';
    ctx.fillRect(0, 0, cssSize, cssSize);
    ctx.imageSmoothingQuality = 'high';
    ctx.save();
    ctx.translate(cssSize / 2, cssSize / 2);
    turnContext(ctx, turns);
    ctx.drawImage(source, -cx * k, -cy * k, source.width * k, source.height * k);
    ctx.restore();

    // Dim everything outside the frame.
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.rect(0, 0, cssSize, cssSize);
    ctx.rect(pad, pad, frame, frame);
    ctx.fill('evenodd');

    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.strokeRect(pad, pad, frame, frame);
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad + frame / 2, pad);
    ctx.lineTo(pad + frame / 2, pad + frame);
    ctx.moveTo(pad, pad + frame / 2);
    ctx.lineTo(pad + frame, pad + frame / 2);
    ctx.stroke();
    ctx.setLineDash([]);

    slider.value = String(minSide / size);
    const text = isLowResolution({ x: 0, y: 0, size, turns }) ? t('lowResolutionHint') : '';
    if (warning.textContent !== text) warning.textContent = text;
  };

  const resize = () => {
    const avail = Math.min(window.innerWidth * 0.86, window.innerHeight * 0.62, 560);
    cssSize = Math.max(200, Math.floor(avail));
    const dpr = window.devicePixelRatio || 1;
    canvas.style.width = canvas.style.height = `${cssSize}px`;
    canvas.width = canvas.height = Math.round(cssSize * dpr);
    draw();
  };

  /** Zoom to a new crop size, keeping the source point under (px, py) (CSS px in canvas) fixed. */
  const zoomTo = (newSize: number, px = cssSize / 2, py = cssSize / 2) => {
    const { k } = geometry();
    const d = turnVector((px - cssSize / 2) / k, (py - cssSize / 2) / k, -turns);
    const sx = cx + d.x;
    const sy = cy + d.y;
    const ratio = newSize / size;
    cx = sx + (cx - sx) * ratio;
    cy = sy + (cy - sy) * ratio;
    size = newSize;
    clamp();
    draw();
  };

  // Pointer handling: one pointer pans, two pointers pinch-zoom.
  const pointers = new Map<number, { x: number; y: number }>();
  let pinchStart: { dist: number; size: number } | null = null;
  const local = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const pinchInfo = () => {
    const [a, b] = [...pointers.values()];
    return { dist: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  };

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, local(e));
    if (pointers.size === 2) pinchStart = { dist: pinchInfo().dist, size };
  });
  canvas.addEventListener('pointermove', (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const p = local(e);
    pointers.set(e.pointerId, p);
    if (pointers.size === 1) {
      const { k } = geometry();
      const d = turnVector((p.x - prev.x) / k, (p.y - prev.y) / k, -turns);
      cx -= d.x;
      cy -= d.y;
      clamp();
      draw();
    } else if (pointers.size === 2 && pinchStart) {
      const { dist, mid } = pinchInfo();
      if (dist > 0) zoomTo((pinchStart.size * pinchStart.dist) / dist, mid.x, mid.y);
    }
  });
  const release = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinchStart = null;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const p = { x: e.offsetX, y: e.offsetY };
      zoomTo(size * Math.exp(e.deltaY * 0.0015), p.x, p.y);
    },
    { passive: false },
  );
  slider.addEventListener('input', () => zoomTo(minSide / Number(slider.value)));

  dialog.querySelector('[data-act=rotate]')!.addEventListener('click', () => {
    turns = ((turns + 1) % 4) as Turns;
    draw();
  });

  clamp();
  window.addEventListener('resize', resize);
  dialog.showModal();
  resize();

  return new Promise((resolve) => {
    const close = (result: CropRect | null) => {
      window.removeEventListener('resize', resize);
      dialog.close();
      dialog.remove();
      resolve(result);
    };
    dialog.querySelector('[data-act=cancel]')!.addEventListener('click', () => close(null));
    dialog.querySelector('[data-act=apply]')!.addEventListener('click', () =>
      close({ x: cx - size / 2, y: cy - size / 2, size, turns }),
    );
    dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      close(null);
    });
  });
}
