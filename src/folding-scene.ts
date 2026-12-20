/** Draws the folding animation with Three.js: paper, glue, light and shadow. */
import {
  AmbientLight,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  MirroredRepeatWrapping,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three';
import { CELLS, LAYER, type Pose } from './folding';
import { BLEED_MM, GRID_MM, MARGIN_MM, OUTLINE_MM } from './geometry';
import type { Side } from './layout';

const PAPER_PX = 1024;
const GLUE_PX = 256;
const GLUE_COLOR = '#f2b632';
const MM = 4 / GRID_MM; // one millimetre in grid cells

export type DrawPaper = (canvas: HTMLCanvasElement, side: Side, size: number) => void;

/** One grid cell showing its part of a 4x4 sheet. */
function cellGeometry(row: number, col: number): BufferGeometry {
  const g = new PlaneGeometry(1, 1);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (col + uv.getX(i)) / 4, (3 - row + uv.getY(i)) / 4);
  return g;
}

/** A zigzag line of glue that is drawn from 0 to 1. */
class Glue {
  readonly material: MeshBasicMaterial;
  private readonly canvas = document.createElement('canvas');
  private readonly texture: CanvasTexture;
  private drawn = -1;

  constructor() {
    this.canvas.width = this.canvas.height = GLUE_PX;
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.material = new MeshBasicMaterial({ map: this.texture, transparent: true, depthWrite: false });
  }

  draw(progress: number): void {
    if (progress === this.drawn) return;
    this.drawn = progress;
    const ctx = this.canvas.getContext('2d')!;
    ctx.clearRect(0, 0, GLUE_PX, GLUE_PX);
    if (progress > 0) {
      const rows = 6;
      const points = Array.from({ length: rows }, (_, i) => [i % 2 ? 0.85 : 0.15, 0.15 + (0.7 * i) / (rows - 1)]);
      let left = progress * (rows - 1);
      ctx.beginPath();
      ctx.moveTo(points[0][0] * GLUE_PX, points[0][1] * GLUE_PX);
      for (let i = 1; i < rows && left > 0; i++, left--) {
        const f = Math.min(1, left);
        const [a, b] = [points[i - 1], points[i]];
        ctx.lineTo((a[0] + (b[0] - a[0]) * f) * GLUE_PX, (a[1] + (b[1] - a[1]) * f) * GLUE_PX);
      }
      ctx.lineWidth = GLUE_PX * 0.07;
      ctx.lineCap = ctx.lineJoin = 'round';
      ctx.strokeStyle = GLUE_COLOR;
      ctx.globalAlpha = 0.85;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    this.texture.needsUpdate = true;
  }
}

export class FoldingScene {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(32, 1, 0.5, 40);
  /** Turned as a whole to show the sheet from different sides. */
  private readonly sheet = new Group();
  private readonly cells = new Map<string, Group>();
  private readonly margins: { group: Group; dx: number; dy: number }[] = [];
  private readonly marginMaterials: (MeshStandardMaterial | MeshBasicMaterial)[] = [];
  private readonly paper: Record<Side, { canvas: HTMLCanvasElement; texture: CanvasTexture }>;
  private readonly cutMaterials: MeshStandardMaterial[];
  private readonly glueRows = new Glue();
  private readonly glueColumns = new Glue();
  private size = 0;

  /** Throws if the browser has no WebGL. */
  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;

    const texture = () => {
      const c = document.createElement('canvas');
      const t = new CanvasTexture(c);
      t.colorSpace = SRGBColorSpace;
      t.wrapS = t.wrapT = MirroredRepeatWrapping; // beyond the grid: the bleed
      t.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      return { canvas: c, texture: t };
    };
    this.paper = { front: texture(), back: texture() };
    const material = (side: Side, transparent = false) =>
      new MeshStandardMaterial({ map: this.paper[side].texture, roughness: 0.9, transparent });
    const materials = { front: material('front'), back: material('back') };
    const cut = { front: material('front', true), back: material('back', true) };
    this.cutMaterials = [cut.front, cut.back];

    for (const { label, row, col, isCut } of CELLS) {
      const group = new Group();
      group.matrixAutoUpdate = false;
      const m = isCut ? cut : materials;
      const front = new Mesh(cellGeometry(row, col), m.front);
      const back = new Mesh(cellGeometry(row, 3 - col), m.back);
      back.rotation.y = Math.PI;
      for (const mesh of [front, back]) {
        mesh.castShadow = mesh.receiveShadow = true;
        group.add(mesh);
      }
      this.sheet.add(group);
      this.cells.set(label, group);
    }
    this.addGlue('A4', this.glueRows, 1);
    this.addGlue('D1', this.glueRows, 1);
    this.addGlue('A1', this.glueColumns, -1); // E4
    this.addGlue('D4', this.glueColumns, -1); // H1
    this.addMargins();
    this.scene.add(this.sheet);

