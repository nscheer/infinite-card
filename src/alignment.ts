/**
 * Duplex alignment: reading scales in the centre area (which is cut away anyway)
 * and the offset that moves the back page to compensate for the printer.
 *
 * The front carries two millimetre scales; the back carries one line per scale at
 * the matching zero position. Held against the light, the back lines show through
 * and the user reads the offset directly from the front scales:
 * - horizontal scale: positive = back line appears right of 0
 * - vertical scale:   positive = back line appears below 0
 *
 * All coordinates are page millimetres, x to the right and y downwards, as seen
 * on the side the mark is printed on.
 */
import { CELL_MM, MARGIN_MM, PAGE_MM } from './geometry';
import { CUT_AREA, type Side } from './layout';

export const MAX_OFFSET_MM = 5;
const SCALE_STEP_MM = 0.5;

/** Offset as read on the front scales, in mm. */
export interface BackOffset {
  h: number;
  v: number;
}

export const NO_OFFSET: BackOffset = { h: 0, v: 0 };

/** Limit to ±MAX_OFFSET_MM, round to 0.1 mm, and treat invalid input as 0. */
export function clampOffset(o: BackOffset): BackOffset {
  const clamp = (n: number) =>
    Number.isFinite(n) ? Math.round(Math.min(MAX_OFFSET_MM, Math.max(-MAX_OFFSET_MM, n)) * 10) / 10 : 0;
  return { h: clamp(o.h), v: clamp(o.v) };
}

/**
 * How far to move the back page content, in back-page coordinates, to cancel the
 * offset read on the front. The back is seen mirrored from the front, so a back line
 * that appears h mm too far right must move h mm to the right on the back page;
 * vertically nothing is mirrored, so it moves v mm up.
 */
export function backShift(o: BackOffset): { dx: number; dy: number } {
  const c = clampOffset(o);
  return { dx: c.h, dy: -c.v };
}

export type Mark =
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number; width: number }
  | { kind: 'text'; x: number; y: number; text: string; size: number; align: 'center' | 'left' };

/** Zero points of the scales on the front, in the lower part of the centre area. */
const areaBottom = MARGIN_MM + (CUT_AREA.row + CUT_AREA.size) * CELL_MM;
export const SCALE_Y = areaBottom - 12;
export const H_SCALE_X = PAGE_MM / 2 - 15;
export const V_SCALE_X = PAGE_MM / 2 + 15;

const TICK_WIDTH = 0.12;
const MARKER_WIDTH = 0.3;
const LABEL_SIZE = 1.6;

const tickLength = (step: number) => (step % 10 === 0 ? 2.2 : step % 2 === 0 ? 1.5 : 0.8);
const label = (n: number) => (n > 0 ? `+${n}` : String(n));

function frontScales(): Mark[] {
  const marks: Mark[] = [];
  const steps = MAX_OFFSET_MM / SCALE_STEP_MM;

  // Horizontal scale: ticks above a horizontal base line, labels below.
  const y = SCALE_Y;
  marks.push({ kind: 'line', x1: H_SCALE_X - MAX_OFFSET_MM, y1: y, x2: H_SCALE_X + MAX_OFFSET_MM, y2: y, width: TICK_WIDTH });
  for (let i = -steps; i <= steps; i++) {
    const x = H_SCALE_X + i * SCALE_STEP_MM;
    marks.push({ kind: 'line', x1: x, y1: y - tickLength(i), x2: x, y2: y, width: TICK_WIDTH });
  }
  for (const n of [-MAX_OFFSET_MM, 0, MAX_OFFSET_MM]) {
    marks.push({ kind: 'text', x: H_SCALE_X + n, y: y + 2.4, text: label(n), size: LABEL_SIZE, align: 'center' });
  }

  // Vertical scale: ticks left of a vertical base line, labels right.
  const x = V_SCALE_X;
  marks.push({ kind: 'line', x1: x, y1: SCALE_Y - MAX_OFFSET_MM, x2: x, y2: SCALE_Y + MAX_OFFSET_MM, width: TICK_WIDTH });
  for (let i = -steps; i <= steps; i++) {
    const ty = SCALE_Y + i * SCALE_STEP_MM;
    marks.push({ kind: 'line', x1: x - tickLength(i), y1: ty, x2: x, y2: ty, width: TICK_WIDTH });
  }
  for (const n of [-MAX_OFFSET_MM, 0, MAX_OFFSET_MM]) {
    marks.push({ kind: 'text', x: x + 0.8, y: SCALE_Y + n + LABEL_SIZE * 0.36, text: label(n), size: LABEL_SIZE, align: 'left' });
  }
  return marks;
}

function backMarkers(): Mark[] {
  // Each line sits exactly behind the zero tick of its scale (mirrored horizontally).
  const hx = PAGE_MM - H_SCALE_X;
  const vx = PAGE_MM - V_SCALE_X;
  return [
    // Crosses the horizontal scale's ticks (front y from SCALE_Y - 3 to SCALE_Y + 1).
    { kind: 'line', x1: hx, y1: SCALE_Y - 3, x2: hx, y2: SCALE_Y + 1, width: MARKER_WIDTH },
    // Crosses the vertical scale's ticks (front x from V_SCALE_X - 3 to V_SCALE_X + 1).
    { kind: 'line', x1: vx - 1, y1: SCALE_Y, x2: vx + 3, y2: SCALE_Y, width: MARKER_WIDTH },
  ];
}

export function alignmentMarks(side: Side): Mark[] {
  return side === 'front' ? frontScales() : backMarkers();
}
