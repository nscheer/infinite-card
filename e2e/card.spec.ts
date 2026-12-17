import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { QUARTERS, sideCells, type Quarter } from '../src/layout';
import { H_SCALE_X, SCALE_Y, V_SCALE_X } from '../src/alignment';
import { CELL_MM, MARGIN_MM, PAGE_MM } from '../src/pdf';

const PDFJS_DIR = path.resolve('node_modules/pdfjs-dist/build');
const RENDER_SCALE = 1.5;

/** Every quarter of every test image gets its own colour, so each PDF cell can be identified. */
const hue = (image: number, quarter: Quarter) => (image * 4 + QUARTERS.indexOf(quarter)) * 22.5;

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}
const colorOf = (image: number, quarter: Quarter) => hslToRgb(hue(image, quarter), 0.7, 0.5);

/**
 * PNG with four solid quadrants inside a centred square; anything outside it is black.
 * Each quadrant has a black mark in its top-left corner, so the PDF test can tell
 * whether a cell is printed upright or rotated by 180°.
 */
async function makeImage(page: Page, image: number, w: number, h: number): Promise<Buffer> {
  const hues = QUARTERS.map((q) => hue(image, q));
  const dataUrl = await page.evaluate(
    ([hues, w, h]) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const x = c.getContext('2d')!;
      const s = Math.min(w, h);
      const ox = (w - s) / 2;
      const oy = (h - s) / 2;
      x.fillStyle = '#000';
      x.fillRect(0, 0, w, h);
      hues.forEach((hue, i) => {
        const qx = ox + (i % 2) * (s / 2);
        const qy = oy + Math.floor(i / 2) * (s / 2);
        x.fillStyle = `hsl(${hue} 70% 50%)`;
        x.fillRect(qx, qy, s / 2, s / 2);
        x.fillStyle = '#000';
        x.fillRect(qx, qy, s / 8, s / 8);
      });
      return c.toDataURL('image/png');
    },
    [hues, w, h] as const,
  );
  return Buffer.from(dataUrl.split(',')[1], 'base64');
}

async function upload(page: Page, slot: number, name: string, buffer: Buffer): Promise<void> {
  const chooser = page.waitForEvent('filechooser');
  await page.locator('.slot').nth(slot).locator('.thumb').click();
  await (await chooser).setFiles({ name, mimeType: 'image/png', buffer });
}

/** Render both PDF pages with pdf.js and sample two pixels in every cell: near its top-left and bottom-right corner. */
/** Serve pdf.js from node_modules under /__pdfjs/ so pages can import it. */
async function routePdfjs(page: Page): Promise<void> {
  await page.route('**/__pdfjs/*', (route) =>
    route.fulfill({ path: path.join(PDFJS_DIR, path.basename(new URL(route.request().url()).pathname)), contentType: 'text/javascript' }),
  );
}

async function samplePdf(page: Page, pdf: Buffer) {
  await routePdfjs(page);
  const pxPerMm = (72 / 25.4) * RENDER_SCALE;
  return page.evaluate(
    async ({ b64, scale, pxPerMm, margin, cell }) => {
      const pdfjs = await import(/* @vite-ignore */ `${location.origin}/__pdfjs/pdf.mjs`);
      pdfjs.GlobalWorkerOptions.workerSrc = `${location.origin}/__pdfjs/pdf.worker.mjs`;
      const data = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const doc = await pdfjs.getDocument({ data }).promise;
      const pages: { size: number[]; cells: { tl: number[]; br: number[] }[][] }[] = [];
      for (let p = 1; p <= doc.numPages; p++) {
        const pg = await doc.getPage(p);
        const vp = pg.getViewport({ scale });
        const c = document.createElement('canvas');
        c.width = vp.width;
        c.height = vp.height;
        const ctx = c.getContext('2d')!;
        await pg.render({ canvas: c, canvasContext: ctx, viewport: vp }).promise;
        const sample = (row: number, col: number, f: number) => {
          const x = Math.round((margin + (col + f) * cell) * pxPerMm);
          const y = Math.round((margin + (row + f) * cell) * pxPerMm);
          return [...ctx.getImageData(x, y, 1, 1).data.slice(0, 3)];
        };
        const cells: { tl: number[]; br: number[] }[][] = [];
        for (let row = 0; row < 4; row++) {
          cells.push([]);
          for (let col = 0; col < 4; col++) {
            cells[row].push({ tl: sample(row, col, 0.1), br: sample(row, col, 0.9) });
          }
        }
        pages.push({ size: [pg.view[2], pg.view[3]], cells });
      }
      return pages;
    },
    { b64: pdf.toString('base64'), scale: RENDER_SCALE, pxPerMm, margin: MARGIN_MM, cell: CELL_MM },
  );
}

