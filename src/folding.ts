/**
 * The movements of the folding animation, without any drawing: where every cell of the
 * sheet is at a given time. Units are grid cells; the sheet starts flat in the xy plane with
 * its middle at the origin and its front facing the viewer (+z).
 *
 * Cells are named by their front label (A1..D4). They are rigid tiles that only ever turn
 * around the creases, like the paper does.
 */
import { Matrix4, Vector3 } from 'three';
import { CUT_CELLS, labelAt } from './layout';

/** Distance between two layers of paper (much thicker than real, to keep them apart). */
export const LAYER = 0.008;

export const STEPS = ['trim', 'crease', 'cut', 'rows', 'columns', 'turn'] as const;
export type Step = (typeof STEPS)[number];

/** How the sheet is shown: tilted backwards and turned (radians), and the camera distance. */
export interface View {
  tilt: number;
  turn: number;
  distance: number;
}

/** Progress (0..1) of everything that is not a fold. */
export interface Effects {
  /** The paper around the grid is cut off. */
  trim: number;
  /** The square in the centre is taken out. */
  cut: number;
  /** Glue on A4 and D1, then on E4 and H1. */
  glueRows: number;
  glueColumns: number;
}

interface Move {
  cells: ReadonlySet<string>;
  origin: Vector3;
  axis: Vector3;
  angle: number;
}

interface Segment {
  step: Step;
  start: number;
  duration: number;
  base: ReadonlyMap<string, Matrix4>;
  moves: Move[];
  shiftZ: number;
  viewFrom: View;
  viewTo: View;
  effect: keyof Effects | null;
}

export interface Pose {
  step: Step;
  cells: Map<string, Matrix4>;
  view: View;
  effects: Effects;
}

export const CELLS: readonly { label: string; row: number; col: number; isCut: boolean }[] = [0, 1, 2, 3].flatMap((row) =>
  [0, 1, 2, 3].map((col) => {
    const label = labelAt('front', row, col);
    return { label, row, col, isCut: CUT_CELLS.includes(label) };
  }),
);

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const QUARTER_TURN = Math.PI / 2;

// With the paper around the grid, the sheet is larger and needs more room while it turns.
const PRINTOUT: View = { tilt: 0.4, turn: 0, distance: 9.9 };
const FLAT_BACK: View = { tilt: 0.15, turn: Math.PI, distance: 9.7 };
const FLAT: View = { tilt: 0.5, turn: 0, distance: 9.2 };
const FOLDED: View = { tilt: 0, turn: 0, distance: 4.6 };
const TURNING: View = { tilt: 0.6, turn: -0.45, distance: 5.6 };

const ease = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function turned(base: Matrix4, move: Move, t: number): Matrix4 {
  const { x, y, z } = move.origin;
  return new Matrix4()
    .makeTranslation(x, y, z)
    .multiply(new Matrix4().makeRotationAxis(move.axis, move.angle * t))
    .multiply(new Matrix4().makeTranslation(-x, -y, -z))
    .multiply(base);
}

const centre = (m: Matrix4) => new Vector3().setFromMatrixPosition(m);

