/**
 * The edge of the world: a brick parapet with an iron railing, gates that open
 * onto nothing at the end of every stub, and a foggy skyline beyond.
 */
import * as THREE from 'three';
import { HALF, ROAD_Y, R, type Stub } from './layout';
import { BRICKS, CREAM, IRON, OUTSKIRT, PLATINUM, SKYLINE, STONE } from './palette';
import { F_PY, F_SIDES, Geo, ball, cyl, frame, rgb } from './geom';
import { putHair } from './hair';
import type { Ctx } from './ctx';

/** Gate in a gap of the wall. Local x runs along the wall, +z points out of the city. */
function gateUnit(hair: THREE.BufferGeometry): () => THREE.BufferGeometry {
  return () => {
    const g = new Geo();
    const PY = rgb(0x8a4a3a);
    const cream = rgb(CREAM);
    const iron = rgb(IRON);
    const gx = R + 0.8;
    for (const s of [-1, 1]) {
      g.box(s * gx - 0.7, 0, -0.05, s * gx + 0.7, 4.8, 0.5, PY);
      g.box(s * gx - 0.85, 4.8, -0.1, s * gx + 0.85, 5.05, 0.55, cream, { faces: F_SIDES | F_PY });
      ball(g, s * gx, 5.38, 0.22, 0.3, rgb(PLATINUM), 7);
    }
    const ix = gx - 0.7;
    for (let i = 0; i <= 8; i++) {
      const x = -ix + (2 * ix * i) / 8;
      g.box(x - 0.04, 0.1, 0.17, x + 0.04, 3.3, 0.27, iron);
    }
    for (const y of [0.12, 1.7, 3.2]) g.box(-ix, y, 0.16, ix, y + 0.1, 0.28, iron);
    // the crest
    putHair(g, hair, 0, 3.45, 0.22, 0.5);
    return g.build();
  };
}

export function buildBoundary(c: Ctx): void {
  const L = c.city.layout;
  const kit = c.g.kit;
  const g = c.g.plain;
  const brick = c.g.brick;
  const B = rgb(BRICKS[5]);
  const stone = rgb(STONE);
  const iron = rgb(IRON);
  const T = 0.45;
  const E = HALF + T;
  const gap = R + 0.8;
  const gates = c.batch('gate', gateUnit(c.hair));
  const isDead = (s: Stub): boolean => s.axis === L.deadEnd.axis && s.at === L.deadEnd.at && s.side === L.deadEnd.side;

  const rail = (a0: number, a1: number, axis: 'x' | 'z', z0: number, z1: number): void => {
    const zm = (z0 + z1) / 2;
    const bar = (a: number, b: number, y: number, w: number): void => {
      if (axis === 'x') kit.box(a, y, zm - w, b, y + 0.06, zm + w, iron);
      else kit.box(zm - w, y, a, zm + w, y + 0.06, b, iron);
    };
    bar(a0, a1, 1.26, 0.03);
    bar(a0, a1, 1.64, 0.035);
    for (let a = a0; a <= a1; a += 2.4) bar(a, a + 0.05, 1.02, 0.025);
  };
  const wall = (a0: number, a1: number, axis: 'x' | 'z', side: number): void => {
    if (a1 - a0 < 0.2) return;
    const z0 = side > 0 ? HALF : -E;
    const z1 = side > 0 ? E : -HALF;
    const top = { faces: F_SIDES | F_PY };
    if (axis === 'x') {
      brick.box(a0, ROAD_Y, z0, a1, 0.92, z1, B, { uv: 2 });
      kit.box(a0 - 0.03, 0.92, z0 - 0.04, a1 + 0.03, 1.02, z1 + 0.04, stone, top);
    } else {
      brick.box(z0, ROAD_Y, a0, z1, 0.92, a1, B, { uv: 2 });
      kit.box(z0 - 0.04, 0.92, a0 - 0.03, z1 + 0.04, 1.02, a1 + 0.03, stone, top);
    }
    rail(a0, a1, axis, z0, z1);
  };

  for (const side of [-1, 1]) {
    for (const axis of ['x', 'z'] as const) {
      const cuts = L.stubs.filter((s) => s.axis === axis && s.side === side).sort((p, q) => p.at - q.at);
      let cur = -E;
      for (const s of cuts) {
        wall(cur, s.at - gap, axis, side);
        cur = s.at + gap;
      }
      wall(cur, E, axis, side);
      for (const s of cuts) {
        const along = s.side * HALF;
        const x = axis === 'x' ? s.at : along;
        const z = axis === 'x' ? along : s.at;
        if (!isDead(s)) {
          const ry = axis === 'x' ? (side > 0 ? 0 : Math.PI) : side > 0 ? Math.PI / 2 : -Math.PI / 2;
          gates.add(frame(x, ROAD_Y, z, ry));
        }
        const z0 = side > 0 ? HALF - 0.1 : -HALF;
        const z1 = side > 0 ? HALF : -HALF + 0.1;
        c.solid.push(axis === 'x' ? { minX: s.at - gap, maxX: s.at + gap, minZ: z0, maxZ: z1 } : { minX: z0, maxX: z1, minZ: s.at - gap, maxZ: s.at + gap });
      }
    }
  }
  c.solid.push(
    { minX: -HALF - 9, maxX: -HALF, minZ: -HALF - 9, maxZ: HALF + 9 },
    { minX: HALF, maxX: HALF + 9, minZ: -HALF - 9, maxZ: HALF + 9 },
    { minX: -HALF, maxX: HALF, minZ: -HALF - 9, maxZ: -HALF },
    { minX: -HALF, maxX: HALF, minZ: HALF, maxZ: HALF + 9 },
  );

  // Beyond the wall: ground, and a foggy skyline that is none of our business.
  g.box(-900, -1.2, -900, 900, -0.5, 900, rgb(OUTSKIRT), { faces: F_PY });
  const far = rgb(SKYLINE);
  const n = 84;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + c.rng.range(-0.03, 0.03);
    const r = c.rng.range(235, 430);
    const w = c.rng.range(20, 55);
    const h = c.rng.range(22, 115);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    g.box(x - w / 2, -0.6, z - w / 2, x + w / 2, h, z + w / 2, far);
    if (h > 80) cyl(g, x, h, z, 0.4, 0.2, 14, far, 4);
  }
}
