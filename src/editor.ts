import { t } from './i18n';
import { isLowResolution, turnContext, turnVector, type Background, type CropRect, type Turns } from './images';

const MAX_ZOOM = 8;
/** Offered for plain cards; any other colour can be picked as well. */
export const COLORS = [
  '#ffffff', '#fbf1dc', '#f7d060', '#f08a4b', '#c8373f', '#f2a7bb',
  '#7a5195', '#2f5d9b', '#a9d3ea', '#4f9d69', '#1f4d3a', '#222222',
] as const;
const PAD_RATIO = 0.08; // space around the crop frame, as a fraction of the canvas

/** A row of colour buttons, followed by a free choice. */
function colorPicker(initial: string, onChange: (color: string) => void): HTMLElement {
  const row = document.createElement('div');
  row.className = 'colors';
  const free = document.createElement('input');
  free.type = 'color';
  free.title = t('otherColor');
  free.setAttribute('aria-label', t('otherColor'));
  const buttons = COLORS.map((color) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'color';
    b.style.backgroundColor = color;
    b.title = color;
    b.setAttribute('aria-label', color);
    b.addEventListener('click', () => choose(color));
    return b;
  });
  const show = (color: string) => {
    free.value = color;
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(COLORS[i] === color)));
    free.classList.toggle('chosen', !COLORS.some((c) => c === color));
  };
  const choose = (color: string) => {
    show(color);
    onChange(color);
  };
  free.addEventListener('input', () => choose(free.value));
  show(initial);
  row.append(...buttons, free);
  return row;
}

/**
 * Modal editor for one image: a fixed square frame. A photo is panned, zoomed and turned
 * beneath it; a plain card gets its colour. Resolves with the result, or null when cancelled.
 */
export function openEditor(initial: Background): Promise<Background | null> {
  const photo = initial.kind === 'photo' ? initial : null;
  let color = initial.kind === 'color' ? initial.color : '#ffffff';

  const dialog = document.createElement('dialog');
  dialog.className = 'crop-dialog';
  dialog.innerHTML = `
    <h2>${t(photo ? 'cropTitle' : 'colorTitle')}</h2>
    <p class="hint">${t(photo ? 'cropHint' : 'colorHint')}</p>
    <canvas class="crop-canvas"></canvas>
    <div class="photo-tools">
      <div class="crop-tools">
        <label class="zoom">${t('zoom')} <input type="range" min="1" max="${MAX_ZOOM}" step="0.01" /></label>
        <button type="button" class="secondary" data-act="rotate" title="${t('rotate')}" aria-label="${t('rotate')}">↻ 90°</button>
      </div>
      <p class="low-resolution" role="status"></p>
    </div>
    <div class="dialog-actions">
      <button type="button" class="secondary" data-act="cancel">${t('cancel')}</button>
      <button type="button" class="primary" data-act="apply">${t('apply')}</button>
    </div>`;
  document.body.appendChild(dialog);

  const canvas = dialog.querySelector('canvas')!;
  const slider = dialog.querySelector<HTMLInputElement>('input[type=range]')!;
  const warning = dialog.querySelector('.low-resolution')!;
  const ctx = canvas.getContext('2d')!;

  if (!photo) {
    dialog.querySelector('.photo-tools')!.replaceWith(
      colorPicker(color, (next) => {
        color = next;
        draw();
      }),
    );
  }

  // Without a photo, the crop is never used; any square will do.
  const source = photo?.source ?? { width: 1, height: 1 };
  const start: CropRect = photo?.crop ?? { x: 0, y: 0, size: 1, turns: 0 };
  const minSide = Math.min(source.width, source.height);
  // Crop state in source pixels: centre and side length. Turning the image leaves them unchanged.
  let cx = start.x + start.size / 2;
  let cy = start.y + start.size / 2;
  let size = start.size;
  let turns = start.turns;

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

  const current = (): Background =>
    photo
      ? { ...photo, crop: { x: cx - size / 2, y: cy - size / 2, size, turns } }
      : { kind: 'color', color };

  const draw = () => {
    const dpr = window.devicePixelRatio || 1;
    const { pad, frame, k } = geometry();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#222';
    ctx.fillRect(0, 0, cssSize, cssSize);
    if (photo) {
      ctx.imageSmoothingQuality = 'high';
      ctx.save();
      ctx.translate(cssSize / 2, cssSize / 2);
      turnContext(ctx, turns);
      ctx.drawImage(photo.source, -cx * k, -cy * k, source.width * k, source.height * k);
      ctx.restore();
    } else {
      ctx.fillStyle = color;
      ctx.fillRect(pad, pad, frame, frame);
    }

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
    // Dark dashes between the white ones, to be visible on light images too.
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineDashOffset = 6;
    ctx.setLineDash([5, 6]);
    ctx.stroke();
    ctx.lineDashOffset = 0;
    ctx.setLineDash([]);

    const result = current();
    slider.value = String(minSide / size);
    const text = isLowResolution(result) ? t('lowResolutionHint') : '';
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
    if (!photo) return;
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
      if (!photo) return;
      e.preventDefault();
      const p = { x: e.offsetX, y: e.offsetY };
      zoomTo(size * Math.exp(e.deltaY * 0.0015), p.x, p.y);
    },
    { passive: false },
  );
  slider.addEventListener('input', () => zoomTo(minSide / Number(slider.value)));

  dialog.querySelector('[data-act=rotate]')?.addEventListener('click', () => {
    turns = ((turns + 1) % 4) as Turns;
    draw();
  });

  clamp();
  window.addEventListener('resize', resize);
  dialog.showModal();
  resize();

  return new Promise((resolve) => {
    const close = (result: Background | null) => {
      window.removeEventListener('resize', resize);
      dialog.close();
      dialog.remove();
      resolve(result);
    };
    dialog.querySelector('[data-act=cancel]')!.addEventListener('click', () => close(null));
    dialog.querySelector('[data-act=apply]')!.addEventListener('click', () => close(current()));
    dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      close(null);
    });
  });
}
