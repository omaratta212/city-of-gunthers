/**
 * The seeded plan: which building goes where, how tall, which café. Pure data,
 * no three.js — geometry (buildings.ts) and navigation (nav.ts) both read it.
 *
 * A block is two rows of narrow lots. Each lot's street face is one café; the
 * two end lots also own the block's side faces, so every block corner is a
 * corner building with two cafés. A handful of edge blocks are towers instead.
 */
import type { Rng } from '../lib/rng';
import { BLOCK, CENTRES, FH, GH, HALF, PARAPET, PLUG_DEPTH, R, WALK, buildLayout, type Layout } from './layout';
import { BLADES, CAFE_NAMES, FLAGSHIP } from './names';
import { BRICKS } from './palette';

/** how far a café's POI stands out from its door: the door, then this, is where a walk-in hands you over */
export const DOOR_OUT = 1.5;

export interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}
/** One café frontage on a face. a..e = local x range, door = local x of the door. */
export interface Unit {
  /** Local x range on the face. */
  a: number;
  e: number;
  door: number;
  name: number;
  stoop: boolean;
  blade: number;
  cafe: number;
}
export interface Face {
  /** 0 = +z, 1 = +x, 2 = −z, 3 = −x (outward). */
  dir: number;
  yaw: number;
  /** Width, and the centre of the face at ground level. */
  w: number;
  cx: number;
  cz: number;
  units: Unit[];
  /** Fire escape on this face: −1 / 1 = which end. */
  escape: -1 | 0 | 1;
}
export type RoofProp =
  | { k: 'chimney'; x: number; z: number; steam: boolean }
  | { k: 'tower'; x: number; z: number }
  | { k: 'dish'; x: number; z: number }
  | { k: 'vent'; x: number; z: number }
  | { k: 'mug'; x: number; z: number };
export interface Building {
  id: number;
  rect: Rect;
  /** Base (0, or the tower roof a shaft stands on). */
  y0: number;
  /** To the top of the parapet. */
  h: number;
  /** Floors above the ground floor. */
  upper: number;
  brick: number;
  style: number;
  stone: boolean;
  faces: Face[];
  roof: RoofProp[];
  crown: 'hair' | 'step' | null;
  /** Names already on this building (no two cafés on one building share one). */
  used: number[];
}
/** A café door — position is on the sidewalk 1.5 m in front of it. */
export interface Cafe {
  id: string;
  name: string;
  x: number;
  z: number;
  dx: number;
  dz: number;
}
export interface City {
  layout: Layout;
  buildings: Building[];
  cafes: Cafe[];
  /** Centre of the billboard on its host roof, and the roof height. */
  bill: { x: number; z: number; base: number };
  /** Landmarks — geometry, POIs, the sky's shadow target and the spawn all read these. */
  fountain: { x: number; z: number; r: number };
  chair: { x: number; z: number };
  statue: { x: number; z: number };
  spawn: { x: number; z: number };
  lawns: Rect[];
  taxis: { x: number; z: number; yaw: number }[];
}

const H = BLOCK / 2;
const HAIR = { cx: -21, cz: -105 }; // the hairdo tower, north-west of the plaza
const key = (x: number, z: number): string => `${x},${z}`;

function addBuilding(c: City, rect: Rect, floors: number, rng: Rng): Building {
  const b: Building = {
    id: c.buildings.length,
    rect,
    y0: 0,
    h: GH + (floors - 1) * FH + PARAPET,
    upper: floors - 1,
    brick: Math.floor(rng.next() * BRICKS.length),
    style: Math.floor(rng.next() * 3),
    stone: false,
    faces: [],
    roof: [],
    crown: null,
    used: [],
  };
  c.buildings.push(b);
  return b;
}

/** `avoid` = names on the neighbouring building (no two adjacent cafés identical). */
function addFace(c: City, b: Building, r: Rect, d: number, k: number, rng: Rng, avoid: Set<number>): Face {
  const vert = d === 1 || d === 3;
  const w = vert ? r.z1 - r.z0 : r.x1 - r.x0;
  const f: Face = {
    dir: d,
    yaw: (d * Math.PI) / 2,
    w,
    cx: vert ? (d === 1 ? r.x1 : r.x0) : (r.x0 + r.x1) / 2,
    cz: vert ? (r.z0 + r.z1) / 2 : d === 0 ? r.z1 : r.z0,
    units: [],
    escape: 0,
  };
  b.faces.push(f);
  const co = Math.cos(f.yaw);
  const si = Math.sin(f.yaw);
  for (let j = 0; j < k; j++) {
    const a = -w / 2 + (w * j) / k + 0.14;
    const e = -w / 2 + (w * (j + 1)) / k - 0.14;
    const side = k === 1 ? (rng.next() < 0.5 ? -1 : 1) : j === 0 ? -1 : 1;
    const door = side * (w / 2 - 0.95);
    // riffs only: the last name, Central Perk, belongs to one door in the whole city
    const riffs = CAFE_NAMES.length - 1;
    let name = Math.floor(rng.next() * riffs);
    for (let t = 0; t < 8 && (avoid.has(name) || b.used.includes(name)); t++) name = (name + 1) % riffs;
    const lz = DOOR_OUT; // POI sits 1.5 m out from the door
    const px = f.cx + door * co + lz * si;
    const pz = f.cz - door * si + lz * co;
    if (c.buildings.some((o) => px > o.rect.x0 - 0.1 && px < o.rect.x1 + 0.1 && pz > o.rect.z0 - 0.1 && pz < o.rect.z1 + 0.1)) continue; // no café: another building already owns that doorway
    b.used.push(name);
    const cafe = c.cafes.length;
    c.cafes.push({ id: `cafe-${cafe}`, name: CAFE_NAMES[name][0], x: px, z: pz, dx: [0, 1, 0, -1][d], dz: [1, 0, -1, 0][d] });
    f.units.push({ a, e, door, name, stoop: k === 1 && rng.next() < 0.35, blade: Math.floor(rng.next() * BLADES.length), cafe });
  }
  if (k === 1 && b.upper >= 3 && w >= 5.2 && rng.next() < 0.24) f.escape = rng.next() < 0.5 ? -1 : 1;
  return f;
}

