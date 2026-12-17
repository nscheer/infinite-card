import { BLEED_MM, CELL_MM } from './geometry';
import { QUARTERS, quarterRect, type Quarter } from './layout';
import type { QuarterImages } from './pdf';

/** A square region of the source image, in source pixels. */
export interface CropRect {
  x: number;
  y: number;
  size: number;
}

export interface SlotImage {
  name: string;
  source: ImageBitmap;
  crop: CropRect;
  /** The cropped square, rendered at print resolution. */
  rendered: HTMLCanvasElement;
}

/** Each input image covers 2x2 cells of 45 mm, i.e. 90 mm. 90 mm at 300 dpi ≈ 1063 px. */
export const RENDER_SIZE = 1064;
const JPEG_QUALITY = 0.92;

export async function loadImage(file: Blob): Promise<ImageBitmap> {
  return createImageBitmap(file, { imageOrientation: 'from-image' });
}

export function isSquare(img: ImageBitmap): boolean {
  return img.width === img.height;
}

export function centeredCrop(img: ImageBitmap): CropRect {
  const size = Math.min(img.width, img.height);
  return { x: (img.width - size) / 2, y: (img.height - size) / 2, size };
}

export function renderCrop(source: ImageBitmap, crop: CropRect): HTMLCanvasElement {
  const out = Math.max(2, 2 * Math.round(Math.min(RENDER_SIZE, crop.size) / 2)); // even, so quarters split cleanly
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = out;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff'; // transparent images print on white
  ctx.fillRect(0, 0, out, out);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, crop.x, crop.y, crop.size, crop.size, 0, 0, out, out);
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
