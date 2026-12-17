import { describe, expect, it } from 'vitest';
import { backOf, cellContent, CUT_AREA, IMAGE_PLACEMENT, parseLabel, quarterRect, sideCells, SLOTS } from './layout';

describe('layout', () => {
  it('mirrors front and back horizontally', () => {
    expect(backOf('A1')).toBe('E4');
    expect(backOf('B2')).toBe('F3');
    expect(backOf('C3')).toBe('G2');
    expect(backOf('D4')).toBe('H1');
    for (const c of [...sideCells('front'), ...sideCells('back')]) {
      expect(backOf(backOf(c.label))).toBe(c.label);
    }
  });

  it('places every image quarter on a distinct cell', () => {
    const labels = SLOTS.flatMap((s) => [...IMAGE_PLACEMENT[s]]);
    expect(new Set(labels).size).toBe(16);
    labels.forEach((l) => expect(cellContent(l).kind).toBe('image'));
  });

  it('assigns cut, glue and blank cells as specified', () => {
    const byKind = (kind: string) =>
      [...sideCells('front'), ...sideCells('back')]
        .filter((c) => c.content.kind === kind)
        .map((c) => c.label)
        .sort();
    expect(byKind('cut')).toEqual(['B2', 'B3', 'C2', 'C3', 'F2', 'F3', 'G2', 'G3']);
    expect(byKind('glue')).toEqual(['A4', 'D1', 'E4', 'H1']);
    // The cells the glued cells are pressed onto while folding stay blank.
    expect(byKind('blank')).toEqual(['B4', 'C1', 'E3', 'H2']);
  });

  it('gives glue cells a fold direction and turns E4 and H1 upside down', () => {
    expect(cellContent('A4')).toEqual({ kind: 'glue', step: 1, fold: 'down', upsideDown: false });
    expect(cellContent('D1')).toEqual({ kind: 'glue', step: 2, fold: 'up', upsideDown: false });
    expect(cellContent('H1')).toEqual({ kind: 'glue', step: 3, fold: 'left', upsideDown: true });
    expect(cellContent('E4')).toEqual({ kind: 'glue', step: 4, fold: 'right', upsideDown: true });
  });

  it('places image quarters as seen in the folded card', () => {
    expect(IMAGE_PLACEMENT[0]).toEqual(['A2', 'A3', 'D2', 'D3']);
    expect(IMAGE_PLACEMENT[1]).toEqual(['F4', 'F1', 'G4', 'G1']);
    expect(IMAGE_PLACEMENT[2]).toEqual(['E2', 'E1', 'H4', 'H3']);
    expect(IMAGE_PLACEMENT[3]).toEqual(['A1', 'C4', 'B1', 'D4']);
  });

  it('rotates only the quarters of image 3 by 180°', () => {
    for (const slot of SLOTS) {
      for (const label of IMAGE_PLACEMENT[slot]) {
        expect(cellContent(label)).toMatchObject({ kind: 'image', slot, upsideDown: slot === 2 });
      }
    }
  });

  it('has exactly the cut cells inside the cut area on both sides', () => {
    for (const side of ['front', 'back'] as const) {
      for (const c of sideCells(side)) {
        const inside =
          c.row >= CUT_AREA.row && c.row < CUT_AREA.row + CUT_AREA.size &&
          c.col >= CUT_AREA.col && c.col < CUT_AREA.col + CUT_AREA.size;
        expect(c.content.kind === 'cut', c.label).toBe(inside);
      }
    }
  });

  it('orders the back rows E, F, G, H', () => {
    expect(parseLabel('F1')).toEqual({ side: 'back', row: 1, col: 0 });
    expect(parseLabel('G4')).toEqual({ side: 'back', row: 2, col: 3 });
  });

  it('computes quarter rectangles', () => {
    expect(quarterRect('br', 100)).toEqual({ x: 50, y: 50, size: 50 });
    expect(quarterRect('tr', 100)).toEqual({ x: 50, y: 0, size: 50 });
  });
});
