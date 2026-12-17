/**
 * Small vector icons, defined as SVG path data on a 24x24 canvas.
 * Used both by the canvas preview (Path2D) and the PDF (pdf-lib drawSvgPath),
 * so they look identical everywhere.
 */

export interface IconPart {
  d: string;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
}

export type Icon = readonly IconPart[];

export const ICON_SIZE = 24;
/** Colour of icons, instructions and fold guides: pure black, so laser printers print it sharply. */
export const INK = '#000000';

export const SCISSORS: Icon = [
  { d: 'M4.5 18.5 A3 3 0 1 0 10.5 18.5 A3 3 0 1 0 4.5 18.5 Z', stroke: INK, strokeWidth: 1.6 },
  { d: 'M13.5 18.5 A3 3 0 1 0 19.5 18.5 A3 3 0 1 0 13.5 18.5 Z', stroke: INK, strokeWidth: 1.6 },
  { d: 'M9 16.3 L15.6 2 L17 2.8 L10.9 16.9 Z', fill: INK },
  { d: 'M15 16.3 L8.4 2 L7 2.8 L13.1 16.9 Z', fill: INK },
  { d: 'M11.1 12.1 A0.9 0.9 0 1 0 12.9 12.1 A0.9 0.9 0 1 0 11.1 12.1 Z', fill: '#ffffff' },
];

export const GLUE: Icon = [
  { d: 'M7.5 10 H16.5 Q17.5 10 17.5 11 V21 Q17.5 22 16.5 22 H7.5 Q6.5 22 6.5 21 V11 Q6.5 10 7.5 10 Z', fill: INK },
  { d: 'M8.5 10 L10.5 6.5 H13.5 L15.5 10 Z', fill: INK },
  { d: 'M11 6.5 L12 2 L13 6.5 Z', fill: INK },
  { d: 'M8.5 13 H15.5 V19 H8.5 Z', fill: '#ffffff' },
  { d: 'M19 2.5 C19 2.5 21 5 21 6.2 A2 2 0 0 1 17 6.2 C17 5 19 2.5 19 2.5 Z', fill: INK },
];

/** Draw an icon on a 2D canvas, centred in the given square. */
export function drawIconCanvas(ctx: CanvasRenderingContext2D, icon: Icon, x: number, y: number, size: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / ICON_SIZE, size / ICON_SIZE);
  for (const part of icon) {
    const path = new Path2D(part.d);
    if (part.fill) {
      ctx.fillStyle = part.fill;
      ctx.fill(path);
    }
    if (part.stroke) {
      ctx.strokeStyle = part.stroke;
      ctx.lineWidth = part.strokeWidth ?? 1;
      ctx.stroke(path);
    }
  }
  ctx.restore();
}

/** Arrow pointing to the corner of the image a quarter comes from (↖ ↗ ↙ ↘). */
export function quarterArrow(quarter: 'tl' | 'tr' | 'bl' | 'br', color: string): Icon {
  // ↖ as a polygon; the other directions are mirror images.
  const points = [[3, 3], [13, 3], [9.8, 6.2], [21, 17.4], [17.4, 21], [6.2, 9.8], [3, 13]];
  const fx = quarter === 'tr' || quarter === 'br';
  const fy = quarter === 'bl' || quarter === 'br';
  const d = points
    .map(([x, y], i) => `${i ? 'L' : 'M'}${fx ? ICON_SIZE - x : x} ${fy ? ICON_SIZE - y : y}`)
    .join(' ') + ' Z';
  return [{ d, fill: color }];
}
