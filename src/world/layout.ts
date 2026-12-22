/**
 * The grid of the city — one source of truth for geometry, navigation and
 * street signs. North is −z, east is +x.
 *
 *            WALK  ROAD  WALK
 *   block  |  3  |  11  |  3  |  block …      block building zone = 25 m
 *
 * Five street lines each way at ±42 and ±84 (and 0); the four blocks around
 * the origin are merged into one open plaza. Streets run on past the outer
 * ring and end at the city wall (stubs).
 */
import type { Rng } from '../lib/rng';

export const ROAD = 11;
export const WALK = 3;
export const BLOCK = 25;
export const OUTER_WALK = 2.5;
export const HALF = 120;
export const PITCH = ROAD + 2 * WALK + BLOCK; // 42
/** Half-extent of the four blocks the plaza replaced (their old building line). */
export const PLAZA = ROAD / 2 + WALK + BLOCK; // 33.5
/** Paved half-extent: the plaza swallows the sidewalks around it too. */
export const PLAZA_CURB = PLAZA + WALK; // 36.5
export const R = ROAD / 2;
export const WALK_Y = 0.06; // top of every sidewalk and the plaza
export const ROAD_Y = -0.06;
export const LINE = [PLAZA + WALK + R, PLAZA + WALK + R + PITCH]; // 42, 84
export const LINES = [-LINE[1], -LINE[0], 0, LINE[0], LINE[1]];
const INNER = [0, 1, 2].map((k) => LINE[1] + ROAD / 2 + WALK + BLOCK / 2 - k * PITCH); // 105, 63, 21
export const CENTRES = [...INNER, ...INNER.slice().reverse().map((v) => -v)]; // 105 … −105
export const GH = 3.6; // ground floor (the café)
export const FH = 3.15; // upper floor
export const PARAPET = 0.7;
export const PLUG_DEPTH = 14; // the building that ends Dead End Pl

export interface Stub {
  axis: 'x' | 'z';
  at: number;
  side: 1 | -1;
}
/** A zebra: centre point, the axis pedestrians walk along, and whether it crosses a stub. */
export interface Crossing {
  x: number;
  z: number;
  dx: number;
  dz: number;
  stub: boolean;
}
/** Open roadway between two intersections (or a stub to the wall). */
export interface Segment {
  axis: 'x' | 'z';
  at: number;
  from: number;
  to: number;
  stub: boolean;
}

export interface Layout {
  halfSize: number;
  lines: number[];
  blocks: { cx: number; cz: number }[];
  crossings: Crossing[];
  segments: Segment[];
  stubs: Stub[];
  deadEnd: Stub;
}

/** Name of the street that runs along `axis` at `at`, near coordinate `along`. */
export function streetName(axis: 'x' | 'z', at: number, along: number): string {
  const i = LINES.indexOf(at);
  if (axis === 'z') {
    return ['Gunther Blvd', 'Gunther Dr', along >= 0 ? 'Gunther Ave' : 'N Gunther Ave', 'Gunther Ter', 'Gunther Pkwy'][i];
  }
  if (at === 0) return along >= 0 ? 'Gunther St' : 'W Gunther St';
  return ['N Gunther St', 'Gunther Row', 'Gunther St', 'Gunther Way', 'S Gunther St'][i];
}

const inPlaza = (x: number, z: number): boolean => Math.abs(x) < PLAZA_CURB && Math.abs(z) < PLAZA_CURB;

export function buildLayout(rng: Rng): Layout {
  const blocks: Layout['blocks'] = [];
  for (const cx of CENTRES) {
    for (const cz of CENTRES) {
      if (Math.abs(cx) === CENTRES[2] && Math.abs(cz) === CENTRES[2]) continue; // the plaza
      blocks.push({ cx, cz });
    }
  }

  const stubs: Stub[] = [];
  const segments: Segment[] = [];
  for (const axis of ['x', 'z'] as const) {
    for (const at of LINES) {
      // Intersections along this street.
      const cross = LINES.filter((v) => at !== 0 || v !== 0);
      for (let i = 0; i + 1 < cross.length; i++) {
        segments.push({ axis, at, from: cross[i], to: cross[i + 1], stub: false });
      }
      for (const side of [1, -1] as const) stubs.push({ axis, at, side });
    }
  }
  // Dead End Pl: one stub is closed by a building. Never on the main avenues.
  const deadEnd = stubs.filter((s) => s.at !== 0)[Math.floor(rng.next() * 16)];
  const isDead = (s: Stub): boolean => s.axis === deadEnd.axis && s.at === deadEnd.at && s.side === deadEnd.side;
  for (const s of stubs) {
    segments.push({ axis: s.axis, at: s.at, from: s.side * LINE[1], to: s.side * (HALF - (isDead(s) ? PLUG_DEPTH : OUTER_WALK)), stub: true });
  }

  const isStubArm = (x: number, z: number, dx: number, dz: number): boolean =>
    stubs.some((s) => (s.axis === 'z' ? s.at === x && s.side * LINE[1] === z && dz === s.side : s.at === z && s.side * LINE[1] === x && dx === s.side));
  const crossings: Crossing[] = [];
  for (const x of LINES) {
    for (const z of LINES) {
      if (x === 0 && z === 0) continue;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (inPlaza(x + dx * 5.6, z + dz * 5.6)) continue; // the plaza closes this arm
        crossings.push({ x: x + dx * 8.2, z: z + dz * 8.2, dx, dz, stub: isStubArm(x, z, dx, dz) });
      }
    }
  }
  return { halfSize: HALF, lines: LINES, blocks, crossings, segments, stubs, deadEnd };
}
