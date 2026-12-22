/**
 * Ground: one asphalt sheet under everything, a raised paving slab per block
 * (its sides are the curbs), lane markings and zebra crossings.
 */
import { BLOCK, HALF, OUTER_WALK, PLAZA_CURB, R, ROAD_Y, WALK, WALK_Y } from './layout';
import { CURB, PAINT_WHITE, PAINT_YELLOW, PAVE } from './palette';
import { F_PY, WHITE, rgb, type RGB } from './geom';
import type { Ctx } from './ctx';

const HB = BLOCK / 2;

export function buildGround(c: Ctx): void {
  const L = c.city.layout;
  const a = c.g.asphalt;
  const p = c.g.paving;
  const g = c.g.plain;
  const pave = rgb(PAVE);
  const curb = rgb(CURB);
  const yellow = rgb(PAINT_YELLOW);
  const white = rgb(PAINT_WHITE);

  a.box(-HALF, ROAD_Y - 0.4, -HALF, HALF, ROAD_Y, HALF, WHITE, { faces: F_PY, uv: 4 });

  const slab = (x0: number, z0: number, x1: number, z1: number): void => {
    p.box(Math.max(-HALF, x0), ROAD_Y, Math.max(-HALF, z0), Math.min(HALF, x1), WALK_Y, Math.min(HALF, z1), pave, { uv: 3, side: curb });
  };
  for (const b of L.blocks) slab(b.cx - HB - WALK, b.cz - HB - WALK, b.cx + HB + WALK, b.cz + HB + WALK);
  // Across each stub mouth the outer walk continues — except at Dead End Pl,
  // where the building that closes the street takes the whole width.
  const dead = L.deadEnd;
  for (const s of L.stubs) {
    if (s.axis === dead.axis && s.at === dead.at && s.side === dead.side) continue;
    if (s.axis === 'z') slab(s.at - R, s.side > 0 ? HALF - OUTER_WALK : -HALF, s.at + R, s.side > 0 ? HALF : -HALF + OUTER_WALK);
    else slab(s.side > 0 ? HALF - OUTER_WALK : -HALF, s.at - R, s.side > 0 ? HALF : -HALF + OUTER_WALK, s.at + R);
  }

  // Lane markings: double yellow centre, white parking line; clear of zebras.
  const strip = (axis: 'x' | 'z', at: number, from: number, to: number, w: number, col: RGB): void => {
    const lo = Math.min(from, to);
    const hi = Math.max(from, to);
    if (axis === 'z') g.box(at - w / 2, ROAD_Y, lo, at + w / 2, ROAD_Y + 0.03, hi, col, { faces: F_PY });
    else g.box(lo, ROAD_Y, at - w / 2, hi, ROAD_Y + 0.03, at + w / 2, col, { faces: F_PY });
  };
  for (const s of L.segments) {
    const sg = Math.sign(s.to - s.from);
    const a0 = s.from + sg * 10.6;
    const a1 = s.to - sg * (s.stub ? 1.2 : 10.6);
    if (Math.abs(a1 - a0) < 3) continue;
    for (const off of [-0.19, 0.19]) strip(s.axis, s.at + off, a0, a1, 0.11, yellow);
    for (const off of [-3.35, 3.35]) strip(s.axis, s.at + off, a0, a1, 0.08, white);
  }

  // Zebras: bars parallel to the traffic, repeated across the roadway.
  for (const z of L.crossings) {
    for (let k = -5; k <= 5; k++) {
      const o = k * 0.95;
      if (z.dx !== 0) g.box(z.x - 1.15, ROAD_Y, z.z + o - 0.25, z.x + 1.15, ROAD_Y + 0.03, z.z + o + 0.25, white, { faces: F_PY });
      else g.box(z.x + o - 0.25, ROAD_Y, z.z - 1.15, z.x + o + 0.25, ROAD_Y + 0.03, z.z + 1.15, white, { faces: F_PY });
    }
  }

  // Yellow curb at the taxi stands.
  for (const t of c.city.taxis) {
    const sx = Math.sign(t.x);
    const x0 = sx * (PLAZA_CURB + 0.1);
    const x1 = sx * (PLAZA_CURB + 0.9);
    g.box(Math.min(x0, x1), ROAD_Y, t.z - 4, Math.max(x0, x1), ROAD_Y + 0.03, t.z + 4, yellow, { faces: F_PY });
  }
}
