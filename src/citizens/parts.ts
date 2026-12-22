/**
 * Body-part and accessory geometry for one Gunther (rest pose, +z forward, feet on y=0).
 * Vertex-colour convention: WHITE = "takes the per-instance tint", anything else is baked.
 * Arms/legs are authored hanging from their pivot at the origin; everything else in absolute coordinates.
 */
import * as THREE from 'three';
import { ball, band, box, brim, cone, cyl, merge, piece, type PieceOpts } from './shapes';
import { HEAD_Y, buildHair } from './hair';
import { CELL_SPAN } from './atlas';

export const NECK_Y = 1.46;
export const SHOULDER = { x: 0.27, y: 1.43 };
export const HIP = { x: 0.1, y: 0.88 };
export type Slot = 'head' | 'torso' | 'armR' | 'armL';

const DARK = 0x1a1a1f;

export function torsoGeo() {
  const g = box(0.44, 0.58, 0.25, { y: 1.17 });
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.01 + uv.getX(i) * (CELL_SPAN - 0.02), 0.01 + uv.getY(i) * (CELL_SPAN - 0.02));
  return g;
}

export const tieGeo = () =>
  merge([
    box(0.075, 0.06, 0.04, { y: 1.42, z: 0.125 }),
    box(0.09, 0.26, 0.025, { y: 1.27, z: 0.127 }),
    box(0.075, 0.075, 0.025, { y: 1.1, z: 0.127, rz: Math.PI / 4 }),
  ]);

export const headGeo = () =>
  merge([
    box(0.3, 0.3, 0.3, { y: HEAD_Y }),
    box(0.045, 0.06, 0.05, { y: HEAD_Y - 0.03, z: 0.17 }), // nose
    box(0.03, 0.08, 0.06, { x: 0.165, y: HEAD_Y, z: -0.01 }),
    box(0.03, 0.08, 0.06, { x: -0.165, y: HEAD_Y, z: -0.01 }), // ears
    box(0.055, 0.055, 0.012, { x: 0.075, y: HEAD_Y + 0.035, z: 0.153, color: DARK }),
    box(0.055, 0.055, 0.012, { x: -0.075, y: HEAD_Y + 0.035, z: 0.153, color: DARK }), // dot eyes
    box(0.12, 0.02, 0.012, { y: HEAD_Y - 0.1, z: 0.153, color: 0x3a2a2a }), // flat mouth
    box(0.075, 0.016, 0.012, { x: 0.075, y: HEAD_Y + 0.095, z: 0.153, color: 0x6b5a3a, rz: 0.12 }),
    box(0.075, 0.016, 0.012, { x: -0.075, y: HEAD_Y + 0.095, z: 0.153, color: 0x6b5a3a, rz: -0.12 }), // brows
    box(0.1, 0.1, 0.1, { y: NECK_Y - 0.02 }),
  ]);

export const armGeo = () => box(0.125, 0.5, 0.125, { y: -0.25 });
export const handGeo = () => box(0.105, 0.11, 0.105, { y: -0.555 });
export const legGeo = () =>
  merge([
    box(0.16, 0.8, 0.17, { y: -0.4 }),
    box(0.165, 0.09, 0.28, { y: -0.835, z: 0.055, color: DARK }),
  ]);

export const hairGeo = (kind: 'normal' | 'odd' | 'toque') => buildHair(kind);

/** Hair shrunk and moved: dog/pigeon/taxi variants of "that haircut". */
export function hairAt(kind: 'normal' | 'odd' | 'toque', s: number, x: number, y: number, z: number, ry = 0) {
  const g = buildHair(kind);
  g.translate(0, -HEAD_Y, 0);
  g.rotateY(ry);
  g.scale(s, s, s);
  g.translate(x, y, z);
  return g;
}

/* ───────────────────────── accessories ───────────────────────── */

export interface AccDef {
  slot: Slot;
  tint: 'accent' | 'hat' | 'fixed';
  build: () => THREE.BufferGeometry;
}

const o = (x: number, y: number, z: number, extra: PieceOpts = {}): PieceOpts => ({ x, y, z, ...extra });
const Y = HEAD_Y;

/** Open-topped dome: the hair rises out of the hole. */
function dome(rOut: number, rHole: number, h: number, y: number, brimR: number, z = 0) {
  const pts = [
    new THREE.Vector2(brimR, 0), new THREE.Vector2(brimR, 0.015), new THREE.Vector2(rOut, 0.02),
    new THREE.Vector2(rOut * 0.97, h * 0.55), new THREE.Vector2(rHole, h), new THREE.Vector2(rHole - 0.01, h),
  ];
  return piece(new THREE.LatheGeometry(pts, 12), { y, z });
}