    this.scene.add(new AmbientLight('#ffffff', 1.8));
    const sun = new DirectionalLight('#fffaf2', 1.6);
    sun.position.set(-2.5, 5, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 18 });
    sun.shadow.normalBias = 0.02;
    sun.shadow.radius = 4;
    this.scene.add(sun);

    const wall = new Mesh(new PlaneGeometry(30, 30), new ShadowMaterial({ color: new Color('#6b5d45'), opacity: 0.22 }));
    wall.position.z = -2.4;
    wall.receiveShadow = true;
    this.scene.add(wall);
  }

  private addGlue(cell: string, glue: Glue, side: 1 | -1): void {
    const mesh = new Mesh(new PlaneGeometry(1, 1), glue.material);
    mesh.position.z = (side * LAYER) / 4;
    if (side < 0) mesh.rotation.y = Math.PI;
    this.cells.get(cell)!.add(mesh);
  }

  /** The strips of paper around the grid, with the bleed on the front and the black cutting line on the back. */
  private addMargins(): void {
    const paper = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, transparent: true });
    const ink = new MeshBasicMaterial({ color: '#000000', transparent: true });
    const image = new MeshStandardMaterial({ map: this.paper.front.texture, roughness: 0.9, transparent: true });
    this.marginMaterials.push(paper, ink, image);
    const margin = MARGIN_MM * MM;
    const bleed = BLEED_MM * MM;
    const line = Math.max(OUTLINE_MM * MM, 0.02); // thicker than real, to be visible
    const strip = (length: number, dx: number, dy: number) => {
      const group = new Group();
      const size = (thickness: number) => (dx ? ([thickness, length] as const) : ([length, thickness] as const));
      for (const back of [false, true]) {
        const mesh = new Mesh(new PlaneGeometry(...size(margin)), paper);
        mesh.position.set(dx * (2 + margin / 2), dy * (2 + margin / 2), 0);
        if (back) mesh.rotation.y = Math.PI;
        group.add(mesh);
      }
      // The bleed is a mirror image of the grid's edge; the texture repeats that way.
      const strip = new PlaneGeometry(...(dx ? [bleed, 4] : [4 + 2 * bleed, bleed]));
      strip.translate(dx * (2 + bleed / 2), dy * (2 + bleed / 2), 0.004);
      const { position, uv } = strip.attributes;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (position.getX(i) + 2) / 4, (position.getY(i) + 2) / 4);
      group.add(new Mesh(strip, image));
      const edge = new Mesh(new PlaneGeometry(...(dx ? [line, 4 + 2 * line] : [4 + 2 * line, line])), ink);
      edge.position.set(dx * (2 + line / 2), dy * (2 + line / 2), -0.004);
      edge.rotation.y = Math.PI;
      group.add(edge);
      this.sheet.add(group);
      this.margins.push({ group, dx, dy });
    };
    strip(4 + 2 * margin, 0, 1);
    strip(4 + 2 * margin, 0, -1);
    strip(4, 1, 0);
    strip(4, -1, 0);
  }

  drawPaper(draw: DrawPaper): void {
    for (const side of ['front', 'back'] as const) {
      const { canvas, texture } = this.paper[side];
      draw(canvas, side, PAPER_PX);
      texture.needsUpdate = true;
    }
  }

  /** Draw the card; `tilt` and `turn` are added by dragging. */
  render(pose: Pose, dragged: { tilt: number; turn: number }): void {
    const size = Math.round(this.canvas.clientWidth * Math.min(2, window.devicePixelRatio || 1));
    if (size !== this.size && size > 0) {
      this.size = size;
      this.renderer.setSize(size, size, false);
    }
    const { view, effects } = pose;
    this.sheet.rotation.set(-view.tilt + dragged.tilt, view.turn + dragged.turn, 0);
    this.camera.position.z = view.distance * 1.15;

    for (const { label, isCut } of CELLS) {
      const group = this.cells.get(label)!;
      group.matrix.copy(pose.cells.get(label)!);
      if (isCut) {
        // The square rises out of the sheet, moves aside and fades.
        group.visible = effects.cut < 1;
        group.matrix.elements[12] += effects.cut ** 2 * 1.5;
        group.matrix.elements[14] += effects.cut * 1.6;
      }
    }
    const cutOpacity = Math.min(1, 2 - 2 * effects.cut);
    for (const m of this.cutMaterials) m.opacity = cutOpacity;
    for (const { group, dx, dy } of this.margins) {
      group.visible = effects.trim < 1;
      group.position.set(dx * effects.trim * 0.9, dy * effects.trim * 0.9, 0);
    }
    for (const m of this.marginMaterials) m.opacity = Math.min(1, 2 - 2 * effects.trim);
    this.glueRows.draw(effects.glueRows);
    this.glueColumns.draw(effects.glueColumns);
    this.renderer.render(this.scene, this.camera);
  }
}
