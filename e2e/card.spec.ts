import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { QUARTERS, sideCells, type Quarter } from '../src/layout';
import { H_SCALE_X, SCALE_Y, V_SCALE_X } from '../src/alignment';
import { stepEnd, TURN_ENDS } from '../src/folding';
import { OUTLINE_MM } from '../src/geometry';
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
      type Edge = { row: number; col: number; side: 'top' | 'bottom' | 'left' | 'right'; rgb: number[] };
      const pages: {
        size: number[];
        cells: { tl: number[]; br: number[] }[][];
        edges: Edge[];
        outline: number;
      }[] = [];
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
        // Just outside the middle of every outer cell edge: bleed (image) or white.
        const at = (xMm: number, yMm: number) =>
          [...ctx.getImageData(Math.round(xMm * pxPerMm), Math.round(yMm * pxPerMm), 1, 1).data.slice(0, 3)];
        const out = 1.5;
        const far = margin + 4 * cell;
        const edges: Edge[] = [];
        for (let i = 0; i < 4; i++) {
          const mid = margin + (i + 0.5) * cell;
          edges.push({ row: 0, col: i, side: 'top', rgb: at(mid, margin - out) });
          edges.push({ row: 3, col: i, side: 'bottom', rgb: at(mid, far + out) });
          edges.push({ row: i, col: 0, side: 'left', rgb: at(margin - out, mid) });
          edges.push({ row: i, col: 3, side: 'right', rgb: at(far + out, mid) });
        }
        // Darkest pixel just outside the top edge of the top-right cell (a glue cell on
        // both sides, so no bleed there): where the cutting outline would be.
        const d = ctx.getImageData(
          Math.round((margin + 3.5 * cell - 1) * pxPerMm),
          Math.round((margin - 1) * pxPerMm),
          Math.round(2 * pxPerMm),
          Math.round(1 * pxPerMm),
        ).data;
        let outline = Infinity;
        for (let i = 0; i < d.length; i += 4) outline = Math.min(outline, Math.max(d[i], d[i + 1], d[i + 2]));
        pages.push({ size: [pg.view[2], pg.view[3]], cells, edges, outline });
      }
      return pages;
    },
    { b64: pdf.toString('base64'), scale: RENDER_SCALE, pxPerMm, margin: MARGIN_MM, cell: CELL_MM },
  );
}

/** Open the app and switch to English, the language the tests check. */
async function openInEnglish(page: Page): Promise<void> {
  await page.goto('/');
  await page.locator('[data-lang=en]').click();
}

const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

test('uploads, crops, swaps and downloads a correctly laid out PDF', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openInEnglish(page);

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

  // Bleed: outside an image cell on the front's outer edge, the image continues (mirrored).
  // Outside other cells, and everywhere on the back, white.
  (['front', 'back'] as const).forEach((side, pageIdx) => {
    const cells = sideCells(side);
    for (const e of pages[pageIdx].edges) {
      const cell = cells.find((c) => c.row === e.row && c.col === e.col)!;
      const c = cell.content;
      if (side === 'front' && c.kind === 'image') {
        expect(dist(colorOf(imageInSlot[c.slot], c.quarter), e.rgb), `${cell.label} ${e.side} bleed`).toBeLessThan(30);
      } else {
        expect(Math.min(...e.rgb), `${cell.label} has no bleed`).toBeGreaterThan(245);
      }
    }
  });

  // Cutting outline on the back only.
  // A hairline at this rendering scale is anti-aliased to grey, but clearly not white.
  expect(pages[1].outline, 'back outline').toBeLessThan(180);
  expect(pages[0].outline, 'no outline on the front').toBeGreaterThan(245);

  expect(errors).toEqual([]);
});

test('downloads a PDF with placeholders for missing images', async ({ page }) => {
  await openInEnglish(page);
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
  await openInEnglish(page);
  await expect(page.locator('#download')).toBeEnabled();
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#download').click();
  expect((await downloadPromise).suggestedFilename()).toBe('infinite-card.pdf');
});

test('shows the printer offset with the decimal separator of the language', async ({ page }) => {
  await page.goto('/');
  await page.locator('#alignment summary').click();
  const h = page.locator('#offset-h');
  const v = page.locator('#offset-v');

  // Both separators are accepted; German shows a comma, English a point.
  await h.fill('1.5');
  await h.press('Tab');
  await expect(h).toHaveValue('1,5');
  await v.fill('-0,3');
  await v.press('Enter');
  await expect(v).toHaveValue('-0,3');
  await page.locator('[data-lang=en]').click();
  await expect(h).toHaveValue('1.5');
  await expect(v).toHaveValue('-0.3');
  await page.locator('[data-lang=de]').click();

  // Buttons and arrow keys change the value in 0.5 mm steps.
  await page.getByRole('button', { name: 'Waagerechte Skala: erhöhen' }).click();
  await expect(h).toHaveValue('2');
  await h.press('ArrowDown');
  await expect(h).toHaveValue('1,5');
  await page.getByRole('button', { name: 'Senkrechte Skala: verringern' }).click();
  await expect(v).toHaveValue('-0,8');

  await page.reload();
  await expect(h).toHaveValue('1,5');
  await expect(v).toHaveValue('-0,8');
});

