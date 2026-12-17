/**
 * Layout of the centre area that is cut away: a dotted cross marking the two half
 * folds, the folding instruction above the horizontal fold, and the scissors icon
 * and cutting instruction below it. Shared by the preview and the PDF. All values
 * are relative to the top-left of the (square) area.
 */
import { wrapText, type MeasureText } from './glue';

export interface CentreTexts {
  fold: string;
  cut: string;
}

export const CENTRE_TEXTS_EN: CentreTexts = {
  fold: 'First fold the sheet in half, then fold each half in half again – horizontally and vertically.\nCrease every fold in both directions.',
  cut: 'Then cut out this square.',
};

export interface TextBlock {
  fontSize: number;
  /** y is the baseline. */
  lines: { text: string; x: number; y: number }[];
}

export interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface CentreLayout {
  /** Dotted cross through the centre; the vertical line pauses where text or the icon is. */
  cross: { segments: Segment[]; dotSize: number; dotSpacing: number };
  fold: TextBlock;
  iconX: number;
  iconY: number;
  iconSize: number;
  cut: TextBlock;
}

const FOLD_FONT_RATIO = 0.038;
const CUT_FONT_RATIO = 0.044;
const ICON_RATIO = 0.14;
const MAX_WIDTH_RATIO = 0.86;
const LINE_HEIGHT = 1.3;

function block(text: string, size: number, fontSize: number, top: number, measure: MeasureText): TextBlock {
  const lines = wrapText(text, size * MAX_WIDTH_RATIO, fontSize, measure);
  return {
    fontSize,
    lines: lines.map((line, i) => ({
      text: line,
      x: (size - measure(line, fontSize)) / 2,
      y: top + fontSize * 0.8 + i * fontSize * LINE_HEIGHT,
    })),
  };
}

/** `measureRegular` is used for the folding text, `measureBold` for the cutting text. */
export function centreLayout(
  size: number,
  texts: CentreTexts,
  measureRegular: MeasureText,
  measureBold: MeasureText,
): CentreLayout {
  const foldFont = size * FOLD_FONT_RATIO;
  const cutFont = size * CUT_FONT_RATIO;
  const iconSize = size * ICON_RATIO;
  const centre = size / 2;
  // Space between the horizontal fold line and the content above and below it.
  const gapToFold = size * 0.035;
  const gapAfterIcon = size * 0.03;
  // Space between the vertical fold line and the content it pauses for.
  const pad = size * 0.015;

  const foldLines = wrapText(texts.fold, size * MAX_WIDTH_RATIO, foldFont, measureRegular).length;
  const cutLines = wrapText(texts.cut, size * MAX_WIDTH_RATIO, cutFont, measureBold).length;

  // Folding text ends just above the horizontal fold, the icon starts just below it.
  const foldTop = centre - gapToFold - foldLines * foldFont * LINE_HEIGHT;
  const iconY = centre + gapToFold;
  const cutTop = iconY + iconSize + gapAfterIcon;
  const cutBottom = cutTop + cutLines * cutFont * LINE_HEIGHT;

  return {
    cross: {
      segments: [
        { x1: 0, y1: centre, x2: size, y2: centre },
        { x1: centre, y1: 0, x2: centre, y2: foldTop - pad },
        { x1: centre, y1: centre - gapToFold + pad, x2: centre, y2: iconY - pad },
        { x1: centre, y1: cutBottom + pad, x2: centre, y2: size },
      ],
      dotSize: size * 0.005,
      dotSpacing: size * 0.018,
    },
    fold: block(texts.fold, size, foldFont, foldTop, measureRegular),
    iconX: (size - iconSize) / 2,
    iconY,
    iconSize,
    cut: block(texts.cut, size, cutFont, cutTop, measureBold),
  };
}
