import { glueLayout, type GlueTexts } from './glue';
import { GLUE, INK, SCISSORS, drawIconCanvas, quarterArrow } from './icons';
import type { SlotImage } from './images';
import { isUpsideDown, quarterRect, sideCells, type Side } from './layout';
import { CELL_MM, ICON_MM } from './pdf';
import { placeholderFontSize, placeholderLayout, SLOT_COLORS } from './placeholder';

/**
 * Draw one side of the card into a canvas. Unlike the PDF, the preview also shows
 * faint cell borders and labels, and tints the placeholders of missing images.
 */
export function renderSide(
  canvas: HTMLCanvasElement,
  side: Side,
  slots: readonly (SlotImage | null)[],
  glueTexts: GlueTexts,
): void {
  const cssSize = canvas.clientWidth || 360;
  const dpr = window.devicePixelRatio || 1;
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
    } else if (content.kind === 'cut') {
      const size = (cell * ICON_MM) / CELL_MM;
      drawIconCanvas(ctx, SCISSORS, x + (cell - size) / 2, y + (cell - size) / 2, size);
    } else if (content.kind === 'glue') {
      const font = (size: number) => `400 ${size}px Helvetica, Arial, system-ui, sans-serif`;
      const l = glueLayout(cell, glueTexts[content.fold], (s, size) => {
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

  // Faint cell grid and labels (preview only).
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

  ctx.font = `500 ${Math.max(9, Math.round(cell * 0.11))}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  for (const c of sideCells(side)) {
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