test('moves only the back page by the saved printer offset', async ({ page }) => {
  await openInEnglish(page);
  await page.locator('#alignment summary').click();
  await page.locator('#offset-h').fill('2');
  await page.locator('#offset-h').press('Tab');
  await page.locator('#offset-v').fill('1');
  await page.locator('#offset-v').press('Tab');

  // The offset is remembered across visits.
  await page.reload();
  await page.locator('[data-lang=en]').click();
  await expect(page.locator('#offset-h')).toHaveValue('2');
  await expect(page.locator('#offset-v')).toHaveValue('1');
  await expect(page.locator('#alignment')).toHaveAttribute('open', '');

  const downloadPromise = page.waitForEvent('download');
  await page.locator('#download').click();
  const pdf = fs.readFileSync(await (await downloadPromise).path());

  // Find marks with a known position: the darkest pixel along a short line.
  // Front: the top-left crosshair. Back: the cutting outline and the two alignment lines.
  await routePdfjs(page);
  const found = await page.evaluate(
    async ({ b64, pageMm, scans }) => {
      const pdfjs = await import(/* @vite-ignore */ `${location.origin}/__pdfjs/pdf.mjs`);
      pdfjs.GlobalWorkerOptions.workerSrc = `${location.origin}/__pdfjs/pdf.worker.mjs`;
      const doc = await pdfjs.getDocument({ data: Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)) }).promise;
      const canvases: CanvasRenderingContext2D[] = [];
      for (let p = 1; p <= doc.numPages; p++) {
        const pg = await doc.getPage(p);
        const vp = pg.getViewport({ scale: 3 });
        const c = document.createElement('canvas');
        c.width = vp.width;
        c.height = vp.height;
        const ctx = c.getContext('2d')!;
        await pg.render({ canvas: c, canvasContext: ctx, viewport: vp }).promise;
        canvases.push(ctx);
      }
      return scans.map((s) => {
        const ctx = canvases[s.page - 1];
        const k = ctx.canvas.width / pageMm;
        let best = { value: Infinity, mm: 0 };
        for (let mm = s.from; mm <= s.to; mm += 0.05) {
          const [x, y] = s.axis === 'x' ? [mm, s.at] : [s.at, mm];
          const d = ctx.getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data;
          const value = d[0] + d[1] + d[2];
          if (value < best.value) best = { value, mm };
        }
        return best.mm;
      });
    },
    {
      b64: pdf.toString('base64'),
      pageMm: PAGE_MM,
      scans: [
        // Front, top-left crosshair (centre 2.5 mm from both edges): its vertical arm, then its horizontal arm.
        { page: 1, axis: 'x', at: 1, from: 1, to: 4 },
        { page: 1, axis: 'y', at: 1, from: 1, to: 4 },
        // Back outline, left edge: scan along x beside H1 (a glue cell, no bleed).
        { page: 2, axis: 'x', at: MARGIN_MM + 3.5 * CELL_MM - 1, from: MARGIN_MM - 3, to: MARGIN_MM + 4 },
        // Back outline, top edge: scan along y above E4 (a glue cell, no bleed).
        { page: 2, axis: 'y', at: MARGIN_MM + 3.5 * CELL_MM + 2, from: MARGIN_MM - 5, to: MARGIN_MM + 3 },
        // Back, line for the horizontal scale (vertical line): scan along x.
        { page: 2, axis: 'x', at: SCALE_Y - 1.5, from: PAGE_MM - H_SCALE_X - 4, to: PAGE_MM - H_SCALE_X + 4 },
        // Back, line for the vertical scale (horizontal line): scan along y.
        { page: 2, axis: 'y', at: PAGE_MM - V_SCALE_X + 1, from: SCALE_Y - 4, to: SCALE_Y + 4 },
      ] as { page: number; axis: 'x' | 'y'; at: number; from: number; to: number }[],
    },
  );
  // Front untouched; back moved 2 mm right (mirrored reading) and 1 mm up.
  expect(found[0]).toBeCloseTo(2.5, 0);
  expect(found[1]).toBeCloseTo(2.5, 0);
  // The outline's centre lies half a line width outside the grid edge.
  expect(found[2]).toBeCloseTo(MARGIN_MM - OUTLINE_MM / 2 + 2, 0);
  expect(found[3]).toBeCloseTo(MARGIN_MM - OUTLINE_MM / 2 - 1, 0);
  expect(found[4]).toBeCloseTo(PAGE_MM - H_SCALE_X + 2, 0);
  expect(found[5]).toBeCloseTo(SCALE_Y - 1, 0);

  // Reset sets the offset back to 0 and forgets it.
  await page.locator('#offset-reset').click();
  await expect(page.locator('#offset-h')).toHaveValue('0');
  await page.reload();
  await page.locator('[data-lang=en]').click();
  await expect(page.locator('#offset-v')).toHaveValue('0');
});