const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

test('uploads, crops, swaps and downloads a correctly laid out PDF', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');

  for (let i = 0; i < 4; i++) {
    const nonSquare = i === 1;
    await upload(page, i, `test-${i + 1}.png`, await makeImage(page, i, nonSquare ? 1600 : 1200, nonSquare ? 1000 : 1200));
    if (nonSquare) {
      // Non-square images open the crop dialog; the default crop is centred.
      await page.locator('dialog.crop-dialog [data-act=apply]').click();
    }
    await expect(page.locator('.slot').nth(i).locator('.thumb canvas')).toBeVisible();
  }

  // Swap images 1 and 3 by dragging card 1 onto card 3.
  await page.locator('.slot').nth(0).dragTo(page.locator('.slot').nth(2));
  await expect(page.locator('.slot-title')).toHaveText(['test-3.png', 'test-2.png', 'test-1.png', 'test-4.png']);
  const imageInSlot = [2, 1, 0, 3];

  await expect(page.locator('#download')).toBeEnabled();
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#download').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('infinite-card.pdf');
  const pdf = fs.readFileSync(await download.path());

  const pages = await samplePdf(page, pdf);
  expect(pages).toHaveLength(2);
  const pagePt = (PAGE_MM * 72) / 25.4;
  for (const p of pages) {
    expect(p.size[0]).toBeCloseTo(pagePt, 2);
    expect(p.size[1]).toBeCloseTo(pagePt, 2);
  }

  const allColors = [0, 1, 2, 3].flatMap((img) => QUARTERS.map((q) => ({ img, q, rgb: colorOf(img, q) })));
  (['front', 'back'] as const).forEach((side, pageIdx) => {
    for (const cell of sideCells(side)) {
      const { tl, br } = pages[pageIdx].cells[cell.row][cell.col];
      const c = cell.content;
      if (c.kind === 'image') {
        // The corner mark is top-left for upright cells and bottom-right for rotated ones.
        const [mark, actual] = c.upsideDown ? [br, tl] : [tl, br];
        expect(Math.max(...mark), `${cell.label} corner mark`).toBeLessThan(40);
        const expected = { img: imageInSlot[c.slot], q: c.quarter };
        const nearest = allColors.reduce((best, cand) => (dist(cand.rgb, actual) < dist(best.rgb, actual) ? cand : best));
        expect({ cell: cell.label, img: nearest.img, q: nearest.q }).toEqual({ cell: cell.label, ...expected });
        expect(dist(nearest.rgb, actual), `${cell.label} colour`).toBeLessThan(30);
      } else if (c.kind === 'cut') {
        // The centre instructions span the cut area; only its outer corners stay white.
        const outer = cell.row === 1 && cell.col === 1 ? tl : cell.row === 2 && cell.col === 2 ? br : null;
        if (outer) expect(Math.min(...outer), `${cell.label} outer corner should be white`).toBeGreaterThan(245);
      } else {
        expect(Math.min(...tl, ...br), `${cell.label} should be white`).toBeGreaterThan(245);
      }
    }
  });

  expect(errors).toEqual([]);
});