function roofProps(b: Building, rng: Rng): void {
  const r = b.rect;
  const w = r.x1 - r.x0;
  const d = r.z1 - r.z0;
  const cx = (r.x0 + r.x1) / 2;
  const cz = (r.z0 + r.z1) / 2;
  const sx = rng.next() < 0.5 ? -1 : 1;
  const sz = rng.next() < 0.5 ? -1 : 1;
  if (rng.next() < 0.5) b.roof.push({ k: 'chimney', x: cx + sx * w * 0.33, z: cz + sz * d * 0.33, steam: rng.next() < 0.6 });
  if (w >= 8 && d >= 9.5 && rng.next() < 0.1) b.roof.push({ k: 'tower', x: cx, z: cz });
  if (rng.next() < 0.2) b.roof.push({ k: 'dish', x: cx - sx * w * 0.3, z: cz - sz * d * 0.3 });
  if (rng.next() < 0.6) b.roof.push({ k: 'vent', x: cx + sx * w * 0.1, z: cz - sz * d * 0.3 });
}

/** Lot boundaries along a 25 m row: 3 or 4 lots, widths wobbling by seed. */
function split(rng: Rng): number[] {
  const n = rng.next() < 0.55 ? 3 : 4;
  const w: number[] = [];
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const v = rng.range(0.95, 1.25);
    w.push(v);
    sum += v;
  }
  const e = [-H];
  let acc = -H;
  for (let i = 0; i < n; i++) {
    acc += (w[i] / sum) * BLOCK;
    e.push(i === n - 1 ? H : acc);
  }
  return e;
}

function planBlock(c: City, rng: Rng, cx: number, cz: number): void {
  const bill = cx === 21 && cz === -63; // plaza block that carries the billboard
  const mug = cx === -21 && cz === -63; // plaza block that carries the giant mug
  const rot = !bill && !mug && rng.next() < 0.5; // rows run east-west or north-south
  // Block-local (a along x, b along z) → world rect. Rotated blocks turn 90°.
  const map = (a0: number, a1: number, b0: number, b1: number): Rect =>
    rot ? { x0: cx + b0, x1: cx + b1, z0: cz - a1, z1: cz - a0 } : { x0: cx + a0, x1: cx + a1, z0: cz + b0, z1: cz + b1 };
  const dir = (d: number): number => (rot ? (d + 1) % 4 : d);

  const row = (z0: number, z1: number, street: number, single: boolean): Building[] => {
    const e = single ? [-H, H] : split(rng);
    const out: Building[] = [];
    let prev = new Set<number>();
    for (let i = 0; i + 1 < e.length; i++) {
      const rect = map(e[i], e[i + 1], z0, z1);
      const b = addBuilding(c, rect, single ? 7 : 3 + Math.floor(rng.next() * 5), rng);
      addFace(c, b, rect, dir(street), single ? 3 : 1, rng, prev);
      if (i === 0) addFace(c, b, rect, dir(3), 1, rng, prev);
      if (i === e.length - 2) addFace(c, b, rect, dir(1), 1, rng, prev);
      prev = new Set(b.used);
      if (!single) roofProps(b, rng);
      out.push(b);
    }
    return out;
  };
  const dS = rng.range(9.5, 15.5);
  const south = row(H - dS, H, 0, bill);
  row(-H, -H + (BLOCK - dS), 2, false);

  if (bill) {
    const r = south[0].rect;
    c.bill = { x: (r.x0 + r.x1) / 2, z: r.z1 - 3.9, base: south[0].h - PARAPET };
  }
  if (mug) {
    let best = south[0];
    for (const b of south) if (b.h > best.h) best = b;
    const r = best.rect;
    best.roof = [{ k: 'mug', x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 }];
  }
}

