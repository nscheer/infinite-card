import { BLEED_MM, CELL_MM } from './geometry';
import { QUARTERS, quarterRect, type Quarter } from './layout';
import type { QuarterImages } from './pdf';
import { drawText, type CardText } from './text';

/** Quarter turns clockwise. */
export type Turns = 0 | 1 | 2 | 3;

/** A square region of the source image, in source pixels, and how far to turn it. */
export interface CropRect {
  x: number;
  y: number;
  size: number;
  turns: Turns;
}

/** What fills the square: a section of a photo, or a plain colour (#rrggbb). */
export type Background = { kind: 'photo'; source: ImageBitmap; crop: CropRect } | { kind: 'color'; color: string };

/** What the user edits: the background and the text on it. */
export interface Design {
  background: Background;
  text: CardText | null;
}

export interface SlotImage extends Design {
  name: string;
  /** The finished square, rendered at print resolution. */
  rendered: HTMLCanvasElement;
}

/** Each input image covers 2x2 cells of 45 mm, i.e. 90 mm. 90 mm at 300 dpi ≈ 1063 px. */
export const RENDER_SIZE = 1064;
/** Below 150 dpi (half of that) a print looks visibly blurry, so the app warns. */
export const MIN_SHARP_SIZE = RENDER_SIZE / 2;
const JPEG_QUALITY = 0.92;

/**
 * Images are kept in memory with at most this many pixels (about 3000 x 2300, 28 MB).
 * Full-size phone photos take 100-200 MB each, too much for a page on a phone.
 * Limiting the area rather than the long side keeps panoramas sharp enough to print.
 */
export const MAX_SOURCE_PIXELS = 7_000_000;

/** The size to keep an image at: unchanged if small enough, else scaled down to the limit. */
export function sourceSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, Math.sqrt(MAX_SOURCE_PIXELS / (width * height)));
  if (scale === 1) return { width, height };
  return { width: Math.max(1, Math.floor(width * scale)), height: Math.max(1, Math.floor(height * scale)) };
}

/** Decode an image, scaled down if it is very large. Call close() on the result when done. */
export async function loadImage(file: Blob): Promise<ImageBitmap> {
  const full = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const { width, height } = sourceSize(full.width, full.height);
  if (width === full.width && height === full.height) return full;
  const canvas = document.createElement('canvas');
  try {
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(full, 0, 0, width, height);
    full.close();
    return await createImageBitmap(canvas);
  } finally {
    full.close();
    canvas.width = canvas.height = 0; // frees the canvas memory right away in Safari
  }
}

export function isSquare(img: ImageBitmap): boolean {
  return img.width === img.height;
}

/** Whether the chosen section of a photo has too few pixels to print sharply. */
export function isLowResolution(background: Background): boolean {
  return background.kind === 'photo' && Math.round(background.crop.size) < MIN_SHARP_SIZE;
}

/** Turn a vector clockwise (y points down); negative turns go back. */
export function turnVector(x: number, y: number, turns: number): { x: number; y: number } {
  switch (((turns % 4) + 4) % 4) {
    case 1:
      return { x: -y, y: x };
    case 2:
      return { x: -x, y: -y };
    case 3:
      return { x: y, y: -x };
    default:
      return { x, y };
  }
}

/** Turn everything drawn from now on clockwise around the current origin. */
export function turnContext(ctx: CanvasRenderingContext2D, turns: Turns): void {
  const right = turnVector(1, 0, turns);
  const down = turnVector(0, 1, turns);
  ctx.transform(right.x, right.y, down.x, down.y, 0, 0);
}

export function centeredCrop(img: ImageBitmap): CropRect {
  const size = Math.min(img.width, img.height);
  return { x: (img.width - size) / 2, y: (img.height - size) / 2, size, turns: 0 };
}

/** Free the memory of a photo that is no longer needed. */
export function closeBackground(background: Background | undefined): void {
  if (background?.kind === 'photo') background.source.close();
}

export function renderDesign({ background, text }: Design): HTMLCanvasElement {
  // Small photos stay small, unless there is text, which is always drawn sharply.
  const pixels = background.kind === 'photo' && !text ? Math.min(RENDER_SIZE, background.crop.size) : RENDER_SIZE;
  const out = Math.max(2, 2 * Math.round(pixels / 2)); // even, so quarters split cleanly
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = out;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = background.kind === 'color' ? background.color : '#fff'; // transparent images print on white
  ctx.fillRect(0, 0, out, out);
  if (background.kind === 'photo') {
    const { source, crop } = background;
    ctx.save();
    ctx.imageSmoothingQuality = 'high';
    ctx.translate(out / 2, out / 2);
    turnContext(ctx, crop.turns);
    ctx.drawImage(source, crop.x, crop.y, crop.size, crop.size, -out / 2, -out / 2, out, out);
    ctx.restore();
  }
  if (text) drawText(ctx, text, out);
  return canvas;
}

function toJpeg(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? blob.arrayBuffer().then((b) => resolve(new Uint8Array(b)), reject) : reject(new Error('toBlob failed'))),
      'image/jpeg',
      JPEG_QUALITY,
    );
  });
}

/**
 * The image surrounded on every side by a mirror image of its own edge, p pixels wide.
 * Mirroring keeps the transition at a cut invisible where the picture has no more content.
 */
function mirrorPad(image: HTMLCanvasElement, p: number): HTMLCanvasElement {
  const s = image.width;
  const c = document.createElement('canvas');
  c.width = c.height = s + 2 * p;
  const ctx = c.getContext('2d')!;
  for (const dx of [-1, 0, 1]) {
    for (const dy of [-1, 0, 1]) {
      // Mirror across the quarter's left/right (top/bottom) edge for dx (dy) = ∓1.
      const tx = dx === 0 ? 0 : dx < 0 ? 2 * p : 2 * (p + s);
      const ty = dy === 0 ? 0 : dy < 0 ? 2 * p : 2 * (p + s);
      ctx.setTransform(dx === 0 ? 1 : -1, 0, 0, dy === 0 ? 1 : -1, tx, ty);
      ctx.drawImage(image, p, p);
    }
  }
  return c;
}

/**
 * Split a rendered square into its four quarters with bleed, encoded as JPEG.
 * Each quarter is cut from the padded image with BLEED_MM extra on every side, so the
 * bleed is the real continuation of the picture towards the other quarters, and a
 * mirror image only beyond the picture's outer border.
 */
export async function quartersAsJpeg(rendered: HTMLCanvasElement): Promise<QuarterImages> {
  const half = rendered.width / 2;
  const p = Math.max(1, Math.round((half * BLEED_MM) / CELL_MM));
  const padded = mirrorPad(rendered, p);
  const entries = await Promise.all(
    QUARTERS.map(async (q): Promise<[Quarter, Uint8Array]> => {
      const r = quarterRect(q, rendered.width);
      const size = Math.round(r.size) + 2 * p;
      const c = document.createElement('canvas');
      c.width = c.height = size;
      // In the padded image, the quarter starts at (r.x + p, r.y + p); take p more on each side.
      c.getContext('2d')!.drawImage(padded, Math.round(r.x), Math.round(r.y), size, size, 0, 0, size, size);
      return [q, await toJpeg(c)];
    }),
  );
  return Object.fromEntries(entries) as QuarterImages;
}
