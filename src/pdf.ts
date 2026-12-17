import { PDFDocument, PDFFont, PDFImage, PDFPage, rgb, StandardFonts, type RGB } from 'pdf-lib';
import { GLUE, ICON_SIZE, quarterArrow, SCISSORS, type Icon } from './icons';
import { placeholderFontSize, placeholderLayout, SLOT_COLORS } from './placeholder';
import { sideCells, SLOTS, type Quarter, type Side, type SlotIndex } from './layout';

export const GRID_MM = 180;
export const MARGIN_MM = 5;
export const PAGE_MM = GRID_MM + 2 * MARGIN_MM;
export const CELL_MM = GRID_MM / 4;
export const ICON_MM = 14;
const OUTLINE_MM = 0.25;

const PT_PER_MM = 72 / 25.4;
const pt = (mm: number) => mm * PT_PER_MM;

/** JPEG (or PNG) bytes of the four quarters of one input image. */
export type QuarterImages = Record<Quarter, Uint8Array>;

function hexToRgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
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
      color: part.fill ? hexToRgb(part.fill) : undefined,
      borderColor: part.stroke ? hexToRgb(part.stroke) : undefined,
      borderWidth: part.stroke ? (part.strokeWidth ?? 1) : undefined,
    });
  }
}

/** Crosshair marks in the margin, symmetric so they coincide on front and back when printed duplex. */
function drawRegistrationMarks(page: PDFPage): void {
  const c = MARGIN_MM / 2;
  const arm = 2;
  const color = rgb(0, 0, 0);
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
    color: hexToRgb(color),
  });
  const mm = (p: number) => p / PT_PER_MM;
  drawIcon(page, quarterArrow(quarter, color), xMm + mm(l.arrowX), topMm + mm(l.arrowY), mm(l.arrowSize));
}

function drawSide(page: PDFPage, side: Side, images: Map<SlotIndex, Record<Quarter, PDFImage>>, font: PDFFont): void {
  for (const cell of sideCells(side)) {
    const xMm = MARGIN_MM + cell.col * CELL_MM;
    const topMm = MARGIN_MM + cell.row * CELL_MM;
    const c = cell.content;
    if (c.kind === 'image') {
      const img = images.get(c.slot)?.[c.quarter];
      if (img) {
        page.drawImage(img, {
          x: pt(xMm),
          y: pt(PAGE_MM - topMm - CELL_MM),
          width: pt(CELL_MM),
          height: pt(CELL_MM),
        });
      } else {
        drawPlaceholder(page, font, c.slot, c.quarter, xMm, topMm);
      }
    } else if (c.kind === 'cut' || c.kind === 'glue') {
      const inset = (CELL_MM - ICON_MM) / 2;
      drawIcon(page, c.kind === 'cut' ? SCISSORS : GLUE, xMm + inset, topMm + inset, ICON_MM);
    }
  }

  page.drawRectangle({
    x: pt(MARGIN_MM),
    y: pt(MARGIN_MM),
    width: pt(GRID_MM),
    height: pt(GRID_MM),
    borderColor: rgb(0, 0, 0),
    borderWidth: pt(OUTLINE_MM),
  });
  drawRegistrationMarks(page);
}

/**
 * Build the two-page PDF: page 1 is the front, page 2 the back.
 * Slots without images get a placeholder label in each of their cells.
 */
export async function buildPdf(slots: readonly (QuarterImages | null)[], title = 'Infinite Card'): Promise<Uint8Array> {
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

  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  for (const side of ['front', 'back'] as const) {
    const page = doc.addPage([pt(PAGE_MM), pt(PAGE_MM)]);
    drawSide(page, side, images, font);
  }
  return doc.save();
}
