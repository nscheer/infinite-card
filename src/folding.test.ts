import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CELLS, DURATION, LAYER, poseAt, stepStart, TURN_ENDS, wrapTime } from './folding';
import { backOf, GLUE_CELLS, IMAGE_PLACEMENT, isUpsideDown, cellContent, type SlotIndex } from './layout';

const paper = CELLS.filter((c) => !c.isCut);
const centre = (m: Matrix4) => new Vector3().setFromMatrixPosition(m);

/** The cells facing the viewer: [top-left, top-right, bottom-left, bottom-right]. */
function visible(time: number) {
  const { cells } = poseAt(time);
  return [[-0.5, 0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, -0.5]].map(([x, y]) => {
    const stack = paper
      .map((c) => ({ label: c.label, m: cells.get(c.label)!, p: centre(cells.get(c.label)!) }))
      .filter(({ p }) => Math.abs(p.x - x) < 0.1 && Math.abs(p.y - y) < 0.1)
      .sort((a, b) => b.p.z - a.p.z);
    const { label, m } = stack[0];
    const front = new Vector3(0, 0, 1).transformDirection(m).z > 0;
    const shown = front ? label : backOf(label);
    const up = new Vector3(0, isUpsideDown(cellContent(shown)) ? -1 : 1, 0).transformDirection(m);
    return { shown, up: Math.round(up.y) };
  });
}

describe('folding animation', () => {
  it('shows the images in the order 1, 2, 3, 4 and 1 again, upright and complete', () => {
    const images: SlotIndex[] = [0, 1, 2, 3, 0];
    expect(TURN_ENDS).toHaveLength(images.length);
    TURN_ENDS.forEach((time, i) => {
      expect(visible(time), `after turn ${i}`).toEqual(IMAGE_PLACEMENT[images[i]].map((shown) => ({ shown, up: 1 })));
    });
  });

  it('never tears the paper: neighbouring cells stay connected at their crease', () => {
    const start = poseAt(0).cells;
    for (const a of paper) {
      for (const b of paper) {
        const [dr, dc] = [b.row - a.row, b.col - a.col];
        if (!((dr === 1 && dc === 0) || (dr === 0 && dc === 1))) continue;
        for (const end of [-0.5, 0.5]) {
          const point = dr ? new Vector3(end, -0.5, 0) : new Vector3(0.5, end, 0);
          const world = point.clone().applyMatrix4(start.get(a.label)!);
          const inB = world.applyMatrix4(start.get(b.label)!.clone().invert());
          for (let t = 0; t <= DURATION; t += 0.05) {
            const { cells } = poseAt(t);
            const gap = point.clone().applyMatrix4(cells.get(a.label)!).distanceTo(inB.clone().applyMatrix4(cells.get(b.label)!));
            expect(gap, `${a.label}-${b.label} at ${t.toFixed(2)}s`).toBeLessThan(8 * LAYER);
          }
        }
      }
    }
  });

  it('keeps glued cells together', () => {
    const pairs: [string, string][] = [['A4', 'B4'], ['D1', 'C1'], ['A1', 'A2'], ['D4', 'D3']];
    // The glue cells of the layout: A4 and D1 on the front, E4 (back of A1) and H1 (back of D4).
    expect(pairs.map(([a]) => a).sort()).toEqual(
      Object.keys(GLUE_CELLS).map((l) => (/[A-D]/.test(l) ? l : backOf(l))).sort(),
    );
    for (let t = stepStart('turn'); t <= DURATION; t += 0.05) {
      const { cells } = poseAt(t);
      for (const [a, b] of pairs) {
        expect(centre(cells.get(a)!).distanceTo(centre(cells.get(b)!)), `${a}-${b} at ${t.toFixed(2)}s`).toBeLessThan(3 * LAYER);
      }
    }
  });

  it('never jumps, also where the turning starts again', () => {
    const jump = (a: number, b: number) => {
      const [p, q] = [poseAt(a).cells, poseAt(b).cells];
      return Math.max(...paper.map((c) => centre(p.get(c.label)!).distanceTo(centre(q.get(c.label)!))));
    };
    for (let t = 0; t < DURATION; t += 0.01) expect(jump(t, t + 0.01)).toBeLessThan(0.1);
    expect(wrapTime(DURATION)).toBe(stepStart('turn'));
    expect(jump(DURATION, stepStart('turn'))).toBeLessThan(8 * LAYER);
  });
});
