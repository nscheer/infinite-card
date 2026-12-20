import { t } from './i18n';
import { isLowResolution, turnContext, turnVector, type Background, type CropRect, type Design, type Turns } from './images';
import { contrastColor, drawText, familyOf, FONTS, MAX_SIZE, MIN_SIZE, snap, textBox, type CardText } from './text';

const MAX_ZOOM = 8;
/** Offered for plain cards; any other colour can be picked as well. */
export const COLORS = [
  '#ffffff', '#fbf1dc', '#f7d060', '#f08a4b', '#c8373f', '#f2a7bb',
  '#7a5195', '#2f5d9b', '#a9d3ea', '#4f9d69', '#1f4d3a', '#222222',
] as const;
const PAD_RATIO = 0.08; // space around the crop frame, as a fraction of the canvas

/** A row of colour buttons, followed by a free choice. */
function colorPicker(label: string, initial: string, onChange: (color: string) => void): HTMLElement {
  const row = document.createElement('div');
  row.className = 'colors';
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', label);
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
 * beneath it; a plain card gets its colour. Both can have a text, which is dragged into place.
 * Resolves with the result, or null when cancelled.
 */
export function openEditor(initial: Design): Promise<Design | null> {
  const { background } = initial;
  const photo = background.kind === 'photo' ? background : null;
  let color = background.kind === 'color' ? background.color : '#ffffff';
  // A new text stands out from a plain colour by itself; on photos it gets white letters and a halo.
  const text: CardText = initial.text
    ? { ...initial.text }
    : { text: '', font: 'plain', size: 0.12, color: photo ? '#ffffff' : contrastColor(color), halo: !!photo, x: 0.5, y: 0.5 };
  let textColorChosen = !!initial.text;

  const dialog = document.createElement('dialog');
  dialog.className = 'crop-dialog';
  dialog.innerHTML = `
    <h2>${t(photo ? 'editTitle' : 'colorTitle')}</h2>
    <p class="hint">${t(photo ? 'cropHint' : 'colorHint')}</p>
    <div class="editor-body">
    <canvas class="crop-canvas"></canvas>
    <div class="editor-tools">
    <div class="photo-tools">
      <div class="crop-tools">
        <label class="zoom">${t('zoom')} <input type="range" min="1" max="${MAX_ZOOM}" step="0.01" /></label>
        <button type="button" class="secondary" data-act="rotate" title="${t('rotate')}" aria-label="${t('rotate')}">↻ 90°</button>
      </div>
      <p class="low-resolution" role="status"></p>
    </div>
    <div class="text-tools">
      <label>${t('text')} <textarea rows="2" maxlength="400" placeholder="${t('textPlaceholder')}"></textarea></label>
      <div class="text-style" hidden>
        <div class="fonts" role="group" aria-label="${t('font')}">
          ${FONTS.map((f) => `<button type="button" data-font="${f}" style="font-family: ${familyOf(f)}">${t(`font_${f}`)}</button>`).join('')}
        </div>
        <label class="zoom">${t('textSize')} <input type="range" class="text-size" min="${MIN_SIZE}" max="${MAX_SIZE}" step="0.005" /></label>
        <label class="halo"><input type="checkbox" /> ${t('textHalo')}</label>
      </div>
    </div>
    </div>
    </div>
    <div class="dialog-actions">
      <button type="button" class="secondary" data-act="cancel">${t('cancel')}</button>
      <button type="button" class="primary" data-act="apply">${t('apply')}</button>
    </div>`;
  document.body.appendChild(dialog);

  const canvas = dialog.querySelector('canvas')!;
  const slider = dialog.querySelector<HTMLInputElement>('.photo-tools input[type=range]')!;
  const warning = dialog.querySelector('.low-resolution')!;
  const ctx = canvas.getContext('2d')!;

  if (!photo) {
    dialog.querySelector('.photo-tools')!.replaceWith(
      colorPicker(t('backgroundColor'), color, (next) => {
        color = next;
        if (!textColorChosen) {
          text.color = contrastColor(color);
          textColors.replaceWith((textColors = newTextColors()));
        }
        draw();
      }),
    );
  }

  const textarea = dialog.querySelector('textarea')!;
  const textStyle = dialog.querySelector<HTMLElement>('.text-style')!;
  const textSize = dialog.querySelector<HTMLInputElement>('.text-size')!;
  const halo = dialog.querySelector<HTMLInputElement>('.halo input')!;
  const fontButtons = [...dialog.querySelectorAll<HTMLButtonElement>('[data-font]')];
  const hasText = () => text.text.trim() !== '';
  const newTextColors = () =>
    colorPicker(t('textColor'), text.color, (next) => {
      text.color = next;
      textColorChosen = true;
      draw();
    });
  let textColors = newTextColors();
  textSize.parentElement!.after(textColors);
  const showTextTools = () => {
    textStyle.hidden = !hasText();
    for (const b of fontButtons) b.setAttribute('aria-pressed', String(b.dataset.font === text.font));
  };
  textarea.value = text.text;
  textSize.value = String(text.size);
  halo.checked = text.halo;
  showTextTools();
  textarea.addEventListener('input', () => {
    text.text = textarea.value;
    showTextTools();
    draw();
  });
  textSize.addEventListener('input', () => {
    text.size = Number(textSize.value);
    draw();
  });
  halo.addEventListener('change', () => {
    text.halo = halo.checked;
    draw();
  });
  for (const b of fontButtons) {
    b.addEventListener('click', () => {
      text.font = b.dataset.font as CardText['font'];
      showTextTools();
      draw();
    });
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

    if (hasText()) {
      ctx.save();
      ctx.translate(pad, pad);
      const box = drawText(ctx, text, frame);
      // A thin frame shows that the text can be dragged.
      ctx.strokeStyle = text.color;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 1;
      const [w, h] = [box.width * frame + 12, box.height * frame + 4];
      ctx.strokeRect(box.x * frame - w / 2, box.y * frame - h / 2, w, h);
      ctx.restore();
    }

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
    const hint = isLowResolution(result) ? t('lowResolutionHint') : '';
    if (warning.textContent !== hint) warning.textContent = hint;
  };

  const resize = () => {
    // On wide screens the tools are next to the image (see .editor-body), else below it.
    const avail = matchMedia('(min-width: 820px)').matches
      ? Math.min(window.innerWidth * 0.5, window.innerHeight * 0.68, 560)
      : Math.min(window.innerWidth * 0.84, window.innerHeight * 0.5, 560);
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
  /** While the text is dragged: the pointer, and where it holds the text. */
  let textDrag: { id: number; dx: number; dy: number } | null = null;
  const inSquare = (p: { x: number; y: number }) => {
    const { pad, frame } = geometry();
    return { x: (p.x - pad) / frame, y: (p.y - pad) / frame };
  };
  /** Where a point holds the text, or null if it is not on the text. */
  const grabText = (p: { x: number; y: number }) => {
    if (!hasText()) return null;
    const box = textBox(ctx, text);
    const q = inSquare(p);
    const [dx, dy] = [box.x - q.x, box.y - q.y];
    const margin = 0.03; // easier to hit with a finger
    return Math.abs(dx) < box.width / 2 + margin && Math.abs(dy) < box.height / 2 + margin ? { dx, dy } : null;
  };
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
    if (textDrag) return;
    const grab = pointers.size === 0 ? grabText(local(e)) : null;
    if (grab) {
      textDrag = { id: e.pointerId, ...grab };
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    if (!photo) return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, local(e));
    if (pointers.size === 2) pinchStart = { dist: pinchInfo().dist, size };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (textDrag?.id === e.pointerId) {
      const q = inSquare(local(e));
      text.x = snap(q.x + textDrag.dx);
      text.y = snap(q.y + textDrag.dy);
      draw();
      return;
    }
    if (pointers.size === 0) canvas.style.cursor = grabText(local(e)) ? 'grab' : photo ? 'move' : 'default';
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
    if (textDrag?.id === e.pointerId) textDrag = null;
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
    const close = (result: Design | null) => {
      window.removeEventListener('resize', resize);
      dialog.close();
      dialog.remove();
      resolve(result);
    };
    dialog.querySelector('[data-act=cancel]')!.addEventListener('click', () => close(null));
    dialog.querySelector('[data-act=apply]')!.addEventListener('click', () =>
      close({ background: current(), text: hasText() ? text : null }),
    );
    dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      close(null);
    });
  });
}
