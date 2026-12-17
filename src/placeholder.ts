/**
 * Placeholder for a cell whose image is missing: the image number followed by an
 * arrow pointing to the quarter, e.g. "4 ↗". Shared by the preview and the PDF so
 * both look the same. All values are relative to the cell size.
 */

export const SLOT_COLORS = ['#e8a33d', '#4a90c2', '#5aa469', '#c25a7c'];

/** Approximate height of digits relative to the font size (Helvetica / system-ui). */
const DIGIT_HEIGHT = 0.72;

export interface PlaceholderLayout {
  fontSize: number;
  /** Left edge of the number, from the cell's left edge. */
  textX: number;
  /** Baseline of the number, from the cell's top edge. */
  baselineY: number;
  arrowX: number;
  arrowY: number;
  arrowSize: number;
}

export const placeholderFontSize = (cell: number) => cell * 0.26;

/** Centre "N ↗" in a cell, given the measured width of the number at placeholderFontSize(cell). */
export function placeholderLayout(cell: number, numberWidth: number): PlaceholderLayout {
  const fontSize = placeholderFontSize(cell);
  const arrowSize = fontSize * 0.95;
  const gap = fontSize * 0.12;
  const textX = (cell - (numberWidth + gap + arrowSize)) / 2;
  return {
    fontSize,
    textX,
    baselineY: cell / 2 + (fontSize * DIGIT_HEIGHT) / 2,
    arrowX: textX + numberWidth + gap,
    arrowY: (cell - arrowSize) / 2,
    arrowSize,
  };
}
