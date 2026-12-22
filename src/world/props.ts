/**
 * Street furniture. All of it is small, so it is welded into the `kit`
 * buffer (one draw call, no shadow casting) — except nothing: there are no
 * exceptions, the trees too.
 */
import * as THREE from 'three';
import { BLOCK, CENTRES, HALF, LINE, OUTER_WALK, R, WALK, WALK_Y, streetName, type Layout, type Stub } from './layout';
import { IRON, POLE, TREES } from './palette';
import { F_NX, F_NY, F_PX, F_PY, Geo, WHITE, ball, cyl, frame, mul, pose, rgb, sub, type RGB } from './geom';
import { putHair } from './hair';
import { inFrame, type Ctx } from './ctx';

const HB = BLOCK / 2;
const LAMP: RGB = [1, 0.86, 0.6];
const POOL: RGB = [0.5, 0.38, 0.2];

function lampUnit(): THREE.BufferGeometry {
  const g = new Geo();
  const P = rgb(POLE);
  cyl(g, 0, 0, 0, 0.2, 0.16, 0.14, P, 8);
  cyl(g, 0, 0.14, 0, 0.1, 0.07, 4.2, P, 8);
  cyl(g, 0, 4.3, 0, 0.12, 0.12, 0.08, P, 8);
  sub(g, frame(0, 4.94, 0), () => g.addGeometry(new THREE.ConeGeometry(0.3, 0.24, 4), P));
  ball(g, 0, 5.14, 0, 0.05, P, 6);
  return g.build();
}

function hydrantUnit(): THREE.BufferGeometry {
  const g = new Geo();
  const O = rgb(0xd9622b);
  const D = mul(O, 0.7);
  cyl(g, 0, 0, 0, 0.2, 0.17, 0.07, D, 8);
  cyl(g, 0, 0.07, 0, 0.15, 0.14, 0.48, O, 8);
  cyl(g, 0, 0.55, 0, 0.17, 0.17, 0.05, D, 8);
  sub(g, frame(0, 0.6, 0, 0, 1, 0.8, 1), () => g.addGeometry(new THREE.SphereGeometry(0.14, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), O));
  cyl(g, 0, 0.7, 0, 0.05, 0.05, 0.07, D, 6);
  for (const s of [-1, 1]) sub(g, pose(s * 0.2, 0.38, 0, 0, 0, Math.PI / 2), () => g.addGeometry(new THREE.CylinderGeometry(0.07, 0.07, 0.14, 6), D));
  sub(g, pose(0, 0.4, 0.17, Math.PI / 2), () => g.addGeometry(new THREE.CylinderGeometry(0.085, 0.085, 0.1, 6), D));
  return g.build();
}

/** Faces +z. */
function benchUnit(): THREE.BufferGeometry {
  const g = new Geo();
  const WD = rgb(0x8a5a36);
  const IR = rgb(IRON);
  for (let i = 0; i < 3; i++) g.box(-0.95, 0.43, -0.2 + i * 0.15, 0.95, 0.48, -0.08 + i * 0.15, WD);
  for (let i = 0; i < 2; i++) g.box(-0.95, 0.68 + i * 0.18, -0.3, 0.95, 0.8 + i * 0.18, -0.25, WD);
  for (const x of [-0.85, 0.85]) {
    g.box(x - 0.03, 0, -0.22, x + 0.03, 0.43, 0.2, IR);
    g.box(x - 0.03, 0.43, -0.32, x + 0.03, 1.0, -0.22, IR);
  }
  return g.build();
}

/** Three silhouettes of street tree. Flat-shaded blobs on a stick. */
function treeUnit(k: number): () => THREE.BufferGeometry {
  return () => {
    const g = new Geo();
    const leaf = rgb(TREES[k % 3]);
    const leaf2 = rgb(TREES[(k + 1) % 3]);
    cyl(g, 0, 0, 0, 0.2, 0.13, 2.3, rgb(0x5a3d28), 5);
    const blobs: [number, number, number, number][] =
      k === 0
        ? [[0, 3.6, 0, 1.7], [0.9, 3, 0.4, 1.2], [-0.8, 3.1, -0.5, 1.25], [0.1, 4.7, -0.2, 1.1]]
        : k === 1
          ? [[0, 3.9, 0, 1.9], [-0.7, 3, 0.6, 1.2], [0.8, 3.2, -0.6, 1.15]]
          : [[0, 3.3, 0, 1.5], [0, 4.5, 0, 1.25], [0, 5.5, 0, 0.95]];
    blobs.forEach((b, i) => {
      const tall = k === 2 ? 1.15 : 0.9;
      sub(g, frame(b[0], b[1], b[2], i, b[3], b[3] * tall, b[3]), () => g.addGeometry(new THREE.IcosahedronGeometry(1, 0), i % 2 ? leaf2 : leaf));
    });
    return g.build();
  };
}