test('prints marks, icons, instructions and fold guides in pure black', async ({ page }) => {
  await openInEnglish(page);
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

/** Fire a paste event carrying an image file, as Ctrl+V / Cmd+V would. */
async function pasteImage(page: Page, png: Buffer): Promise<void> {
  await page.evaluate((b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const data = new DataTransfer();
    data.items.add(new File([bytes], 'image.png', { type: 'image/png' }));
    document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }));
  }, png.toString('base64'));
}

test('pastes images with Ctrl+V into the hovered or next empty card', async ({ page }) => {
  await openInEnglish(page);
  await page.mouse.move(0, 0); // not over any card
  const thumbs = (i: number) => page.locator('.slot').nth(i).locator('.thumb canvas');

  // Square image: goes into the first empty card, no crop dialog.
  await pasteImage(page, await makeImage(page, 0, 600, 600));
  await expect(thumbs(0)).toBeVisible();
  await expect(page.locator('dialog.crop-dialog')).toHaveCount(0);
  await expect(page.locator('.slot-title').nth(0)).toHaveText('Pasted image');

  // Non-square image: opens the crop dialog first, then fills the next empty card.
  await pasteImage(page, await makeImage(page, 1, 900, 500));
  await expect(page.locator('dialog.crop-dialog[open]')).toBeVisible();
  await page.locator('dialog.crop-dialog [data-act=apply]').click();
  await expect(thumbs(1)).toBeVisible();

  // Pointing at a card highlights it and pastes into that card, even if earlier cards are empty.
  await page.locator('.slot').nth(3).hover();
  await expect(page.locator('.slot').nth(3)).toHaveCSS('border-left-color', 'rgb(194, 90, 124)'); // its colour
  await expect(page.locator('.slot').nth(2)).not.toHaveCSS('border-left-color', 'rgb(90, 164, 105)');
  await pasteImage(page, await makeImage(page, 2, 600, 600));
  await expect(thumbs(3)).toBeVisible();
  await expect(thumbs(2)).toHaveCount(0);
});

test('pastes an image with the Paste button of a card', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', "Playwright's WebKit on Linux reads back an empty clipboard item");
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openInEnglish(page);
  const png = await makeImage(page, 3, 600, 600);
  await page.evaluate(async (b64) => {
    const blob = new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'image/png' });
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
  }, png.toString('base64'));
  await page.locator('.slot').nth(2).getByRole('button', { name: 'Paste' }).click();
  await expect(page.locator('.slot').nth(2).locator('.thumb canvas')).toBeVisible();
  await expect(page.locator('.slot-title').nth(2)).toHaveText('Pasted image');
});

test('keeps the card height when an image is added, with edit and remove on the image', async ({ page }) => {
  await openInEnglish(page);
  const card = page.locator('.slot').nth(0);
  const before = (await card.boundingBox())!.height;
  const previewTop = (await page.locator('.previews').boundingBox())!.y;

  await upload(page, 0, 'one.png', await makeImage(page, 0, 600, 600));
  await expect(card.locator('.thumb canvas')).toBeVisible();
  expect((await card.boundingBox())!.height).toBe(before);
  expect((await page.locator('.previews').boundingBox())!.y).toBe(previewTop);
  await expect(card.locator('.actions button')).toHaveCount(3);

  // The edit button on the image opens the editor.
  await card.getByRole('button', { name: 'Edit' }).click();
  await expect(page.locator('dialog.crop-dialog[open]')).toBeVisible();
  await page.locator('dialog.crop-dialog [data-act=cancel]').click();

  // Remove button on the image empties the card.
  await card.getByRole('button', { name: 'Remove' }).click();
  await expect(card.locator('.thumb canvas')).toHaveCount(0);
  expect((await card.boundingBox())!.height).toBe(before);
});

