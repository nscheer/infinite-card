import { describe, expect, it } from 'vitest';
import { isLowResolution, MAX_SOURCE_PIXELS, RENDER_SIZE, sourceSize, turnVector, type Background } from './images';

describe('sourceSize', () => {
  it('keeps small images unchanged', () => {
    expect(sourceSize(1600, 1200)).toEqual({ width: 1600, height: 1200 });
  });

  it.each([
    ['24 MP photo', 5712, 4284],
    ['48 MP photo', 6048, 8064],
    ['panorama', 16000, 4000],
  ])('scales a %s down, keeping its shape and print resolution', (_name, w, h) => {
    const s = sourceSize(w, h);
    expect(s.width * s.height).toBeLessThanOrEqual(MAX_SOURCE_PIXELS);
    expect(s.width / s.height).toBeCloseTo(w / h, 2);
    expect(Math.min(s.width, s.height)).toBeGreaterThanOrEqual(RENDER_SIZE);
  });

  it('keeps square images square', () => {
    const s = sourceSize(5001, 5001);
    expect(s.width).toBe(s.height);
  });
});

describe('isLowResolution', () => {
  it('warns below 150 dpi (532 px for 9 cm)', () => {
    const crop = (size: number): Background => ({
      kind: 'photo',
      source: {} as ImageBitmap,
      crop: { x: 0, y: 0, size, turns: 0 },
    });
    expect(isLowResolution(crop(531))).toBe(true);
    expect(isLowResolution(crop(532))).toBe(false);
    expect(isLowResolution(crop(531.9999))).toBe(false); // rounding errors from zooming
    expect(isLowResolution({ kind: 'color', color: '#ffffff' })).toBe(false);
  });
});

describe('turnVector', () => {
  it('turns clockwise, with y pointing down', () => {
    expect(turnVector(3, 5, 0)).toEqual({ x: 3, y: 5 });
    expect(turnVector(3, 5, 1)).toEqual({ x: -5, y: 3 });
    expect(turnVector(3, 5, 2)).toEqual({ x: -3, y: -5 });
    expect(turnVector(3, 5, 3)).toEqual({ x: 5, y: -3 });
  });

  it('turns back with negative turns', () => {
    for (const n of [0, 1, 2, 3]) {
      const v = turnVector(3, 5, n);
      expect(turnVector(v.x, v.y, -n)).toEqual({ x: 3, y: 5 });
    }
  });
});
