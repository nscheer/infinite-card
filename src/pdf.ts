import {
  clip,
  concatTransformationMatrix,
  endPath,
  grayscale,
  LineCapStyle,
  PDFDocument,
  PDFFont,
  PDFImage,
  PDFPage,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
  rgb,
  StandardFonts,
  type Color,
} from 'pdf-lib';
import { alignmentMarks, backShift, NO_OFFSET, type BackOffset } from './alignment';
import { CENTRE_TEXTS_EN, centreLayout, type CentreTexts, type TextBlock } from './centre';
import { GLUE_TEXTS_EN, glueLayout, type GlueTexts } from './glue';
import { GLUE, ICON_SIZE, INK, quarterArrow, SCISSORS, type Icon } from './icons';
import { placeholderFontSize, placeholderLayout, SLOT_COLORS } from './placeholder';
import { CUT_AREA, isUpsideDown, sideCells, SLOTS, type Quarter, type Side, type SlotIndex } from './layout';

import { BLEED_MM, CELL_MM, CROP_MARK_GAP_MM, GRID_MM, MARGIN_MM, PAGE_MM } from './geometry';

export { CELL_MM, GRID_MM, MARGIN_MM, PAGE_MM };
const CROP_MARK_MM = 0.25;

/**
 * Pure black as a greyscale colour, used for everything that must print sharply:
 * crop marks, crosshairs and alignment marks. Unlike RGB black, printer drivers
 * render it with black toner only, without halftoning or mixing colours.
 */
const BLACK = grayscale(0);

const PT_PER_MM = 72 / 25.4;
const pt = (mm: number) => mm * PT_PER_MM;

/**
 * JPEG (or PNG) bytes of the four quarters of one input image. Each quarter carries
 * BLEED_MM of extra image on every side (see images.ts): the neighbouring part of the
 * picture where it continues, a mirror image beyond the picture's outer border. Only
 * the sides on the outer edge of the grid are shown.
 */
export type QuarterImages = Record<Quarter, Uint8Array>;

/**
 * Colour for a hex value. Black, white and greys become greyscale colours, which
 * printers render with black toner only; everything else stays RGB.
 */
function pdfColor(hex: string): Color {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return r === g && g === b ? grayscale(r / 255) : rgb(r / 255, g / 255, b / 255);
}

function isPng(bytes: Uint8Array): boolean {
  return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
}

function drawIcon(page: PDFPage, icon: Icon, xMm: number, topMm: number, sizeMm: number): void {
  // drawSvgPath places the SVG origin at (x, y) and flips the y axis.
  const scale = pt(sizeMm) / ICON_SIZE;
  for (const part of icon) {
    page.drawSvgPath(part.d, {
      x: pt(xMm),
      y: pt(PAGE_MM - topMm),
      scale,
      color: part.fill ? pdfColor(part.fill) : undefined,
      borderColor: part.stroke ? pdfColor(part.stroke) : undefined,
      borderWidth: part.stroke ? (part.strokeWidth ?? 1) : undefined,
    });
  }
}

/** Crosshair marks in the margin, symmetric so they coincide on front and back when printed duplex. */
function drawRegistrationMarks(page: PDFPage): void {
  // In the corner of the margin, clear of the bleed.
  const c = (MARGIN_MM - BLEED_MM) / 2;
  const arm = 2;
  const color = BLACK;
  const thickness = pt(0.15);
  for (const [x, y] of [
    [c, c],
    [PAGE_MM - c, c],
    [c, PAGE_MM - c],
    [PAGE_MM - c, PAGE_MM - c],
  ]) {
    page.drawLine({ start: { x: pt(x - arm), y: pt(y) }, end: { x: pt(x + arm), y: pt(y) }, thickness, color });
    page.drawLine({ start: { x: pt(x), y: pt(y - arm) }, end: { x: pt(x), y: pt(y + arm) }, thickness, color });
    page.drawCircle({ x: pt(x), y: pt(y), size: pt(1.1), borderColor: color, borderWidth: thickness });
  }
}