test('turns an image in the crop editor', async ({ page }) => {
  await openInEnglish(page);
  const card = page.locator('.slot').nth(0);
  const dialog = page.locator('dialog.crop-dialog');
  // The quarters of the image on the card, as indexes into QUARTERS (TL, TR, BL, BR).
  const quarters = async () => {
    const colors = await card.locator('.thumb canvas').evaluate((el) => {
      const ctx = (el as HTMLCanvasElement).getContext('2d')!;
      return [[80, 80], [240, 80], [80, 240], [240, 240]].map(([x, y]) => [...ctx.getImageData(x, y, 1, 1).data.slice(0, 3)]);
    });
    return colors.map((rgb) => QUARTERS.findIndex((q) => dist(colorOf(0, q), rgb) < 30));
  };
  await upload(page, 0, 'wide.png', await makeImage(page, 0, 1600, 1000));
  await dialog.getByRole('button', { name: 'Rotate' }).click();
  await dialog.locator('[data-act=apply]').click();
  expect(await quarters()).toEqual([2, 0, 3, 1]); // one turn clockwise

  // Opened again, the editor continues from there.
  await card.getByRole('button', { name: 'Edit' }).click();
  await dialog.getByRole('button', { name: 'Rotate' }).click();
  await dialog.locator('[data-act=apply]').click();
  expect(await quarters()).toEqual([3, 2, 1, 0]);

  // Dragging follows the pointer in the turned image: the image is wide, so after a third
  // turn it only moves vertically. Dragging it far down shows its top end, beyond the square.
  await card.getByRole('button', { name: 'Edit' }).click();
  await dialog.getByRole('button', { name: 'Rotate' }).click();
  const box = (await dialog.locator('canvas').boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 200, y + 250, { steps: 4 });
  await page.mouse.up();
  await dialog.locator('[data-act=apply]').click();
  // The top 30% (300 of 1000 px) is now the black border, followed by the top-right quarter.
  const pixel = (px: number, py: number) =>
    card.locator('.thumb canvas').evaluate(
      (el, [px, py]) => [...(el as HTMLCanvasElement).getContext('2d')!.getImageData(px, py, 1, 1).data.slice(0, 3)],
      [px, py],
    );
  expect(Math.max(...(await pixel(120, 80)))).toBeLessThan(10);
  expect(dist(await pixel(120, 180), colorOf(0, QUARTERS[1]))).toBeLessThan(30);
});

test('fills a square with a plain colour instead of an image', async ({ page }) => {
  await openInEnglish(page);
  const card = page.locator('.slot').nth(0);
  const dialog = page.locator('dialog.crop-dialog');
  const colors = dialog.getByRole('group', { name: 'Background colour' });
  const before = (await card.boundingBox())!.height;
  const thumb = () =>
    card.locator('.thumb canvas').evaluate((el) => [
      ...(el as HTMLCanvasElement).getContext('2d')!.getImageData(50, 50, 1, 1).data.slice(0, 3),
    ]);

  await card.getByRole('button', { name: 'Colour' }).click();
  await colors.getByRole('button', { name: '#c8373f' }).click();
  await dialog.locator('[data-act=apply]').click();
  expect(await thumb()).toEqual([0xc8, 0x37, 0x3f]);
  await expect(card.locator('.slot-title')).toHaveText('Plain colour');
  await expect(card.locator('.thumb-note')).toHaveCount(0);
  expect((await card.boundingBox())!.height).toBe(before);

  // Changing it starts with the current colour; any colour can be picked.
  await card.getByRole('button', { name: 'Edit' }).click();
  await expect(colors.getByRole('button', { name: '#c8373f' })).toHaveAttribute('aria-pressed', 'true');
  await colors.getByLabel('Other colour').fill('#123456');
  await dialog.locator('[data-act=apply]').click();
  expect(await thumb()).toEqual([0x12, 0x34, 0x56]);

  // It replaces a photo and is printed like one: image 1 is on F4, F1, G4 and G1.
  await upload(page, 1, 'photo.png', await makeImage(page, 1, 800, 800));
  await expect(page.locator('.slot').nth(1).locator('.thumb canvas')).toBeVisible();
  await page.locator('.slot').nth(1).getByRole('button', { name: 'Colour' }).click();
  await dialog.locator('[data-act=cancel]').click();
  await expect(page.locator('.slot-title').nth(1)).toHaveText('photo.png');
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#download').click();
  const pages = await samplePdf(page, fs.readFileSync(await (await downloadPromise).path()));
  for (const [row, col] of [[1, 3], [1, 0], [2, 3], [2, 0]]) {
    const { tl, br } = pages[1].cells[row][col];
    expect(dist(tl, [0x12, 0x34, 0x56])).toBeLessThan(6);
    expect(dist(br, [0x12, 0x34, 0x56])).toBeLessThan(6);
  }
});

