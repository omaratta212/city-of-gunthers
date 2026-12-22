/**
 * Collision for the player. Everything here is 2D on the ground plane (x, z):
 * the city is flat, a building is an `AABB2`, the player is a disk.
 * No three.js, no DOM — so placement and the self-test can share it, and it can
 * be run on synthetic cities of any size.
 */
import type { AABB2 } from '../contracts';
import { TUNE } from './config';

/** A circle on the ground. */
export interface Disk {
  x: number;
  z: number;
  r: number;
}

/** metres kept between the disk and a wall, so the next sweep starts outside it */
const SKIN = 0.001;
/** below this, travel counts as no travel */
const STILL = 1e-6;

/**
 * Uniform grid over `world.colliders`: built once, then every query touches
 * only the cells it overlaps. A box that spans several cells lives in each of
 * them, so a query may report it more than once — every consumer here only asks
 * "is there any", "which is first" or "reject on any", where repeats are harmless.
 */
export class ColliderGrid {
  private readonly cells = new Map<number, AABB2[]>();
  private readonly all: AABB2[] = [];
  readonly cell: number;
  /**
   * Absolute height of the feet doing the asking. A box with a `top` at or
   * below it is under the feet, not in the way. The default sees every box as a wall.
   */
  feet = -Infinity;

  constructor(boxes: readonly AABB2[], cell: number = TUNE.cell) {
    this.cell = cell;
    this.fill(boxes);
  }

  private fill(boxes: readonly AABB2[]): void {
    for (const b of boxes) this.insert(b);
  }

  /** The grid now holds these boxes, and nothing it held before: walking from the street into a room. */
  swap(boxes: readonly AABB2[]): void {
    this.cells.clear();
    this.all.length = 0;
    this.fill(boxes);
  }

  get count(): number {
    return this.all.length;
  }

  boxes(): readonly AABB2[] {
    return this.all;
  }

  private insert(b: AABB2): void {
    this.all.push(b);
    const c = this.cell;
    const x0 = Math.floor(b.minX / c);
    const x1 = Math.floor(b.maxX / c);
    const z0 = Math.floor(b.minZ / c);
    const z1 = Math.floor(b.maxZ / c);
    for (let x = x0; x <= x1; x++) {
      for (let z = z0; z <= z1; z++) {
        const k = key(x, z);
        let list = this.cells.get(k);
        if (!list) this.cells.set(k, (list = []));
        list.push(b);
      }
    }
  }

  /** Calls `fn` for every box that overlaps the rectangle. */
  forEach(minX: number, minZ: number, maxX: number, maxZ: number, fn: (b: AABB2) => void): void {
    const c = this.cell;
    const x0 = Math.floor(minX / c);
    const x1 = Math.floor(maxX / c);
    const z0 = Math.floor(minZ / c);
    const z1 = Math.floor(maxZ / c);
    for (let x = x0; x <= x1; x++) {
      for (let z = z0; z <= z1; z++) {
        const list = this.cells.get(key(x, z));
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const b = list[i];
          if (b.top !== undefined && b.top <= this.feet + 0.02) continue;
          if (b.minX <= maxX && b.maxX >= minX && b.minZ <= maxZ && b.maxZ >= minZ) fn(b);
        }
      }
    }
  }
}

/**
 * The tallest top, at or below `reach`, of a low box that holds (x, z) — or -Infinity.
 * That is what a body at `reach` can stand on.
 */
export function standingOn(grid: ColliderGrid, x: number, z: number, reach: number): number {
  let best = -Infinity;
  const was = grid.feet;
  grid.feet = -Infinity;
  grid.forEach(x, z, x, z, (b) => {
    if (b.top !== undefined && b.top <= reach + 0.02 && b.top > best) best = b.top;
  });
  grid.feet = was;
  return best;
}