function newsUnit(col: number): THREE.BufferGeometry {
  const g = new Geo();
  g.box(-0.2, 0, -0.22, 0.2, 0.04, 0.22, rgb(IRON));
  g.box(-0.23, 0.03, -0.25, 0.23, 1.05, 0.25, rgb(col));
  g.box(-0.25, 1.05, -0.27, 0.25, 1.1, 0.2, mul(rgb(col), 0.7), { faces: F_PY | F_PX | F_NX });
  return g.build();
}

/** Every name a street blade can carry (the sign atlas needs the list up front). */
export function streetNames(L: Layout): string[] {
  const out: string[] = ['Dead End Pl'];
  for (const x of L.lines) {
    for (const z of L.lines) {
      if (x === 0 && z === 0) continue;
      out.push(streetName('z', x, z), streetName('x', z, x));
    }
  }
  for (const s of L.stubs) out.push(streetName(s.axis, s.at, s.side * HALF));
  return out;
}

export function buildProps(c: Ctx): void {
  const city = c.city;
  const L = city.layout;
  const kit = c.g.kit;
  const sb = c.g.signB;
  const rnd = c.rng;
  const lamp = c.batch('lamp', lampUnit);
  const hydrant = c.batch('hydrant', hydrantUnit);
  const bench = c.batch('bench', benchUnit);
  const trees = [0, 1, 2].map((k) => c.batch(`tree${k}`, treeUnit(k)));
  const newsCols = [0x2d5fa8, 0xc23b2a, 0xd9a93f];
  const newsBoxes = newsCols.map((col) => c.batch(`news${col}`, () => newsUnit(col)));
  const soil = rgb(0x4a3626);
  const edge = [CENTRES[0], -CENTRES[0]];

  // what the player bumps into; `top` marks the low ones a jump can clear or land on
  const post = (x: number, z: number, r: number, h?: number): void => {
    c.props.push({ minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r, ...(h === undefined ? {} : { top: WALK_Y + h }) });
  };
  const lampAt = (x: number, z: number): void => {
    post(x, z, 0.22);
    lamp.at(x, WALK_Y, z);
    c.g.glow.box(x - 0.15, WALK_Y + 4.38, z - 0.15, x + 0.15, WALK_Y + 4.82, z + 0.15, LAMP);
    c.lamps.push({ x, y: WALK_Y + 4.6, z });
    c.g.pool.face([x - 6.5, WALK_Y + 0.03, z + 6.5, x + 6.5, WALK_Y + 0.03, z + 6.5, x + 6.5, WALK_Y + 0.03, z - 6.5, x - 6.5, WALK_Y + 0.03, z - 6.5], POOL, [0, 0, 1, 1]);
  };
  const treeAt = (x: number, z: number): void => {
    kit.box(x - 0.7, WALK_Y - 0.01, z - 0.7, x + 0.7, WALK_Y + 0.004, z + 0.7, soil, { faces: F_PY });
    post(x, z, 0.32);
    trees[Math.floor(rnd.next() * 3)].at(x, WALK_Y, z, rnd.next() * 6.28, rnd.range(0.85, 1.2));
  };
  const benchAt = (x: number, z: number, ry: number): void => {
    // every bench stands square to the axes: a quarter turn swaps its long side. The seat is 0.48 high.
    const sideways = Math.abs(Math.sin(ry)) > 0.5;
    const hx = sideways ? 0.34 : 1.0;
    const hz = sideways ? 1.0 : 0.34;
    c.props.push({ minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz, top: WALK_Y + 0.5 });
    bench.at(x, WALK_Y, z, ry);
  };

  // every block: a lamp mid-side ×4, two hydrants, now and then a pair of news boxes
  for (const b of L.blocks) {
    const wS = edge.includes(b.cz) ? OUTER_WALK : WALK;
    const wN = edge.includes(b.cz) ? OUTER_WALK : WALK;
    const wE = edge.includes(b.cx) ? OUTER_WALK : WALK;
    const wW = edge.includes(b.cx) ? OUTER_WALK : WALK;
    lampAt(b.cx, b.cz + HB + wS - 0.5);
    lampAt(b.cx, b.cz - HB - wN + 0.5);
    lampAt(b.cx + HB + wE - 0.5, b.cz);
    lampAt(b.cx - HB - wW + 0.5, b.cz);
    post(b.cx - HB - 0.45, b.cz - HB - wN + 0.5, 0.24, 0.72);
    post(b.cx + HB + 0.45, b.cz + HB + wS - 0.5, 0.24, 0.72);
    hydrant.at(b.cx - HB - 0.45, WALK_Y, b.cz - HB - wN + 0.5, 0);
    hydrant.at(b.cx + HB + 0.45, WALK_Y, b.cz + HB + wS - 0.5, Math.PI);
    if (rnd.next() < 0.4) {
      const k = Math.floor(rnd.next() * 3);
      for (let i = 0; i < 2; i++) {
        const x = b.cx - HB + 2.4 + i * 0.6;
        const z = b.cz + HB + wS - 0.7;
        post(x, z, 0.2);
        newsBoxes[(k + i) % 3].at(x, WALK_Y, z);
        sb.plate(x - 0.17, WALK_Y + 0.46, x + 0.17, WALK_Y + 0.98, z + 0.251, c.tiles.s.news);
      }
    }
  }

  // street trees along the two main streets, and around the plaza lawns
  for (const axis of ['x', 'z'] as const) {
    for (const sgn of [-1, 1]) {
      for (const base of [54, 96]) {
        for (let k = 0; k < 3; k++) {
          const along = sgn * (base + k * 8.5);
          for (const side of [-1, 1]) treeAt(axis === 'z' ? side * 6.5 : along, axis === 'z' ? along : side * 6.5);
        }
      }
    }
  }
  for (const [x, z] of [[-31, -28], [-31, -14], [-21, -29.5], [31, -28], [31, -14], [21, -29.5], [31, 28], [31, 14], [21, 29.5], [-31, 28], [-30.5, 21.5], [-18.5, 16]]) treeAt(x, z);
  for (const x of [-31, 31]) {
    for (const z of [-31, -11, 11, 31]) lampAt(x, z);
  }
  for (const x of [-11, 11]) {
    for (const z of [-31, 31]) lampAt(x, z);
  }
  for (const [x, z, ry] of [
    [-25, -13.4, Math.PI],
    [-17, -13.4, Math.PI],
    [17, -13.4, Math.PI],
    [25, -13.4, Math.PI],
    [17, 13.4, 0],
    [25, 13.4, 0],
    [-24.6, 14.4, Math.PI],
    [-21.4, 14.4, Math.PI],
    [12, 19.5, -Math.PI / 2],
    [-12.5, 19.5, Math.PI / 2],
  ]) {
    benchAt(x, z, ry);
  }

  // street blades at every intersection; the dead end says so
  const blade = (x: number, z: number, y: number, name: string, ry: number): void => {
    const t = c.tiles.street[name];
    if (!t) return;
    inFrame(c, frame(x, 0, z, ry), () => {
      kit.box(-0.8, y - 0.13, -0.015, 0.8, y + 0.13, 0.015, WHITE, { faces: F_PY | F_NY | F_PX | F_NX });
      sb.plate(-0.8, y - 0.13, 0.8, y + 0.13, 0.015, t);
      sb.plateBack(-0.8, y - 0.13, 0.8, y + 0.13, -0.015, t);
    });
  };
  const isDead = (s: Stub): boolean => s.axis === L.deadEnd.axis && s.at === L.deadEnd.at && s.side === L.deadEnd.side;
  const pole = rgb(POLE);
  for (const x of L.lines) {
    for (const z of L.lines) {
      if (x === 0 && z === 0) continue;
      const px = x + 7.75;
      const pz = z + 7.75;
      cyl(kit, px, WALK_Y, pz, 0.045, 0.04, 3.32, pole, 6);
      putHair(kit, c.hair, px, WALK_Y + 3.38, pz, 0.1);
      blade(px, pz, 2.74, streetName('z', x, z), 0);
      blade(px, pz, 3.0, streetName('x', z, x), Math.PI / 2);
      for (const s of L.stubs) {
        const here = s.axis === 'z' ? s.at === x && s.side * LINE[1] === z : s.at === z && s.side * LINE[1] === x;
        if (!here) continue;
        blade(px, pz, 3.26, isDead(s) ? 'Dead End Pl' : streetName(s.axis, s.at, s.side * HALF), s.axis === 'z' ? 0 : Math.PI / 2);
        if (isDead(s)) {
          const ry = s.axis === 'z' ? (s.side > 0 ? Math.PI : 0) : s.side > 0 ? -Math.PI / 2 : Math.PI / 2;
          inFrame(c, frame(px, 0, pz, ry), () => {
            kit.box(-0.33, 1.94, -0.015, 0.33, 2.6, 0.015, WHITE, { faces: F_PY | F_NY | F_PX | F_NX });
            sb.plate(-0.32, 1.95, 0.32, 2.59, 0.015, c.tiles.s.deadEnd);
            sb.plateBack(-0.32, 1.95, 0.32, 2.59, -0.015, c.tiles.s.deadEnd);
          });
        }
      }
    }
  }

  // taxi stands on the plaza curb
  city.taxis.forEach((t, i) => {
    cyl(kit, t.x, WALK_Y, t.z, 0.05, 0.045, 2.95, pole, 6);
    inFrame(c, frame(t.x, 0, t.z, t.yaw), () => {
      kit.box(-0.34, 2.28, -0.02, 0.34, 2.94, 0.02, rgb(0xf2c21b), { faces: F_PY | F_NY | F_PX | F_NX });
      sb.plate(-0.33, 2.29, 0.33, 2.93, 0.02, c.tiles.s.taxi);
      sb.plateBack(-0.33, 2.29, 0.33, 2.93, -0.02, c.tiles.s.taxi);
    });
    c.pois.push({ id: `taxi-stand-${i}`, kind: 'taxi-stand', name: 'Taxi Stand', position: new THREE.Vector3(t.x, WALK_Y, t.z), radius: 4 });
  });
}
