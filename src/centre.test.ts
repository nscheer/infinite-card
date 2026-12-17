import { describe, expect, it } from 'vitest';
import { centreLayout, CENTRE_TEXTS_EN } from './centre';

// Half a unit per character is enough to exercise the layout.
const measure = (s: string, size: number) => s.length * size * 0.5;

describe('centreLayout', () => {
  const size = 90;
  const l = centreLayout(size, CENTRE_TEXTS_EN, measure, measure);

  it('draws the horizontal fold across the whole area, through its centre', () => {
    expect(l.cross.segments[0]).toEqual({ x1: 0, y1: size / 2, x2: size, y2: size / 2 });
  });

  it('keeps the folding text above and the icon and cutting text below the horizontal fold', () => {
    const lastFoldBaseline = l.fold.lines[l.fold.lines.length - 1].y;
    expect(lastFoldBaseline).toBeLessThan(size / 2);
    expect(l.iconY).toBeGreaterThan(size / 2);
    expect(l.cut.lines[0].y).toBeGreaterThan(l.iconY + l.iconSize);
  });

  it('runs the vertical fold through the centre from edge to edge, pausing for content', () => {
    const vertical = l.cross.segments.slice(1);
    vertical.forEach((s) => expect(s.x1).toBe(size / 2));
    expect(vertical[0].y1).toBe(0);
    expect(vertical[vertical.length - 1].y2).toBe(size);
    // One short piece crosses the horizontal fold.
    expect(vertical.some((s) => s.y1 < size / 2 && s.y2 > size / 2)).toBe(true);
  });
});