export const ACCESSORIES: Record<string, AccDef> = {
  apron: {
    slot: 'torso', tint: 'accent',
    build: () => merge([box(0.42, 0.44, 0.03, o(0, 1.02, 0.13)), box(0.06, 0.2, 0.02, o(0, 1.35, 0.125)), box(0.45, 0.04, 0.27, o(0, 1.2, 0, { color: 0xffffff }))]),
  },
  /** The Gunther uniform: a mustard apron, whoever he is today. */
  guntherapron: {
    slot: 'torso', tint: 'fixed',
    build: () => merge([
      box(0.43, 0.46, 0.03, o(0, 1.0, 0.135, { color: 0xd9a21b })),
      box(0.3, 0.14, 0.032, o(0, 1.3, 0.134, { color: 0xd9a21b })),
      box(0.045, 0.2, 0.026, o(-0.09, 1.4, 0.128, { color: 0xb9850f })),
      box(0.045, 0.2, 0.026, o(0.09, 1.4, 0.128, { color: 0xb9850f })),
      box(0.45, 0.035, 0.27, o(0, 1.18, 0, { color: 0xb9850f })),
      box(0.2, 0.1, 0.034, o(0, 0.95, 0.15, { color: 0xc4920f })),
    ]),
  },
  /** Round glasses: two thin rings and a bridge. */
  roundglasses: {
    slot: 'head', tint: 'fixed',
    build: () => {
      const f: THREE.BufferGeometry[] = [];
      for (const s of [-1, 1]) f.push(piece(new THREE.TorusGeometry(0.052, 0.008, 5, 14), { x: s * 0.078, y: Y + 0.035, z: 0.163, color: 0x1f1b16 }));
      f.push(box(0.05, 0.01, 0.014, o(0, Y + 0.05, 0.163, { color: 0x1f1b16 })));
      f.push(box(0.012, 0.012, 0.3, o(0.135, Y + 0.05, 0.02, { color: 0x1f1b16 })), box(0.012, 0.012, 0.3, o(-0.135, Y + 0.05, 0.02, { color: 0x1f1b16 })));
      return merge(f);
    },
  },
  badge: { slot: 'torso', tint: 'fixed', build: () => merge([box(0.075, 0.085, 0.02, o(-0.13, 1.28, 0.13, { color: 0xffd43b, rz: 0.1 })), box(0.03, 0.03, 0.022, o(-0.13, 1.28, 0.132, { color: 0xfff3a0 }))]) },
  satchel: {
    slot: 'torso', tint: 'accent',
    build: () => merge([box(0.05, 0.78, 0.02, o(0, 1.15, 0.135, { rz: 0.62 })), box(0.05, 0.78, 0.02, o(0, 1.15, -0.135, { rz: 0.62 })), box(0.3, 0.24, 0.12, o(-0.28, 0.9, 0.0))]),
  },
  camera: {
    slot: 'torso', tint: 'fixed',
    build: () => merge([box(0.13, 0.085, 0.07, o(0, 1.16, 0.17, { color: 0x2a2a2e })), cyl(0.032, 0.036, 0.05, 8, o(0, 1.16, 0.22, { rx: Math.PI / 2, color: 0x8a8f98 })), box(0.02, 0.2, 0.012, o(0.09, 1.3, 0.13, { color: 0x1a1a1f, rz: 0.25 })), box(0.02, 0.2, 0.012, o(-0.09, 1.3, 0.13, { color: 0x1a1a1f, rz: -0.25 }))]),
  },
  bag: { slot: 'torso', tint: 'accent', build: () => merge([box(0.24, 0.11, 0.09, o(0, 0.93, 0.15)), box(0.46, 0.03, 0.26, o(0, 0.96, 0, { color: 0x222226 }))]) },

  cap: {
    slot: 'head', tint: 'hat',
    build: () => merge([...band(Y + 0.12, 0.07, 0xffffff, 0.17, 0.167, 0.03), box(0.34, 0.05, 0.2, o(0, Y + 0.17, -0.07)), box(0.28, 0.025, 0.14, o(0, Y + 0.1, 0.23, { rx: 0.15 }))]),
  },
  hardhat: { slot: 'head', tint: 'hat', build: () => merge([dome(0.2, 0.11, 0.17, Y + 0.08, 0.26), box(0.03, 0.17, 0.5, o(0, Y + 0.18, 0, { color: 0xffffff }))]) },
  strawhat: { slot: 'head', tint: 'hat', build: () => merge([dome(0.19, 0.1, 0.12, Y + 0.1, 0.46), brim(0.19, 0.2, 0.05, 12, { y: Y + 0.12, color: 0xd94f4f })]) },
  beret: { slot: 'head', tint: 'hat', build: () => ball(0.22, 10, 6, o(-0.04, Y + 0.17, -0.07, { sy: 0.36, rz: 0.22 })) },
  headband: { slot: 'head', tint: 'hat', build: () => merge([...band(Y + 0.06, 0.07, 0xffffff, 0.17, 0.167, 0.03), box(0.04, 0.07, 0.04, o(0.19, Y + 0.06, -0.12, { rz: 0.3 }))]) },
  shades: { slot: 'head', tint: 'fixed', build: () => merge([box(0.27, 0.06, 0.03, o(0, Y + 0.035, 0.16, { color: 0x0b0b10 })), box(0.02, 0.03, 0.3, o(0.15, Y + 0.05, 0, { color: 0x0b0b10 })), box(0.02, 0.03, 0.3, o(-0.15, Y + 0.05, 0, { color: 0x0b0b10 }))]) },
  glasses: {
    slot: 'head', tint: 'fixed',
    build: () => {
      const f: THREE.BufferGeometry[] = [];
      for (const s of [-1, 1]) {
        const x = s * 0.075, c = 0x5a3b22;
        f.push(box(0.1, 0.012, 0.02, o(x, Y + 0.07, 0.16, { color: c })), box(0.1, 0.012, 0.02, o(x, Y, 0.16, { color: c })));
        f.push(box(0.012, 0.07, 0.02, o(x - 0.05, Y + 0.035, 0.16, { color: c })), box(0.012, 0.07, 0.02, o(x + 0.05, Y + 0.035, 0.16, { color: c })));
      }
      f.push(box(0.04, 0.012, 0.02, o(0, Y + 0.05, 0.16, { color: 0x5a3b22 })));
      return merge(f);
    },
  },
  mustache: { slot: 'head', tint: 'fixed', build: () => merge([box(0.15, 0.032, 0.03, o(0, Y - 0.062, 0.168, { color: 0x4a3626 })), box(0.03, 0.05, 0.03, o(0.085, Y - 0.08, 0.165, { color: 0x4a3626, rz: 0.3 })), box(0.03, 0.05, 0.03, o(-0.085, Y - 0.08, 0.165, { color: 0x4a3626, rz: -0.3 }))]) },

  mug: { slot: 'armR', tint: 'accent', build: () => merge([cyl(0.04, 0.036, 0.09, 8, o(0, -0.6, 0.02)), box(0.012, 0.05, 0.03, o(0.05, -0.6, 0.02, { color: 0xeeeeee }))]) },
  briefcase: { slot: 'armR', tint: 'hat', build: () => merge([box(0.06, 0.28, 0.4, o(0.02, -0.76, 0)), box(0.04, 0.05, 0.16, o(0.02, -0.58, 0, { color: 0x222226 }))]) },
  cane: {
    slot: 'armR', tint: 'fixed',
    build: () => merge([cyl(0.016, 0.016, 0.86, 6, o(0.0, -1.0, 0.05, { color: 0x6b4a2b })), box(0.04, 0.035, 0.12, o(0, -0.57, 0.02, { color: 0x6b4a2b }))]),
  },
  balloon: {
    slot: 'armR', tint: 'accent',
    build: () => merge([cyl(0.004, 0.004, 1.2, 4, o(0, 0.05, 0.02, { color: 0xeeeeee })), ball(0.2, 10, 8, o(0, 0.8, 0.02, { sy: 1.2 })), cone(0.03, 0.05, 6, o(0, 0.55, 0.02, { rx: Math.PI }))]),
  },
  cone: {
    slot: 'armL', tint: 'fixed',
    build: () => merge([cone(0.1, 0.3, 10, o(0, -0.72, 0.06, { color: 0xff7a00 })), box(0.24, 0.025, 0.24, o(0, -0.87, 0.06, { color: 0xff7a00 })), cyl(0.06, 0.07, 0.03, 10, o(0, -0.74, 0.06, { color: 0xffffff }))]),
  },
};
