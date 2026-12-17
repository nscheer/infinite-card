import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { buildPdf, PAGE_MM, type QuarterImages } from './pdf';

// 1x1 red PNG
const PNG = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='),
  (c) => c.charCodeAt(0),
);
const quarters: QuarterImages = { tl: PNG, tr: PNG, bl: PNG, br: PNG };

describe('buildPdf', () => {
  it('produces two square pages of the expected size', async () => {
    const bytes = await buildPdf([quarters, quarters, null, quarters]);
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(2);
    for (const page of doc.getPages()) {
      const { width, height } = page.getSize();
      expect(width).toBeCloseTo((PAGE_MM * 72) / 25.4, 3);
      expect(height).toBeCloseTo(width, 6);
    }
  });

  it('builds a PDF with a back offset', async () => {
    const doc = await PDFDocument.load(await buildPdf([null, null, null, null], { backOffset: { h: 2, v: -1.5 } }));
    expect(doc.getPageCount()).toBe(2);
  });

  it('builds a PDF without any images', async () => {
    const doc = await PDFDocument.load(await buildPdf([null, null, null, null]));
    expect(doc.getPageCount()).toBe(2);
  });
});
