import { describe, expect, it } from 'vitest';
import { MAX_SOURCE_PIXELS, RENDER_SIZE, sourceSize } from './images';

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