test('downloads a PDF with placeholders for missing images', async ({ page }) => {
  await page.goto('/');
  // Only image 2 is supplied; images 1, 3 and 4 become placeholders.
  await upload(page, 1, 'only.png', await makeImage(page, 1, 800, 800));
  await expect(page.locator('#download')).toBeEnabled();
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#download').click();
  const pdf = fs.readFileSync(await (await downloadPromise).path());

  await routePdfjs(page);
  const texts = await page.evaluate(async (b64) => {
    const pdfjs = await import(/* @vite-ignore */ `${location.origin}/__pdfjs/pdf.mjs`);
    pdfjs.GlobalWorkerOptions.workerSrc = `${location.origin}/__pdfjs/pdf.worker.mjs`;
    const doc = await pdfjs.getDocument({ data: Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)) }).promise;
    const out: { str: string; height: number }[] = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const content = await (await doc.getPage(p)).getTextContent();
      for (const i of content.items as { str?: string; height?: number }[]) {
        const str = (i.str ?? '').trim();
        if (str) out.push({ str, height: i.height ?? 0 });
      }
    }
    return out;
  }, pdf.toString('base64'));
  // Placeholder numbers are large, gluing step numbers small.
  const digits = (large: boolean) =>
    texts
      .filter((t) => /^[1-9]$/.test(t.str) && t.height > 20 === large)
      .map((t) => t.str)
      .sort();
  // Four cells each for images 1, 3 and 4.
  expect(digits(true)).toEqual(['1', '1', '1', '1', '3', '3', '3', '3', '4', '4', '4', '4']);
  // One step number per glue cell.
  expect(digits(false)).toEqual(['1', '2', '3', '4']);
  // Labels of the two alignment scales on the front.
  expect(texts.filter((t) => ['-5', '0', '+5'].includes(t.str)).map((t) => t.str).sort()).toEqual(
    ['+5', '+5', '-5', '-5', '0', '0'],
  );
  // Folding instructions in the glue cells (wrapped over several lines).
  const allText = texts.map((t) => t.str).join(' ');
  for (const fold of ['down', 'up', 'right', 'left']) {
    expect(allText).toContain(`Add glue and fold ${fold}`);
  }
  // Centre instructions, once per side.
  expect(allText.split('Then cut out this square.')).toHaveLength(3);
  expect(allText.split('First fold the sheet in half').length).toBe(3);
  expect(allText.split('in both directions.').length).toBe(3);
});

test('downloads a PDF without any images', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#download')).toBeEnabled();
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#download').click();
  expect((await downloadPromise).suggestedFilename()).toBe('infinite-card.pdf');
});

test('moves only the back page by the saved printer offset', async ({ page }) => {
  await page.goto('/');
  await page.locator('#alignment summary').click();
  await page.locator('#offset-h').fill('2');
  await page.locator('#offset-h').press('Tab');
  await page.locator('#offset-v').fill('1');
  await page.locator('#offset-v').press('Tab');

  // The offset is remembered across visits.
  await page.reload();
  await expect(page.locator('#offset-h')).toHaveValue('2');
  await expect(page.locator('#offset-v')).toHaveValue('1');
  await expect(page.locator('#alignment')).toHaveAttribute('open', '');

  const downloadPromise = page.waitForEvent('download');
  await page.locator('#download').click();
  const pdf = fs.readFileSync(await (await downloadPromise).path());

  // Find the grid outline: the darkest pixel along a row (left edge) and a column (top edge).
  await routePdfjs(page);
  const edges = await page.evaluate(
    async ({ b64, pageMm }) => {
      const pdfjs = await import(/* @vite-ignore */ `${location.origin}/__pdfjs/pdf.mjs`);
      pdfjs.GlobalWorkerOptions.workerSrc = `${location.origin}/__pdfjs/pdf.worker.mjs`;
      const doc = await pdfjs.getDocument({ data: Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)) }).promise;
      const result: { left: number; top: number }[] = [];
      for (let p = 1; p <= doc.numPages; p++) {
        const pg = await doc.getPage(p);
        const vp = pg.getViewport({ scale: 3 });
        const c = document.createElement('canvas');
        c.width = vp.width;
        c.height = vp.height;
        const ctx = c.getContext('2d')!;
        await pg.render({ canvas: c, canvasContext: ctx, viewport: vp }).promise;
        const pxPerMm = c.width / pageMm;
        // Position (mm) of the darkest pixel between 1.5 and 10 mm from the page edge,
        // along the horizontal or vertical centre line of the page.
        const darkest = (axis: 'x' | 'y') => {
          let best = { value: Infinity, mm: 0 };
          for (let mm = 1.5; mm <= 10; mm += 0.05) {
            const [x, y] = axis === 'x' ? [mm, pageMm / 2] : [pageMm / 2, mm];
            const d = ctx.getImageData(Math.round(x * pxPerMm), Math.round(y * pxPerMm), 1, 1).data;
            const value = d[0] + d[1] + d[2];
            if (value < best.value) best = { value, mm };
          }
          return best.mm;
        };
        result.push({ left: darkest('x'), top: darkest('y') });
      }
      return result;
    },
    { b64: pdf.toString('base64'), pageMm: PAGE_MM },
  );
  // Front untouched; back moved 2 mm right (mirrored reading) and 1 mm up.
  expect(edges[0].left).toBeCloseTo(MARGIN_MM, 0);
  expect(edges[0].top).toBeCloseTo(MARGIN_MM, 0);
  expect(edges[1].left).toBeCloseTo(MARGIN_MM + 2, 0);
  expect(edges[1].top).toBeCloseTo(MARGIN_MM - 1, 0);

  // Reset sets the offset back to 0 and forgets it.
  await page.locator('#offset-reset').click();
  await expect(page.locator('#offset-h')).toHaveValue('0');
  await page.reload();
  await expect(page.locator('#offset-v')).toHaveValue('0');
});

