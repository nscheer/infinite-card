import { alignmentMarks } from './alignment';
import { centreLayout, type CentreTexts, type TextBlock } from './centre';
import { glueLayout, type GlueTexts } from './glue';
import { GLUE, INK, SCISSORS, drawIconCanvas, quarterArrow } from './icons';
import type { SlotImage } from './images';
import { GRID_MM, MARGIN_MM } from './geometry';
import { CUT_AREA, isUpsideDown, quarterRect, sideCells, type Side } from './layout';
import { placeholderFontSize, placeholderLayout, SLOT_COLORS } from './placeholder';

/**
 * Draw one side of the card into a canvas. Unlike the PDF, the preview also shows
 * faint cell borders and labels, and tints the placeholders of missing images.
 * With `plainSize`, it draws the paper as printed (no borders or labels) at that many pixels.
 */
export function renderSide(
  canvas: HTMLCanvasElement,
  side: Side,
  slots: readonly (SlotImage | null)[],
  texts: { glue: GlueTexts; centre: CentreTexts },
  plainSize?: number,
): void {
  const cssSize = plainSize ?? (canvas.clientWidth || 360);
  const dpr = plainSize ? 1 : window.devicePixelRatio || 1;
  const px = Math.round(cssSize * dpr);
  if (canvas.width !== px) canvas.width = canvas.height = px;

  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, cssSize, cssSize);

  const cell = cssSize / 4;
  ctx.imageSmoothingQuality = 'high';

  for (const c of sideCells(side)) {
    const x = c.col * cell;
    const y = c.row * cell;
    const content = c.content;
    ctx.save();
    if (isUpsideDown(content)) {
      // Rotate everything drawn in this cell by 180° around its centre.
      ctx.translate(x + cell / 2, y + cell / 2);
      ctx.rotate(Math.PI);
      ctx.translate(-(x + cell / 2), -(y + cell / 2));
    }
    if (content.kind === 'image') {
      const img = slots[content.slot];
      if (img) {
        const r = quarterRect(content.quarter, img.rendered.width);
        ctx.drawImage(img.rendered, r.x, r.y, r.size, r.size, x, y, cell, cell);
      } else {
        const color = SLOT_COLORS[content.slot];
        ctx.fillStyle = color + '33';
        ctx.fillRect(x, y, cell, cell);
        const text = String(content.slot + 1);
        ctx.font = `600 ${placeholderFontSize(cell)}px system-ui, sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        const l = placeholderLayout(cell, ctx.measureText(text).width);
        ctx.fillStyle = color;
        ctx.fillText(text, x + l.textX, y + l.baselineY);
        drawIconCanvas(ctx, quarterArrow(content.quarter, color), x + l.arrowX, y + l.arrowY, l.arrowSize);
      }
    } else if (content.kind === 'glue') {
      const font = (size: number) => `400 ${size}px Helvetica, Arial, system-ui, sans-serif`;
      const l = glueLayout(cell, texts.glue[content.fold], (s, size) => {
        ctx.font = font(size);
        return ctx.measureText(s).width;
      });
      const b = l.badge;
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(x + b.cx, y + b.cy, b.radius, 0, 2 * Math.PI);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = `700 ${b.fontSize}px Helvetica, Arial, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(String(content.step), x + b.cx, y + b.baselineY);
      drawIconCanvas(ctx, GLUE, x + l.iconX, y + l.iconY, l.iconSize);
      ctx.font = font(l.fontSize);
      ctx.fillStyle = INK;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      for (const line of l.lines) ctx.fillText(line.text, x + line.x, y + line.y);
    }
    ctx.restore();
  }

  // Faint cell grid and labels (preview only), except inside the cut area,
  // which holds the centre instructions as one block.
  if (!plainSize) {
    ctx.strokeStyle = 'rgba(0,0,0,0.15)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    for (let i = 1; i < 4; i++) {
      ctx.moveTo(i * cell, 0);
      ctx.lineTo(i * cell, cssSize);
      ctx.moveTo(0, i * cell);
      ctx.lineTo(cssSize, i * cell);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.fillStyle = '#fff';
  ctx.fillRect(CUT_AREA.col * cell, CUT_AREA.row * cell, CUT_AREA.size * cell, CUT_AREA.size * cell);
  drawCentre(ctx, cell, texts.centre);
  drawAlignmentMarks(ctx, side, cssSize);
  if (plainSize) return;

  ctx.font = `500 ${Math.max(9, Math.round(cell * 0.11))}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  for (const c of sideCells(side)) {
    if (c.content.kind === 'cut') continue;
    const x = c.col * cell + 4;
    const y = c.row * cell + 3;
    const w = ctx.measureText(c.label).width;
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(x - 2, y - 1, w + 4, cell * 0.11 + 4);
    ctx.fillStyle = '#555';
    ctx.fillText(c.label, x, y);
  }

  ctx.strokeStyle = '#000';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(0.75, 0.75, cssSize - 1.5, cssSize - 1.5);
}

const fontSpec = (weight: number, size: number) => `${weight} ${size}px Helvetica, Arial, system-ui, sans-serif`;

/** Folding instruction, scissors and cutting instruction in the centre area that is cut away. */
function drawCentre(ctx: CanvasRenderingContext2D, cell: number, texts: CentreTexts): void {
  const x = CUT_AREA.col * cell;
  const y = CUT_AREA.row * cell;
  const measure = (weight: number) => (s: string, size: number) => {
    ctx.font = fontSpec(weight, size);
    return ctx.measureText(s).width;
  };
  const l = centreLayout(CUT_AREA.size * cell, texts, measure(400), measure(700));
  const drawBlock = (block: TextBlock, weight: number) => {
    ctx.font = fontSpec(weight, block.fontSize);
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    for (const line of block.lines) ctx.fillText(line.text, x + line.x, y + line.y);
  };
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1, l.cross.dotSize);
  ctx.lineCap = 'round';
  ctx.setLineDash([0, Math.max(3, l.cross.dotSpacing)]);
  ctx.beginPath();
  for (const s of l.cross.segments) {
    ctx.moveTo(x + s.x1, y + s.y1);
    ctx.lineTo(x + s.x2, y + s.y2);
  }
  ctx.stroke();
  ctx.restore();
  drawBlock(l.fold, 400);
  drawIconCanvas(ctx, SCISSORS, x + l.iconX, y + l.iconY, l.iconSize);
  drawBlock(l.cut, 700);
}

/** Duplex alignment scales (front) or lines (back), as in the PDF but without the printer offset. */
function drawAlignmentMarks(ctx: CanvasRenderingContext2D, side: Side, cssSize: number): void {
  const scale = cssSize / GRID_MM;
  const px = (mm: number) => (mm - MARGIN_MM) * scale;
  ctx.strokeStyle = '#000';
  ctx.fillStyle = '#000';
  for (const m of alignmentMarks(side)) {
    if (m.kind === 'line') {
      ctx.lineWidth = Math.max(0.5, m.width * scale);
      ctx.beginPath();
      ctx.moveTo(px(m.x1), px(m.y1));
      ctx.lineTo(px(m.x2), px(m.y2));
      ctx.stroke();
    } else {
      ctx.font = fontSpec(400, m.size * scale);
      ctx.textAlign = m.align;
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(m.text, px(m.x), px(m.y));
    }
  }
}