/** Label for a cell whose image is missing, as in the preview: "4 ↗". */
function drawPlaceholder(page: PDFPage, font: PDFFont, slot: SlotIndex, quarter: Quarter, xMm: number, topMm: number): void {
  const text = String(slot + 1);
  const color = SLOT_COLORS[slot];
  // Work in points so the font metrics apply directly.
  const cell = pt(CELL_MM);
  const width = font.widthOfTextAtSize(text, placeholderFontSize(cell));
  const l = placeholderLayout(cell, width);
  page.drawText(text, {
    x: pt(xMm) + l.textX,
    y: pt(PAGE_MM - topMm) - l.baselineY,
    size: l.fontSize,
    font,
    color: pdfColor(color),
  });
  const mm = (p: number) => p / PT_PER_MM;
  drawIcon(page, quarterArrow(quarter, color), xMm + mm(l.arrowX), topMm + mm(l.arrowY), mm(l.arrowSize));
}

interface Fonts {
  bold: PDFFont;
  regular: PDFFont;
}

/** Step number and glue icon with the folding instruction below them. */
function drawGlue(page: PDFPage, fonts: Fonts, step: number, text: string, xMm: number, topMm: number): void {
  const font = fonts.regular;
  const cell = pt(CELL_MM);
  const left = pt(xMm);
  const top = pt(PAGE_MM - topMm);
  const l = glueLayout(cell, text, (s, size) => font.widthOfTextAtSize(s, size));

  const b = l.badge;
  const stepText = String(step);
  page.drawCircle({ x: left + b.cx, y: top - b.cy, size: b.radius, color: pdfColor(INK) });
  page.drawText(stepText, {
    x: left + b.cx - fonts.bold.widthOfTextAtSize(stepText, b.fontSize) / 2,
    y: top - b.baselineY,
    size: b.fontSize,
    font: fonts.bold,
    color: grayscale(1),
  });

  const mm = (p: number) => p / PT_PER_MM;
  drawIcon(page, GLUE, xMm + mm(l.iconX), topMm + mm(l.iconY), mm(l.iconSize));
  for (const line of l.lines) {
    page.drawText(line.text, { x: left + line.x, y: top - line.y, size: l.fontSize, font, color: pdfColor(INK) });
  }
}

function drawTextBlock(page: PDFPage, font: PDFFont, block: TextBlock, left: number, top: number): void {
  for (const line of block.lines) {
    page.drawText(line.text, { x: left + line.x, y: top - line.y, size: block.fontSize, font, color: pdfColor(INK) });
  }
}

/** Folding instruction, scissors and cutting instruction in the centre area that is cut away. */
function drawCentre(page: PDFPage, fonts: Fonts, texts: CentreTexts): void {
  const xMm = MARGIN_MM + CUT_AREA.col * CELL_MM;
  const topMm = MARGIN_MM + CUT_AREA.row * CELL_MM;
  const size = pt(CUT_AREA.size * CELL_MM);
  const left = pt(xMm);
  const top = pt(PAGE_MM - topMm);
  const l = centreLayout(
    size,
    texts,
    (s, fontSize) => fonts.regular.widthOfTextAtSize(s, fontSize),
    (s, fontSize) => fonts.bold.widthOfTextAtSize(s, fontSize),
  );
  // Dotted cross: round caps on zero-length dashes give round dots.
  for (const s of l.cross.segments) {
    page.drawLine({
      start: { x: left + s.x1, y: top - s.y1 },
      end: { x: left + s.x2, y: top - s.y2 },
      thickness: l.cross.dotSize,
      color: pdfColor(INK),
      dashArray: [0, l.cross.dotSpacing],
      lineCap: LineCapStyle.Round,
    });
  }
  drawTextBlock(page, fonts.regular, l.fold, left, top);
  const mm = (p: number) => p / PT_PER_MM;
  drawIcon(page, SCISSORS, xMm + mm(l.iconX), topMm + mm(l.iconY), mm(l.iconSize));
  drawTextBlock(page, fonts.bold, l.cut, left, top);
}