test('puts text on an image, and moves and changes it later', async ({ page }) => {
  await openInEnglish(page);
  const card = page.locator('.slot').nth(0);
  const dialog = page.locator('dialog.crop-dialog');
  // Bounding box of the white letters on the black card, as fractions of its side.
  const letters = () =>
    card.locator('.thumb canvas').evaluate((el) => {
      const { width: w, height: h } = el as HTMLCanvasElement;
      const d = (el as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, w, h).data;
      const box = { left: 1, right: 0, top: 1, bottom: 0 };
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (d[(y * w + x) * 4] < 128) continue;
          box.left = Math.min(box.left, x / w);
          box.right = Math.max(box.right, x / w);
          box.top = Math.min(box.top, y / h);
          box.bottom = Math.max(box.bottom, y / h);
        }
      }
      return box;
    });

  // On a dark colour, the text is white by itself.
  await card.getByRole('button', { name: 'Colour' }).click();
  await dialog.getByRole('group', { name: 'Background colour' }).getByRole('button', { name: '#222222' }).click();
  await expect(dialog.locator('.text-style')).toBeHidden();
  await dialog.getByLabel('Text', { exact: true }).fill('HHHH');
  await dialog.locator('[data-act=apply]').click();
  const centred = await letters();
  expect((centred.left + centred.right) / 2).toBeCloseTo(0.5, 1);
  expect((centred.top + centred.bottom) / 2).toBeCloseTo(0.5, 1);

  // Drag it to the top left corner: it stops inside the square.
  await card.getByRole('button', { name: 'Edit' }).click();
  await expect(dialog.getByLabel('Text', { exact: true })).toHaveValue('HHHH');
  const box = (await dialog.locator('canvas').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 5, box.y + 5, { steps: 5 });
  await page.mouse.up();
  await dialog.getByRole('button', { name: 'Elegant' }).click();
  await dialog.locator('[data-act=apply]').click();
  const moved = await letters();
  expect(moved.left).toBeGreaterThan(0.03);
  expect(moved.left).toBeLessThan(0.08);
  expect(moved.bottom).toBeLessThan(0.25);

  // Without any text left, nothing is drawn.
  await card.getByRole('button', { name: 'Edit' }).click();
  await expect(dialog.getByRole('button', { name: 'Elegant' })).toHaveAttribute('aria-pressed', 'true');
  await dialog.getByLabel('Text', { exact: true }).fill(' ');
  await dialog.locator('[data-act=apply]').click();
  expect((await letters()).right).toBe(0);
});

test('builds its fonts into the page', async ({ page }) => {
  await openInEnglish(page);
  await page.locator('.slot').nth(0).getByRole('button', { name: 'Colour' }).click();
  await expect(page.locator('dialog.crop-dialog')).toBeVisible();
  const loaded = await page.evaluate(() => [...document.fonts].map((f) => `${f.family} ${f.status}`).sort());
  expect(loaded).toEqual(['card-elegant loaded', 'card-plain loaded', 'card-script loaded']);
});

test('warns about images with too few pixels', async ({ page }) => {
  await openInEnglish(page);
  const card = page.locator('.slot').nth(0);
  const note = card.locator('.thumb-note');
  const before = (await card.boundingBox())!.height;
  await upload(page, 0, 'small.png', await makeImage(page, 0, 400, 400));
  await expect(note).toHaveText('Low resolution: may print blurry');
  await expect(note).toHaveAttribute('title', /400 × 400 pixels/);
  expect((await card.boundingBox())!.height).toBe(before);
  await expect(page.locator('#download')).toBeEnabled();

  // A large image is fine until it is zoomed in too far.
  await upload(page, 1, 'large.png', await makeImage(page, 1, 1200, 1200));
  const large = page.locator('.slot').nth(1);
  await expect(large.locator('.thumb canvas')).toBeVisible();
  await expect(large.locator('.thumb-note')).toHaveCount(0);
  await large.getByRole('button', { name: 'Edit' }).click();
  const dialog = page.locator('dialog.crop-dialog');
  await expect(dialog.locator('.low-resolution')).toBeEmpty();
  const height = (await dialog.boundingBox())!.height;
  await dialog.getByLabel('Zoom').fill('4');
  await expect(dialog.locator('.low-resolution')).toContainText('may print blurry');
  expect((await dialog.boundingBox())!.height).toBe(height);
  await dialog.locator('[data-act=apply]').click();
  await expect(large.locator('.thumb-note')).toBeVisible();
});