/** cell (x, z) → one integer; unique for |cell index| < 4096 (±32 km at 8 m cells) */
function key(x: number, z: number): number {
  return (x + 4096) * 8192 + (z + 4096);
}

/** the wall the last sweep hit: 0 blocks travel in x, 1 blocks travel in z */
let hitAxis = 0;
/** and the face it hit, already grown by the same amount */
let hitFace = 0;
const enterX: [number, number] = [0, 0];
const enterZ: [number, number] = [0, 0];

/**
 * Where the ray o + u·t enters and leaves the slab [lo, hi].
 * Entry −Infinity with an infinite exit: the ray runs inside the slab.
 * Entry Infinity: it never enters.
 */
function slab(out: [number, number], o: number, u: number, lo: number, hi: number): void {
  if (Math.abs(u) < 1e-12) {
    const inside = o >= lo && o <= hi;
    out[0] = inside ? -Infinity : Infinity;
    out[1] = inside ? Infinity : 0;
    return;
  }
  const a = (lo - o) / u;
  const b = (hi - o) / u;
  out[0] = a < b ? a : b;
  out[1] = a < b ? b : a;
}

/**
 * How far the point (x, z) can travel along the unit direction (ux, uz),
 * up to `len`, before it enters a box grown by `grow` on every side. Infinity
 * when the whole path is clear.
 *
 * Only a crossing ahead of the start counts. A start already inside a grown
 * box gives no hit at all: it is `pushOut`'s to fix. An earlier version backed
 * away along the ray instead, and a 200,000-step random walk sank a player
 * 2 mm into a wall once every 150,000 steps: a graze parked it inside its own
 * skin, and the next sweep "backed out" the wrong way.
 * Also sets `hitAxis` and `hitFace`.
 */
function cast(grid: ColliderGrid, x: number, z: number, ux: number, uz: number, len: number, grow: number): number {
  let best = Infinity;
  grid.forEach(
    x + Math.min(0, ux * len) - grow,
    z + Math.min(0, uz * len) - grow,
    x + Math.max(0, ux * len) + grow,
    z + Math.max(0, uz * len) + grow,
    (b) => {
      slab(enterX, x, ux, b.minX - grow, b.maxX + grow);
      slab(enterZ, z, uz, b.minZ - grow, b.maxZ + grow);
      // the slab entered last is the face the disk lands on
      const onX = enterX[0] >= enterZ[0];
      const enter = onX ? enterX[0] : enterZ[0];
      if (enter >= 0 && enter < Math.min(enterX[1], enterZ[1]) && enter < best) {
        best = enter;
        hitAxis = onX ? 0 : 1;
        hitFace = onX ? (ux > 0 ? b.minX - grow : b.maxX + grow) : uz > 0 ? b.minZ - grow : b.maxZ + grow;
      }
    },
  );
  return best;
}

/**
 * Move the disk by (dx, dz). A wall stops the motion into it and lets the rest
 * slide along it, so walking diagonally into a building still gets you somewhere.
 */
export function moveWithSliding(grid: ColliderGrid, d: Disk, dx: number, dz: number, out: { x: number; z: number } = { x: 0, z: 0 }): { x: number; z: number } {
  let x = d.x;
  let z = d.z;
  const r = d.r;
  // only a start that something else put inside a wall needs this: a spawn, a stand-up
  if (overlaps(grid, x, z, r)) {
    const loose = { x, z, r: r + SKIN };
    pushOut(grid, loose);
    x = loose.x;
    z = loose.z;
  }
  let left = Math.hypot(dx, dz);
  out.x = x;
  out.z = z;
  if (left < STILL) return out;
  let ux = dx / left;
  let uz = dz / left;
  for (let hop = 0; hop < 4 && left > 1e-4; hop++) {
    const room = cast(grid, x, z, ux, uz, left, r);
    if (room >= left) {
      x += ux * left;
      z += uz * left;
      break;
    }
    // walk up to the wall and stop a hair short of where the disk would touch it
    x += ux * room;
    z += uz * room;
    left -= room;
    if (hitAxis === 0) x = ux > 0 ? hitFace - SKIN : hitFace + SKIN;
    else z = uz > 0 ? hitFace - SKIN : hitFace + SKIN;
    // slide: drop the component that ran into the wall, keep the other one
    if (hitAxis === 0) ux = 0;
    else uz = 0;
    const n = Math.hypot(ux, uz);
    if (n < 1e-9) break;
    ux /= n;
    uz /= n;
  }
  out.x = x;
  out.z = z;
  return out;
}

