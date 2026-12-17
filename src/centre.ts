/**
 * Layout of the centre area that is cut away: the folding instruction, a scissors
 * icon and the cutting instruction. Shared by the preview and the PDF. All values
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

export interface CentreLayout {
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
  const gapBeforeIcon = size * 0.07;
  const gapAfterIcon = size * 0.03;

  const foldLines = wrapText(texts.fold, size * MAX_WIDTH_RATIO, foldFont, measureRegular).length;
  const cutLines = wrapText(texts.cut, size * MAX_WIDTH_RATIO, cutFont, measureBold).length;
  const height =
    foldLines * foldFont * LINE_HEIGHT + gapBeforeIcon + iconSize + gapAfterIcon + cutLines * cutFont * LINE_HEIGHT;

  const top = (size - height) / 2;
  const iconY = top + foldLines * foldFont * LINE_HEIGHT + gapBeforeIcon;
  return {
    fold: block(texts.fold, size, foldFont, top, measureRegular),
    iconX: (size - iconSize) / 2,
    iconY,
    iconSize,
    cut: block(texts.cut, size, cutFont, iconY + iconSize + gapAfterIcon, measureBold),
  };
}