test('keeps the file inputs in the page and accepts the same file twice', async ({ page }) => {
  await openInEnglish(page);
  const png = await makeImage(page, 0, 600, 600);
  const card = page.locator('.slot').nth(1);
  for (let round = 0; round < 2; round++) {
    const chooser = page.waitForEvent('filechooser');
    await card.locator('.thumb').click();
    const input = (await chooser).element();
    // iOS can drop an input outside the page; a leftover value would hide a repeated choice.
    expect(await input.evaluate((el) => [el.isConnected, (el as HTMLInputElement).value])).toEqual([true, '']);
    await (await chooser).setFiles({ name: 'same.png', mimeType: 'image/png', buffer: png });
    await expect(card.locator('.thumb canvas')).toBeVisible();
    expect(await input.evaluate((el) => el.isConnected)).toBe(true);
    await card.getByRole('button', { name: 'Remove' }).click();
    await expect(card.locator('.thumb canvas')).toHaveCount(0);
  }
});

test('shows a loading state and scales large photos down', async ({ page }) => {
  // Hold back decoding until released, and record every bitmap.
  await page.addInitScript(() => {
    const w = window as unknown as { release: () => void; bitmaps: { size: number; bitmap: ImageBitmap }[] };
    const gate = new Promise<void>((resolve) => (w.release = resolve));
    const original = window.createImageBitmap.bind(window) as (...args: unknown[]) => Promise<ImageBitmap>;
    w.bitmaps = [];
    window.createImageBitmap = (async (...args: unknown[]) => {
      await gate;
      const bitmap = await original(...args);
      w.bitmaps.push({ size: bitmap.width * bitmap.height, bitmap });
      return bitmap;
    }) as typeof window.createImageBitmap;
  });
  await openInEnglish(page);
  const card = page.locator('.slot').nth(0);
  const before = (await card.boundingBox())!.height;
  await upload(page, 0, 'photo.png', await makeImage(page, 0, 5712, 4284));
  await expect(card.locator('.thumb')).toHaveText('Loading…');
  await expect(page.locator('#download')).toBeDisabled();
  expect((await card.boundingBox())!.height).toBe(before);

  await page.evaluate(() => (window as unknown as { release: () => void }).release());
  await page.locator('dialog.crop-dialog [data-act=apply]').click();
  await expect(card.locator('.thumb canvas')).toBeVisible();
  await expect(page.locator('#download')).toBeEnabled();

  // The full-size bitmap is freed (closed bitmaps have size 0), the small one is kept until removal.
  const state = () =>
    page.evaluate(() =>
      (window as unknown as { bitmaps: { size: number; bitmap: ImageBitmap }[] }).bitmaps.map((b) => [b.size, b.bitmap.width > 0]),
    );
  const [full, kept] = await state();
  expect(full).toEqual([5712 * 4284, false]);
  expect(kept[0]).toBeLessThanOrEqual(7_000_000);
  expect(kept[1]).toBe(true);
  await card.getByRole('button', { name: 'Remove' }).click();
  expect((await state())[1][1]).toBe(false);
});

/** Pretend to be a phone whose share sheet fails with the given errors, one per call (null: works). */
async function fakeShare(page: Page, results: (string | null)[]): Promise<void> {
  await page.addInitScript((results) => {
    const w = window as unknown as { shared: unknown[] };
    w.shared = [];
    const matchMedia = window.matchMedia.bind(window);
    window.matchMedia = (q) => (q === '(pointer: coarse)' ? ({ matches: true } as MediaQueryList) : matchMedia(q));
    navigator.canShare = () => true;
    navigator.share = async (data) => {
      const file = data!.files![0];
      const head = new TextDecoder().decode((await file.arrayBuffer()).slice(0, 5));
      w.shared.push({ keys: Object.keys(data!), name: file.name, type: file.type, head });
      const error = results.shift();
      if (error) throw new DOMException('', error);
    };
  }, results);
}
const shared = (page: Page) => page.evaluate(() => (window as unknown as { shared: unknown[] }).shared);
const SHARED_PDF = { keys: ['files'], name: 'infinite-card.pdf', type: 'application/pdf', head: '%PDF-' };

test('shares only the PDF file on phones, and closing the share sheet is no error', async ({ page }) => {
  await fakeShare(page, [null, 'AbortError']);
  let downloads = 0;
  page.on('download', () => downloads++);
  await openInEnglish(page);
  const btn = page.locator('#download');
  for (const count of [1, 2]) {
    await expect(btn).toHaveText('Save or print PDF');
    await btn.click();
    await expect.poll(async () => (await shared(page)).length).toBe(count);
  }
  expect(await shared(page)).toEqual([SHARED_PDF, SHARED_PDF]);
  await expect(btn).toHaveText('Save or print PDF');
  await expect(page.locator('#error')).toBeHidden();
  expect(downloads).toBe(0);
});

