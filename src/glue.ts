/**
 * Layout of a glue cell: the step number in a circle next to the glue icon,
 * with the folding instruction below them.
 * Shared by the preview and the PDF so both look the same. All values are relative
 * to the cell (origin top-left, unrotated); upside-down cells are rotated by the caller.
 */
import type { FoldDirection } from './layout';

export type GlueTexts = Record<FoldDirection, string>;

export const GLUE_TEXTS_EN: GlueTexts = {
  down: 'Add glue and fold down',
  up: 'Add glue and fold up',
  right: 'Add glue and fold right',
  left: 'Add glue and fold left',
};

export interface GlueLayout {
  /** Circle with the step number, left of the icon. */
  badge: { cx: number; cy: number; radius: number; fontSize: number; baselineY: number };
  iconX: number;
  iconY: number;
  iconSize: number;
  fontSize: number;
  /** Lines of the instruction; y is the baseline. */
  lines: { text: string; x: number; y: number }[];
}

/** Text width at a given font size, from the renderer's font metrics. */
export type MeasureText = (text: string, fontSize: number) => number;

const ICON_RATIO = 0.27;
const FONT_RATIO = 0.075;
const MAX_WIDTH_RATIO = 0.86;
const BADGE_RATIO = 0.17;
/** Approximate height of digits relative to the font size. */
const DIGIT_HEIGHT = 0.72;

/** Greedy word wrap to the given width. A newline in the text always starts a new line. */
export function wrapText(text: string, maxWidth: number, fontSize: number, measure: MeasureText): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (line && measure(candidate, fontSize) > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

export function glueLayout(cell: number, text: string, measure: MeasureText): GlueLayout {
  const iconSize = cell * ICON_RATIO;
  const fontSize = cell * FONT_RATIO;
  const lineHeight = fontSize * 1.25;
  const gap = cell * 0.05;
  const wrapped = wrapText(text, cell * MAX_WIDTH_RATIO, fontSize, measure);

  const top = (cell - (iconSize + gap + wrapped.length * lineHeight)) / 2;
  const textTop = top + iconSize + gap;

  // Badge and icon side by side, centred together.
  const badgeSize = cell * BADGE_RATIO;
  const badgeGap = cell * 0.03;
  const rowLeft = (cell - (badgeSize + badgeGap + iconSize)) / 2;
  const badgeFont = badgeSize * 0.62;
  const cy = top + iconSize / 2;
  return {
    badge: {
      cx: rowLeft + badgeSize / 2,
      cy,
      radius: badgeSize / 2,
      fontSize: badgeFont,
      baselineY: cy + (badgeFont * DIGIT_HEIGHT) / 2,
    },
    iconX: rowLeft + badgeSize + badgeGap,
    iconY: top,
    iconSize,
    fontSize,
    lines: wrapped.map((line, i) => ({
      text: line,
      x: (cell - measure(line, fontSize)) / 2,
      y: textTop + fontSize * 0.8 + i * lineHeight,
    })),
  };
}
