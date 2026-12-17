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

/** Split a rendered square into its four quarters, encoded as JPEG. */
export async function quartersAsJpeg(rendered: HTMLCanvasElement): Promise<QuarterImages> {
  const entries = await Promise.all(
    QUARTERS.map(async (q): Promise<[Quarter, Uint8Array]> => {
      const r = quarterRect(q, rendered.width);
      const size = Math.round(r.size);
      const c = document.createElement('canvas');
      c.width = c.height = size;
      c.getContext('2d')!.drawImage(rendered, Math.round(r.x), Math.round(r.y), size, size, 0, 0, size, size);
      return [q, await toJpeg(c)];
    }),
  );
  return Object.fromEntries(entries) as QuarterImages;
}