/** A tower: a 5-floor base with cafés on all four sides, a limestone shaft, a crown. */
function planTower(c: City, rng: Rng, cx: number, cz: number, top: number, hair: boolean): void {
  const rect = { x0: cx - H, z0: cz - H, x1: cx + H, z1: cz + H };
  const base = addBuilding(c, rect, 5, rng);
  const used = new Set<number>();
  for (let d = 0; d < 4; d++) addFace(c, base, rect, d, 2, rng, used);
  const s = 3.2;
  const r2 = { x0: rect.x0 + s, z0: rect.z0 + s, x1: rect.x1 - s, z1: rect.z1 - s };
  const y0 = base.h - PARAPET;
  const shaft: Building = {
    id: c.buildings.length,
    rect: r2,
    y0,
    h: top - y0,
    upper: Math.floor((top - y0 - 2.4) / 3.3),
    brick: 0,
    style: 3,
    stone: true,
    faces: [],
    roof: [],
    crown: hair ? 'hair' : 'step',
    used: [],
  };
  c.buildings.push(shaft);
  for (let d = 0; d < 4; d++) addFace(c, shaft, r2, d, 0, rng, used);
}

/** The building that makes one stub a dead end: Dead End Pl. */
function planPlug(c: City, rng: Rng): void {
  const s = c.layout.deadEnd;
  const inner = HALF - PLUG_DEPTH;
  const half = R + WALK;
  const lo = s.side > 0 ? inner : -HALF;
  const hi = s.side > 0 ? HALF : -inner;
  const rect: Rect = s.axis === 'z' ? { x0: s.at - half, x1: s.at + half, z0: lo, z1: hi } : { x0: lo, x1: hi, z0: s.at - half, z1: s.at + half };
  const dir = s.axis === 'z' ? (s.side > 0 ? 2 : 0) : s.side > 0 ? 3 : 1;
  const b = addBuilding(c, rect, 6, rng);
  addFace(c, b, rect, dir, 2, rng, new Set());
  roofProps(b, rng);
  b.roof.push({ k: 'chimney', x: (rect.x0 + rect.x1) / 2, z: (rect.z0 + rect.z1) / 2, steam: true });
}

export function planCity(rng: Rng): City {
  const layout = buildLayout(rng);
  const city: City = {
    layout,
    buildings: [],
    cafes: [],
    bill: { x: 21, z: -54, base: 0 },
    // The statue stands at the south end of the avenue and looks north, across
    // the fountain and the chair, straight at the DECAF? billboard.
    fountain: { x: 0, z: 0, r: 4.5 },
    chair: { x: -10, z: 4 },
    statue: { x: 0, z: 21 },
    spawn: { x: -13, z: 26 },
    lawns: [
      { x0: -29, z0: -27, x1: -13, z1: -15 },
      { x0: 13, z0: -27, x1: 29, z1: -15 },
      { x0: 13, z0: 15, x1: 29, z1: 27 },
    ],
    taxis: [
      { x: -35.4, z: -21, yaw: Math.PI / 2 },
      { x: 35.4, z: 21, yaw: -Math.PI / 2 },
    ],
  };
  const outer = CENTRES[0];
  const edge = layout.blocks.filter((b) => Math.max(Math.abs(b.cx), Math.abs(b.cz)) === outer && !(b.cx === HAIR.cx && b.cz === HAIR.cz));
  for (let i = edge.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    const swap = edge[i];
    edge[i] = edge[j];
    edge[j] = swap;
  }
  const towers = new Map<string, number>();
  for (const b of edge.slice(0, 5)) towers.set(key(b.cx, b.cz), rng.range(48, 70));
  towers.set(key(HAIR.cx, HAIR.cz), 84);
  // the plug goes in first so that nothing puts a café door under it
  planPlug(city, rng);
  for (const b of layout.blocks) {
    const top = towers.get(key(b.cx, b.cz));
    if (top !== undefined) planTower(city, rng, b.cx, b.cz, top, b.cx === HAIR.cx && b.cz === HAIR.cz);
    else planBlock(city, rng, b.cx, b.cz);
  }
  nameFlagship(city);
  return city;
}

/**
 * Central Perk is the coffee house on the plaza by the reserved chair and the
 * statue: whichever café door stands nearest the chair takes the name. It is
 * done after the whole plan is drawn, so the layout of a seed — every
 * position, height and blade, and the rng stream itself — is what it was.
 * The names are drawn from the 47 riffs rather than the 48 of the Otto
 * build, so about half the doors read differently than they did; exactly
 * one of them becomes Central Perk, the same one for a given seed.
 */
function nameFlagship(c: City): void {
  const d2 = (cf: Cafe): number => (cf.x - c.chair.x) ** 2 + (cf.z - c.chair.z) ** 2;
  let best = 0;
  for (let i = 1; i < c.cafes.length; i++) if (d2(c.cafes[i]) < d2(c.cafes[best])) best = i;
  c.cafes[best].name = CAFE_NAMES[FLAGSHIP][0];
  for (const b of c.buildings)
    for (const f of b.faces)
      for (const u of f.units) if (u.cafe === best) u.name = FLAGSHIP;
}