/** Duplex alignment scales (front) or lines (back) in the centre area. */
function drawAlignmentMarks(page: PDFPage, side: Side, font: PDFFont): void {
  const color = BLACK;
  for (const m of alignmentMarks(side)) {
    if (m.kind === 'line') {
      page.drawLine({
        start: { x: pt(m.x1), y: pt(PAGE_MM - m.y1) },
        end: { x: pt(m.x2), y: pt(PAGE_MM - m.y2) },
        thickness: pt(m.width),
        color,
      });
    } else {
      const size = pt(m.size);
      const width = font.widthOfTextAtSize(m.text, size);
      const x = pt(m.x) - (m.align === 'center' ? width / 2 : 0);
      page.drawText(m.text, { x, y: pt(PAGE_MM - m.y), size, font, color });
    }
  }
}

interface SideTexts {
  glue: GlueTexts;
  centre: CentreTexts;
}

/**
 * Crop marks at the grid corners, on the back only: short lines extending the grid
 * edges into the margin. They start outside the bleed, so nothing touches the card.
 */
function drawCropMarks(page: PDFPage): void {
  const start = BLEED_MM + CROP_MARK_GAP_MM;
  const thickness = pt(CROP_MARK_MM);
  const line = (x1: number, y1: number, x2: number, y2: number) =>
    page.drawLine({
      start: { x: pt(x1), y: pt(PAGE_MM - y1) },
      end: { x: pt(x2), y: pt(PAGE_MM - y2) },
      thickness,
      color: BLACK,
    });
  const edges = [MARGIN_MM, MARGIN_MM + GRID_MM];
  for (const x of edges) {
    for (const y of edges) {
      const out = { x: x === MARGIN_MM ? -1 : 1, y: y === MARGIN_MM ? -1 : 1 };
      // Vertical mark continues the vertical grid edge, horizontal mark the horizontal one.
      line(x, y + out.y * start, x, y + out.y * MARGIN_MM);
      line(x + out.x * start, y, x + out.x * MARGIN_MM, y);
    }
  }
}

/**
 * Draw an image quarter, extended by the bleed on the sides that lie on the outer
 * edge of the grid. Called inside the cell's (possibly rotated) coordinate frame,
 * so `bleed` names the sides in that frame.
 */
function drawQuarter(
  page: PDFPage,
  img: PDFImage,
  xMm: number,
  topMm: number,
  bleed: { top: boolean; bottom: boolean; left: boolean; right: boolean },
): void {
  const b = BLEED_MM;
  const x0 = xMm - (bleed.left ? b : 0);
  const x1 = xMm + CELL_MM + (bleed.right ? b : 0);
  const y0 = topMm - (bleed.top ? b : 0);
  const y1 = topMm + CELL_MM + (bleed.bottom ? b : 0);
  page.pushOperators(
    pushGraphicsState(),
    rectangle(pt(x0), pt(PAGE_MM - y1), pt(x1 - x0), pt(y1 - y0)),
    clip(),
    endPath(),
  );
  // The image includes the bleed on all four sides; the clip shows only what is wanted.
  page.drawImage(img, {
    x: pt(xMm - b),
    y: pt(PAGE_MM - topMm - CELL_MM - b),
    width: pt(CELL_MM + 2 * b),
    height: pt(CELL_MM + 2 * b),
  });
  page.pushOperators(popGraphicsState());
}

