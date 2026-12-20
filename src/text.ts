/** Text on an image: where its lines go, and how it is drawn. Lengths are fractions of the square's side. */
import { wrapText } from './glue';

export const FONTS = ['plain', 'elegant', 'script'] as const;
export type Font = (typeof FONTS)[number];

export interface CardText {
  text: string;
  font: Font;
  /** Font size; made smaller if the text would not fit. */
  size: number;
  /** #rrggbb */
  color: string;
  /** A soft glow in a contrasting colour, to keep the text readable on photos. */
  halo: boolean;
  /** Middle of the text; moved if the text would leave the square. */
  x: number;
  y: number;
}

export const MIN_SIZE = 0.04;
export const MAX_SIZE = 0.3;
/** Kept free along the edges, because the outer border may be lost when cutting. */
const EDGE = 0.04;
const LINE_HEIGHT = 1.2;
const BASELINE = 0.88; // within a line
const SNAP = 0.02;

export const familyOf = (font: Font) => `card-${font}`;
const fontSpec = (font: Font, px: number) => `700 ${px}px ${familyOf(font)}, system-ui, sans-serif`;

export interface TextBox {
  lines: string[];
  size: number;
  /** Middle, width and height of the block. */
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Break the text into lines and fit it into the square. `measure` returns a line's width. */
export function layoutText(text: CardText, measure: (line: string, size: number) => number): TextBox {
  const room = 1 - 2 * EDGE;
  const paragraphs = text.text.trimEnd().split('\n');
  let size = text.size;
  for (;;) {
    const lines = paragraphs.flatMap((p) => (p.trim() ? wrapText(p, room, size, measure) : ['']));
    const width = Math.max(...lines.map((l) => measure(l, size)));
    const height = lines.length * size * LINE_HEIGHT;
    if ((width <= room && height <= room) || size < 0.01) {
      const inside = (middle: number, length: number) =>
        Math.min(1 - EDGE - length / 2, Math.max(EDGE + length / 2, middle));
      return { lines, size, width, height, x: inside(text.x, width), y: inside(text.y, height) };
    }
    size *= 0.96;
  }
}

/** Snap a position to the middle of the square when it is close. */
export function snap(position: number): number {
  return Math.abs(position - 0.5) < SNAP ? 0.5 : position;
}

/** Black or white, whichever stands out more from a colour (#rrggbb). */
export function contrastColor(color: string): '#000000' | '#ffffff' {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#000000' : '#ffffff';
}

export function textBox(ctx: CanvasRenderingContext2D, text: CardText): TextBox {
  const unit = 1000; // measured large, to avoid rounding
  ctx.save();
  const box = layoutText(text, (line, size) => {
    ctx.font = fontSpec(text.font, size * unit);
    return ctx.measureText(line).width / unit;
  });
  ctx.restore();
  return box;
}

/** Draw the text into a square of the given side, with its corner at the current origin. */
export function drawText(ctx: CanvasRenderingContext2D, text: CardText, side: number): TextBox {
  const box = textBox(ctx, text);
  ctx.save();
  ctx.font = fontSpec(text.font, box.size * side);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = text.color;
  const drawLines = () =>
    box.lines.forEach((line, i) => {
      const y = box.y - box.height / 2 + (i + BASELINE) * box.size * LINE_HEIGHT;
      ctx.fillText(line, box.x * side, y * side);
    });
  if (text.halo) {
    ctx.shadowColor = `${contrastColor(text.color)}b0`;
    // Shadows ignore the canvas transform, so scale them here.
    ctx.shadowBlur = box.size * side * 0.22 * ctx.getTransform().a;
    drawLines();
    drawLines();
    ctx.shadowColor = 'transparent';
  }
  drawLines();
  ctx.restore();
  return box;
}