test('asks for another tap if sharing is refused, then falls back to a download', async ({ page }) => {
  await fakeShare(page, ['NotAllowedError', 'NotAllowedError', 'NotAllowedError']);
  await openInEnglish(page);
  const btn = page.locator('#download');
  await btn.click();
  await expect(btn).toHaveText('PDF ready – tap to share');
  // Changing the card discards the finished PDF.
  await page.locator('.alignment summary').click();
  await page.locator('#offset-h').fill('1');
  await page.locator('#offset-h').blur();
  await expect(btn).toHaveText('Save or print PDF');

  await btn.click();
  await expect(btn).toHaveText('PDF ready – tap to share');
  const download = page.waitForEvent('download');
  await btn.click();
  expect((await download).suggestedFilename()).toBe('infinite-card.pdf');
  await expect(btn).toHaveText('Save or print PDF');
});

test('starts in German, switches to English and back', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  // DE, the default, is the left button.
  await expect(page.locator('.lang-switch button')).toHaveText(['DE', 'EN']);
  await expect(page.locator('h1')).toHaveText('Unendliche Grußkarte');
  await expect(page.locator('#download')).toHaveText('PDF herunterladen');
  await page.locator('[data-lang=en]').click();
  await expect(page.locator('h1')).toHaveText('Infinite Greeting Card');
  await page.locator('[data-lang=de]').click();
  await expect(page.locator('#download')).toHaveText('PDF herunterladen');
});

test('shows the version, commit and build date at the bottom right', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#build-info')).toHaveText(/^v\d+\.\d+\.\d+ · [0-9a-f]{7,}(-dirty)? · \d{4}-\d{2}-\d{2}$/);
  const { version } = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  await expect(page.locator('#build-info')).toContainText(`v${version} `);
  await expect(page.locator('#build-info a')).toHaveAttribute('href', new RegExp(`/releases/tag/v${version}$`));
  await expect(page.locator('#build-info')).toHaveCSS('text-align', 'right');
});

test('plays the folding animation with the card\'s images', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openInEnglish(page);
  for (let i = 0; i < 4; i++) {
    await upload(page, i, `${i}.png`, await makeImage(page, i, 800, 800));
    await expect(page.locator('.slot').nth(i).locator('.thumb canvas')).toBeVisible();
  }
  const canvas = page.locator('#fold-canvas');
  const slider = page.locator('#fold-time');
  const current = page.locator('#fold-steps [aria-current=step]');
  await canvas.scrollIntoViewIfNeeded();

  // It does not start by itself, but shows a still picture.
  await page.waitForTimeout(300);
  await expect(slider).toHaveValue('0');
  await expect(current).toHaveCount(0);
  await page.getByRole('button', { name: 'Play the animation' }).click();
  await expect(page.locator('#fold-start')).toBeHidden();
  await expect(current).toContainText('cut out the card from the back');
  await expect.poll(async () => Number(await slider.inputValue())).toBeGreaterThan(0.2);

  // Choosing a step plays only that step; the play button then goes on with the next one.
  await page.getByRole('button', { name: 'Cut out the square' }).click();
  await expect(page.locator('#fold-play')).toHaveText('Pause');
  await expect(page.locator('#fold-play')).toHaveText('Play');
  await expect(current).toContainText('Cut out the square');
  expect(Number(await slider.inputValue())).toBeCloseTo(stepEnd('cut'), 1);
  await page.locator('#fold-play').click();
  await expect(current).toContainText('Put glue on 1 and 2');

  // The finished card shows image 1, then 2, 3, 4 and 1 again: compare its four quarters.
  for (const [turn, image] of [0, 1, 2, 3, 0].entries()) {
    await slider.fill(String(Math.round((TURN_ENDS[turn] + 0.5) * 100) / 100));
    await expect(page.locator('#fold-play')).toHaveText('Play');
    const png = (await canvas.screenshot()).toString('base64');
    const colors = await page.evaluate(async (b64) => {
      const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      return [[0.42, 0.42], [0.62, 0.42], [0.42, 0.62], [0.62, 0.62]].map(([x, y]) => [
        ...ctx.getImageData(Math.round(x * img.width), Math.round(y * img.height), 1, 1).data.slice(0, 3),
      ]);
    }, png);
    const all = [0, 1, 2, 3].flatMap((img) => QUARTERS.map((q) => ({ img, q, rgb: colorOf(img, q) })));
    const seen = colors.map((rgb) => all.reduce((a, b) => (dist(b.rgb, rgb) < dist(a.rgb, rgb) ? b : a)));
    expect(seen.map(({ img, q }) => `${img}-${q}`), `after turn ${turn}`).toEqual(QUARTERS.map((q) => `${image}-${q}`));
  }
  expect(errors).toEqual([]);
});