/**
 * Distance from (x, z) along the unit direction (dx, dz) to the first box grown
 * by `pad`; `max` when nothing is in the way. The camera asks this, because it
 * needs to know about the wall before the lens does. A start that is already
 * inside a padded box — the player hugging a wall — measures to the wall itself.
 */
export function rayDistance(grid: ColliderGrid, x: number, z: number, dx: number, dz: number, max: number, pad: number): number {
  const hit = cast(grid, x, z, dx, dz, max, pad);
  if (hit <= max) return hit;
  const wall = pad > 0 ? cast(grid, x, z, dx, dz, max, 0) : Infinity;
  return wall <= max ? wall : max;
}

/** True when the disk's centre lies in a box grown by `r` — the same square the sweeps stop at. */
export function overlaps(grid: ColliderGrid, x: number, z: number, r: number): boolean {
  let hit = false;
  grid.forEach(x - r, z - r, x + r, z + r, (b) => {
    if (x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r) hit = true;
  });
  return hit;
}

/**
 * Get a disk out of whatever overlaps — a spawn inside a prop, a seat with
 * something parked in front of it. It leaves through the nearest face of the
 * grown box, the same square the sweeps stop at. Returns true when it moved.
 * `moveWithSliding` only calls this for a start something else put inside a wall.
 */
export function pushOut(grid: ColliderGrid, d: Disk): boolean {
  const x0 = d.x;
  const z0 = d.z;
  const r = d.r;
  for (let pass = 0; pass < 4; pass++) {
    let depth = SKIN;
    let mx = 0;
    let mz = 0;
    grid.forEach(d.x - r, d.z - r, d.x + r, d.z + r, (b) => {
      // room from here to each of the four faces of the grown box
      const hiX = b.maxX + r - d.x;
      const loX = d.x - (b.minX - r);
      const hiZ = b.maxZ + r - d.z;
      const loZ = d.z - (b.minZ - r);
      if (hiX <= 0 || loX <= 0 || hiZ <= 0 || loZ <= 0) return; // clear of this box
      const px = hiX < loX ? hiX : loX;
      const pz = hiZ < loZ ? hiZ : loZ;
      if (px < pz ? px <= depth : pz <= depth) return; // a shallower way out is already known
      if (px < pz) {
        depth = px;
        mx = hiX < loX ? hiX : -loX;
        mz = 0;
      } else {
        depth = pz;
        mz = hiZ < loZ ? hiZ : -loZ;
        mx = 0;
      }
    });
    if (mx === 0 && mz === 0) break;
    d.x += mx + Math.sign(mx) * SKIN;
    d.z += mz + Math.sign(mz) * SKIN;
  }
  return d.x !== x0 || d.z !== z0;
}

/** True when a disk of radius `r` centred at (x, z) lies entirely inside the square city. */
export function inCity(x: number, z: number, r: number, halfSize: number): boolean {
  return x >= r - halfSize && x <= halfSize - r && z >= r - halfSize && z <= halfSize - r;
}

/** Keep a point with `x` and `z` inside the city, `r` in from its edge. */
export function clampToCity(p: { x: number; z: number }, r: number, halfSize: number): void {
  const edge = halfSize - r;
  p.x = Math.max(-edge, Math.min(edge, p.x));
  p.z = Math.max(-edge, Math.min(edge, p.z));
}
