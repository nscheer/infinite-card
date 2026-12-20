/**
 * The card layout: every cell of the 4x4 grid on both sides and what it holds.
 * This is the single source of truth for the PDF and the preview.
 *
 * Both grids are described as seen when looking at that side, so the back grid
 * is mirrored horizontally relative to the front (back of A1 is E4).
 */

export type Side = 'front' | 'back';
export type SlotIndex = 0 | 1 | 2 | 3;
export type Quarter = 'tl' | 'tr' | 'bl' | 'br';
export type FoldDirection = 'down' | 'up' | 'right' | 'left';

export const SLOTS: readonly SlotIndex[] = [0, 1, 2, 3];
export const QUARTERS: readonly Quarter[] = ['tl', 'tr', 'bl', 'br'];

export type CellContent =
  | { kind: 'image'; slot: SlotIndex; quarter: Quarter; upsideDown: boolean }
  | { kind: 'cut' }
  | ({ kind: 'glue' } & GlueCell)
  | { kind: 'blank' };

export interface Cell {
  label: string;
  side: Side;
  row: number; // 0..3, top to bottom as seen on that side
  col: number; // 0..3, left to right as seen on that side
  content: CellContent;
}

const ROWS: Record<Side, readonly string[]> = {
  front: ['A', 'B', 'C', 'D'],
  back: ['E', 'F', 'G', 'H'],
};

/**
 * Where the quarters of each input image go: [top-left, top-right, bottom-left, bottom-right].
 * Ordered so that the card shows image 1 right after folding, then 2, 3 and 4 as it is turned.
 */
export const IMAGE_PLACEMENT: Record<SlotIndex, readonly [string, string, string, string]> = {
  0: ['F4', 'F1', 'G4', 'G1'],
  1: ['E2', 'E1', 'H4', 'H3'],
  2: ['A1', 'C4', 'B1', 'D4'],
  3: ['A2', 'A3', 'D2', 'D3'],
};

/**
 * Images whose quarters are printed rotated by 180°, because they are seen
 * upside down in the folded card.
 */
export const IMAGE_UPSIDE_DOWN: Record<SlotIndex, boolean> = { 0: false, 1: true, 2: false, 3: false };

/** Cells that are cut away while folding. */
export const CUT_CELLS: readonly string[] = ['B2', 'B3', 'C2', 'C3', 'F2', 'F3', 'G2', 'G3'];

/**
 * The cut cells form one square area in the middle of each side, in grid units.
 * It carries the folding and cutting instructions as one block.
 */
export const CUT_AREA = { row: 1, col: 1, size: 2 } as const;

export interface GlueCell {
  /** Position in the gluing order, printed in the cell (1 = first). */
  step: number;
  /** Direction of the fold that follows, as printed in the cell's instruction. */
  fold: FoldDirection;
  /**
   * Icon and instruction are rotated by 180°. E4 and H1 only face the user after
   * the top and bottom rows have been folded over, which turns them upside down.
   */
  upsideDown: boolean;
}

/** Cells that receive glue while folding, in gluing order. */
export const GLUE_CELLS: Readonly<Record<string, GlueCell>> = {
  A4: { step: 1, fold: 'down', upsideDown: false },
  D1: { step: 2, fold: 'up', upsideDown: false },
  H1: { step: 3, fold: 'left', upsideDown: true },
  E4: { step: 4, fold: 'right', upsideDown: true },
};

export function parseLabel(label: string): { side: Side; row: number; col: number } {
  const m = /^([A-H])([1-4])$/.exec(label);
  if (!m) throw new Error(`Invalid cell label: ${label}`);
  const letter = m[1];
  const col = Number(m[2]) - 1;
  for (const side of ['front', 'back'] as const) {
    const row = ROWS[side].indexOf(letter);
    if (row >= 0) return { side, row, col };
  }
  throw new Error(`Invalid cell label: ${label}`);
}

export function labelAt(side: Side, row: number, col: number): string {
  return `${ROWS[side][row]}${col + 1}`;
}

/** The cell on the other side of the paper (mirrored horizontally). */
export function backOf(label: string): string {
  const { side, row, col } = parseLabel(label);
  return labelAt(side === 'front' ? 'back' : 'front', row, 3 - col);
}

export function cellContent(label: string): CellContent {
  for (const slot of SLOTS) {
    const idx = IMAGE_PLACEMENT[slot].indexOf(label);
    if (idx >= 0) return { kind: 'image', slot, quarter: QUARTERS[idx], upsideDown: IMAGE_UPSIDE_DOWN[slot] };
  }
  if (CUT_CELLS.includes(label)) return { kind: 'cut' };
  const glue = GLUE_CELLS[label];
  if (glue) return { kind: 'glue', ...glue };
  return { kind: 'blank' };
}

/** Whether a cell's content is printed rotated by 180°. */
export function isUpsideDown(content: CellContent): boolean {
  return (content.kind === 'image' || content.kind === 'glue') && content.upsideDown;
}

/** All 16 cells of one side, row by row as seen on that side. */
export function sideCells(side: Side): Cell[] {
  const cells: Cell[] = [];
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const label = labelAt(side, row, col);
      cells.push({ label, side, row, col, content: cellContent(label) });
    }
  }
  return cells;
}

/** Source rectangle of a quarter within a square image of the given size. */
export function quarterRect(quarter: Quarter, size: number): { x: number; y: number; size: number } {
  const half = size / 2;
  return {
    x: quarter === 'tr' || quarter === 'br' ? half : 0,
    y: quarter === 'bl' || quarter === 'br' ? half : 0,
    size: half,
  };
}