function buildTimeline(): Segment[] {
  const segments: Segment[] = [];
  let state = new Map(CELLS.map((c) => [c.label, new Matrix4().makeTranslation(c.col - 1.5, 1.5 - c.row, 0)]));
  let time = 0;
  let view = PRINTOUT;

  const add = (
    step: Step,
    duration: number,
    options: { moves?: Move[]; shiftZ?: number; view?: View; effect?: keyof Effects } = {},
  ) => {
    const segment: Segment = {
      step,
      start: time,
      duration,
      base: state,
      moves: options.moves ?? [],
      shiftZ: options.shiftZ ?? 0,
      viewFrom: view,
      viewTo: options.view ?? view,
      effect: options.effect ?? null,
    };
    segments.push(segment);
    state = cellsAt(segment, 1);
    view = segment.viewTo;
    time += duration;
  };

  const select = (filter: (c: Vector3) => boolean) =>
    new Set([...state].filter(([, m]) => filter(centre(m))).map(([label]) => label));
  const fold = (cells: ReadonlySet<string>, axis: Vector3, at: number, z: number, angle: number): Move => ({
    cells,
    origin: axis === X ? new Vector3(0, at, z) : new Vector3(at, 0, z),
    axis,
    angle,
  });

  // 1. Turn the printout to its back, cut out the card there, and turn it to the front again.
  add('trim', 1.3);
  add('trim', 1.4, { view: FLAT_BACK });
  add('trim', 0.4);
  add('trim', 1.6, { effect: 'trim' });
  add('trim', 1.4, { view: FLAT });

  // 2. Crease: in half, then both outer quarters, first horizontally and then vertically.
  const above = LAYER / 2;
  const there = Math.PI * 0.98; // just short of flat, so the layers stay apart
  const foldAndOpen = (moves: Move[]) => {
    add('crease', 0.9, { moves });
    add('crease', 0.7, { moves: moves.map((m) => ({ ...m, angle: -m.angle })) });
  };
  foldAndOpen([fold(select((c) => c.y > 0), X, 0, above, there)]);
  foldAndOpen([fold(select((c) => c.y > 1), X, 1, above, there), fold(select((c) => c.y < -1), X, -1, above, -there)]);
  foldAndOpen([fold(select((c) => c.x < 0), Y, 0, above, there)]);
  foldAndOpen([fold(select((c) => c.x < -1), Y, -1, above, there), fold(select((c) => c.x > 1), Y, 1, above, -there)]);

  // 3. Cut out the square in the centre.
  add('cut', 0.6);
  add('cut', 1.8, { effect: 'cut' });

  // 4. Glue A4 and D1; fold the top row down and the bottom row up.
  add('rows', 1.4, { effect: 'glueRows' });
  add('rows', 0.3);
  add('rows', 1.6, {
    moves: [
      fold(select((c) => c.y > 1), X, 1, above, Math.PI),
      fold(select((c) => c.y < -1), X, -1, above, -Math.PI),
    ],
  });

  // 5. Glue E4 and H1; fold the left and right columns to the middle, on top of the rows.
  add('columns', 1.4, { effect: 'glueColumns' });
  add('columns', 0.3);
  add('columns', 1.6, {
    moves: [
      fold(select((c) => c.x < -1), Y, -1, 1.5 * LAYER, Math.PI),
      fold(select((c) => c.x > 1), Y, 1, 1.5 * LAYER, -Math.PI),
    ],
    view: FOLDED,
  });

  // 6. Turn the card: fold both halves back, then open the front edge. This shows image 2,
  // then 3, 4 and 1 again. The slit on the front is alternately vertical and horizontal.
  const turnOver = (axis: Vector3, first: string) => {
    const firstHalf = axis === Y ? (c: Vector3) => c.x < 0 : (c: Vector3) => c.y > 0;
    const hingeZ = Math.min(...[...state].filter(([l]) => !CUT_CELLS.includes(l)).map(([, m]) => centre(m).z)) - LAYER / 2;
    const at = (z: number, cells: ReadonlySet<string>) => {
      const others = new Set([...state.keys()].filter((l) => !cells.has(l)));
      return [fold(cells, axis, 0, z, -QUARTER_TURN), fold(others, axis, 0, z, QUARTER_TURN)];
    };
    add('turn', 1.5, { moves: at(hingeZ, select(firstHalf)), shiftZ: 0.5, view: TURNING });
    // The halves now lie against each other; the hinge is at their far edge.
    add('turn', 1.5, { moves: at(hingeZ - 0.5, new Set(first.split(' '))), shiftZ: 0.5 - hingeZ, view: FOLDED });
    add('turn', 1.3);
  };
  add('turn', 1.3);
  turnOver(Y, 'A1 B1 A2 A3 C1 D1');
  turnOver(X, 'A1 A2 A3 A4 B4 C4');
  turnOver(Y, 'A1 A2 B1 C1 D1 D2');
  turnOver(X, 'A1 A2 B1 A3 A4 B4');
  return segments;
}

function cellsAt(segment: Segment, t: number): Map<string, Matrix4> {
  const cells = new Map<string, Matrix4>();
  for (const [label, base] of segment.base) {
    const move = segment.moves.find((m) => m.cells.has(label));
    const m = move ? turned(base, move, t) : base.clone();
    cells.set(label, new Matrix4().makeTranslation(0, 0, segment.shiftZ * t).multiply(m));
  }
  return cells;
}

const TIMELINE = buildTimeline();
const last = TIMELINE[TIMELINE.length - 1];

/** Length of the animation in seconds. */
export const DURATION = last.start + last.duration;

export function stepStart(step: Step): number {
  return TIMELINE.find((s) => s.step === step)!.start;
}

/** Just before the next step begins, so that the pose still belongs to this step. */
export function stepEnd(step: Step): number {
  const s = TIMELINE.filter((segment) => segment.step === step).at(-1)!;
  return s.start + s.duration - 0.001;
}

/** The end of every full turn of the card, starting with the folded card showing image 1. */
export const TURN_ENDS: readonly number[] = TIMELINE.filter((s) => s.step === 'turn' && s.moves.length === 0).map((s) => s.start);

/** The finished card, opening to image 1: the still picture before the animation is started. */
export const STILL_TIME = TURN_ENDS[4] - 0.6;

/** After the last turn, the card is back where the turning began, so it can go on forever. */
export function wrapTime(time: number): number {
  const start = stepStart('turn');
  return time < DURATION ? Math.max(0, time) : start + ((time - start) % (DURATION - start));
}

export function poseAt(time: number): Pose {
  const t = Math.min(DURATION, Math.max(0, time));
  const segment = TIMELINE.filter((s) => s.start <= t).at(-1)!;
  const progress = ease(Math.min(1, (t - segment.start) / segment.duration));
  const effects: Effects = { trim: 0, cut: 0, glueRows: 0, glueColumns: 0 };
  for (const s of TIMELINE) {
    if (s.effect && s.start <= t) effects[s.effect] = s === segment ? progress : 1;
  }
  const { viewFrom: a, viewTo: b } = segment;
  return {
    step: segment.step,
    cells: cellsAt(segment, progress),
    view: {
      tilt: mix(a.tilt, b.tilt, progress),
      turn: mix(a.turn, b.turn, progress),
      distance: mix(a.distance, b.distance, progress),
    },
    effects,
  };
}
