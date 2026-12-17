import { describe, expect, it } from 'vitest';
import { alignmentMarks, backShift, clampOffset, H_SCALE_X, SCALE_Y, V_SCALE_X } from './alignment';
import { PAGE_MM } from './geometry';

describe('alignment', () => {
  it('limits and rounds offsets', () => {
    expect(clampOffset({ h: 7, v: -9 })).toEqual({ h: 5, v: -5 });
    expect(clampOffset({ h: 1.234, v: NaN })).toEqual({ h: 1.2, v: 0 });
  });

  it('moves the back page against the offset read on the front', () => {
    // Back line appears 2 mm right and 1 mm below zero on the front scales:
    // seen from the back, it must move right (mirrored) and up.
    expect(backShift({ h: 2, v: 1 })).toEqual({ dx: 2, dy: -1 });
  });

  it('puts the back lines exactly behind the zero ticks', () => {
    const [h, v] = alignmentMarks('back');
    if (h.kind !== 'line' || v.kind !== 'line') throw new Error('expected lines');
    // Horizontal-scale marker: vertical line behind the zero tick.
    expect(PAGE_MM - h.x1).toBe(H_SCALE_X);
    expect(h.x1).toBe(h.x2);
    // Vertical-scale marker: horizontal line at the zero tick's height, behind the scale.
    expect(v.y1).toBe(SCALE_Y);
    expect(v.y2).toBe(SCALE_Y);
    const [a, b] = [PAGE_MM - v.x2, PAGE_MM - v.x1];
    expect(a).toBeLessThan(V_SCALE_X);
    expect(b).toBeGreaterThan(V_SCALE_X);
  });

  it('labels the front scales from -5 to +5', () => {
    const labels = alignmentMarks('front').flatMap((m) => (m.kind === 'text' ? [m.text] : []));
    expect(labels).toEqual(['-5', '0', '+5', '-5', '0', '+5']);
  });
});