test('lists the folding steps without WebGL', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type.startsWith('webgl') ? null : (original as (...a: unknown[]) => unknown).call(this, type, ...rest);
    } as typeof original;
  });
  await openInEnglish(page);
  await page.locator('#folding').scrollIntoViewIfNeeded();
  await expect(page.locator('#fold-unavailable')).toBeVisible();
  await expect(page.locator('#fold-canvas')).toBeHidden();
  await expect(page.locator('#fold-start')).toBeHidden();
  await expect(page.locator('#fold-steps li')).toHaveCount(6);
});

test('contains the licences of the libraries', async ({ page }) => {
  const html = await (await page.request.get('/')).text();
  for (const notice of ['© 2026 Nicolai Scheer', 'three.js authors', 'Andrew Dillon', 'Permission is hereby granted']) {
    expect(html).toContain(notice);
  }
});

test('links to the source code', async ({ page }) => {
  await page.goto('/');
  const link = page.getByRole('link', { name: 'Quellcode auf GitHub' });
  await expect(link).toHaveAttribute('href', 'https://github.com/nscheer/infinite-card');
});

test('follows the device between light and dark mode until another one is chosen', async ({ page }) => {
  const background = () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  const light = 'rgb(246, 244, 240)';
  const dark = 'rgb(26, 25, 23)';
  await page.emulateMedia({ colorScheme: 'dark' });
  await openInEnglish(page);
  expect(await background()).toBe(dark);

  // Nothing chosen yet: changes of the device apply at once.
  await page.emulateMedia({ colorScheme: 'light' });
  await expect.poll(background).toBe(light);

  await page.getByRole('button', { name: 'Switch to dark mode' }).click();
  await expect(page.getByRole('button', { name: 'Switch to light mode' })).toBeVisible();
  expect(await background()).toBe(dark);
  await page.reload();
  expect(await background()).toBe(dark);

  // Back to the device's setting: the page follows it again.
  await page.locator('#theme').click();
  expect(await background()).toBe(light);
  await page.reload();
  expect(await background()).toBe(light);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(background).toBe(dark);

  // A chosen light mode stays, whatever the device does.
  await page.locator('#theme').click();
  await page.reload();
  expect(await background()).toBe(light);
});

test('links to the imprint and the privacy declaration on the website only', async ({ page, context }, info) => {
  await openInEnglish(page);
  await expect(page.locator('#legal-links')).toBeHidden();

  const details = {
    LEGAL_NAME: 'Erika Muster & Co',
    LEGAL_STREET: 'Musterweg 1',
    LEGAL_POSTCODE: '12345',
    LEGAL_CITY: 'Musterstadt',
    LEGAL_EMAIL: 'erika@example.org',
  };
  const folder = info.outputPath();
  fs.mkdirSync(folder, { recursive: true });
  const build = (env: Record<string, string>) =>
    execFileSync(process.execPath, ['deploy/legal.mjs', folder], { env, stdio: 'pipe' });
  expect(() => build({ ...details, LEGAL_STREET: '' })).toThrow('{{LEGAL_STREET}}');
  expect(fs.existsSync(`${folder}/imprint.html`)).toBe(false);
  build(details);

  // Serve the built files as the website.
  await context.route('https://www.infinite-card.de/**', (route) => {
    const name = new URL(route.request().url()).pathname.slice(1);
    return route.fulfill({ path: name ? `${folder}/${name}` : 'dist/index.html', contentType: 'text/html' });
  });
  await page.goto('https://www.infinite-card.de/');
  const links = page.locator('#legal-links a');
  await expect(links).toHaveText(['Impressum', 'Datenschutz']);
  await page.locator('[data-lang=en]').click();
  await expect(links).toHaveText(['Imprint', 'Privacy']);
  await page.locator('[data-lang=de]').click();
  for (const [link, heading] of [
    ['Impressum', 'Impressum'],
    ['Datenschutz', 'Datenschutzerklärung'],
  ]) {
    const opened = context.waitForEvent('page');
    await page.getByRole('link', { name: link }).click();
    const legal = await opened;
    await expect(legal.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    await expect(legal.getByText('Erika Muster & Co')).toBeVisible();
    await expect(legal.getByText('12345 Musterstadt')).toBeVisible();
    await expect(legal.getByRole('link', { name: 'erika@example.org' })).toHaveAttribute('href', 'mailto:erika@example.org');
    expect(await legal.content()).not.toContain('{{');
    await legal.close();
  }
});