test('prints marks, icons, instructions and fold guides in pure black', async ({ page }) => {
  await page.goto('/');
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#download').click();
  const pdf = fs.readFileSync(await (await downloadPromise).path());

  await routePdfjs(page);
  // Darkest pixel in a window around each element; grey would stay well above 0.
  const darkest = await page.evaluate(
    async ({ b64, pageMm, probes }) => {
      const pdfjs = await import(/* @vite-ignore */ `${location.origin}/__pdfjs/pdf.mjs`);
      pdfjs.GlobalWorkerOptions.workerSrc = `${location.origin}/__pdfjs/pdf.worker.mjs`;
      const doc = await pdfjs.getDocument({ data: Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)) }).promise;
      const out: number[] = [];
      for (const p of probes) {
        const pg = await doc.getPage(p.page);
        const vp = pg.getViewport({ scale: 8 });
        const c = document.createElement('canvas');
        c.width = vp.width;
        c.height = vp.height;
        const ctx = c.getContext('2d')!;
        await pg.render({ canvas: c, canvasContext: ctx, viewport: vp }).promise;
        const k = c.width / pageMm;
        const [w, h] = [p.w ?? 2, p.h ?? 2];
        const d = ctx.getImageData(
          Math.round((p.x - w / 2) * k),
          Math.round((p.y - h / 2) * k),
          Math.round(w * k),
          Math.round(h * k),
        ).data;
        let min = Infinity;
        for (let i = 0; i < d.length; i += 4) min = Math.min(min, Math.max(d[i], d[i + 1], d[i + 2]));
        out.push(min);
      }
      return out;
    },
    {
      b64: pdf.toString('base64'),
      pageMm: PAGE_MM,
      probes: [
        { page: 1, x: H_SCALE_X - 2, y: SCALE_Y }, // horizontal scale, base line
        { page: 1, x: V_SCALE_X, y: SCALE_Y + 3 }, // vertical scale, base line
        { page: 2, x: PAGE_MM - H_SCALE_X, y: SCALE_Y - 1.5 }, // back line for the horizontal scale
        { page: 2, x: PAGE_MM - V_SCALE_X + 1, y: SCALE_Y }, // back line for the vertical scale
        { page: 1, x: 162.5, y: 27.5, w: 40, h: 40 }, // glue cell A4: icon, step number, instruction
        { page: 1, x: PAGE_MM / 2, y: 104, w: 12, h: 10 }, // scissors below the horizontal fold
        { page: 1, x: PAGE_MM / 2, y: 84, w: 70, h: 10 }, // folding instruction above it
        { page: 1, x: PAGE_MM / 2, y: 60, w: 1, h: 10 }, // dotted vertical fold line
        { page: 1, x: 65, y: PAGE_MM / 2, w: 10, h: 1 }, // dotted horizontal fold line
      ] as { page: number; x: number; y: number; w?: number; h?: number }[],
    },
  );
  for (const value of darkest) expect(value).toBeLessThan(20);
});

test('switches the interface to German', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-lang=de]').click();
  await expect(page.locator('h1')).toHaveText('Unendliche Grußkarte');
  await expect(page.locator('#download')).toHaveText('PDF herunterladen');
});