function drawSide(
  page: PDFPage,
  side: Side,
  images: Map<SlotIndex, Record<Quarter, PDFImage>>,
  fonts: Fonts,
  texts: SideTexts,
): void {
  for (const cell of sideCells(side)) {
    const xMm = MARGIN_MM + cell.col * CELL_MM;
    const topMm = MARGIN_MM + cell.row * CELL_MM;
    const c = cell.content;
    const upsideDown = isUpsideDown(c);
    if (upsideDown) {
      // Rotate everything drawn in this cell by 180° around its centre.
      const cx = pt(xMm + CELL_MM / 2);
      const cy = pt(PAGE_MM - topMm - CELL_MM / 2);
      page.pushOperators(pushGraphicsState(), concatTransformationMatrix(-1, 0, 0, -1, 2 * cx, 2 * cy));
    }
    if (c.kind === 'image') {
      const img = images.get(c.slot)?.[c.quarter];
      if (img) {
        // Outer edges of the grid, in page orientation; swapped inside a rotated cell.
        const edge = { top: cell.row === 0, bottom: cell.row === 3, left: cell.col === 0, right: cell.col === 3 };
        const bleed = upsideDown
          ? { top: edge.bottom, bottom: edge.top, left: edge.right, right: edge.left }
          : edge;
        drawQuarter(page, img, xMm, topMm, bleed);
      } else {
        drawPlaceholder(page, fonts.bold, c.slot, c.quarter, xMm, topMm);
      }
    } else if (c.kind === 'glue') {
      drawGlue(page, fonts, c.step, texts.glue[c.fold], xMm, topMm);
    }
    if (upsideDown) page.pushOperators(popGraphicsState());
  }
  drawCentre(page, fonts, texts.centre);
  drawAlignmentMarks(page, side, fonts.regular);

  // Cutting guides only on the back, which is the side the card is cut from: there,
  // the grid edges run through the middle of images 2 and 3, so the cut must be exact.
  // The front's edge images (1 and 4) only lose or gain a little of their outer border
  // if the back is printed slightly off, which the bleed covers.
  if (side === 'back') drawCropMarks(page);
  drawRegistrationMarks(page);
}

/**
 * Build the two-page PDF: page 1 is the front, page 2 the back.
 * Slots without images get a placeholder label in each of their cells.
 */
export interface PdfOptions {
  title?: string;
  /** Folding instructions printed in the glue cells, in the user's language. */
  glueTexts?: GlueTexts;
  /** Folding and cutting instructions printed in the centre area. */
  centreTexts?: CentreTexts;
  /** Printer offset read on the alignment scales; the back page is moved to cancel it. */
  backOffset?: BackOffset;
}

export async function buildPdf(slots: readonly (QuarterImages | null)[], options: PdfOptions = {}): Promise<Uint8Array> {
  const {
    title = 'Infinite Card',
    glueTexts = GLUE_TEXTS_EN,
    centreTexts = CENTRE_TEXTS_EN,
    backOffset = NO_OFFSET,
  } = options;
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  doc.setCreator('Infinite Card');
  doc.setProducer('Infinite Card');

  const images = new Map<SlotIndex, Record<Quarter, PDFImage>>();
  for (const slot of SLOTS) {
    const q = slots[slot];
    if (!q) continue;
    const embed = (b: Uint8Array) => (isPng(b) ? doc.embedPng(b) : doc.embedJpg(b));
    const [tl, tr, bl, br] = await Promise.all([embed(q.tl), embed(q.tr), embed(q.bl), embed(q.br)]);
    images.set(slot, { tl, tr, bl, br });
  }

  const fonts = {
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    regular: await doc.embedFont(StandardFonts.Helvetica),
  };
  for (const side of ['front', 'back'] as const) {
    const page = doc.addPage([pt(PAGE_MM), pt(PAGE_MM)]);
    if (side === 'back') {
      // Move everything on the back page; PDF y points up, the shift's y points down.
      const { dx, dy } = backShift(backOffset);
      page.pushOperators(pushGraphicsState(), concatTransformationMatrix(1, 0, 0, 1, pt(dx), -pt(dy)));
    }
    drawSide(page, side, images, fonts, { glue: glueTexts, centre: centreTexts });
    if (side === 'back') page.pushOperators(popGraphicsState());
  }
  return doc.save();
}
