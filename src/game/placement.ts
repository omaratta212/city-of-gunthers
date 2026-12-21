/**
 * Where the twelve mugs stand. Pure: same seed → same mugs.
 *
 * The rules, all checked here rather than trusted: outside every collider, at
 * least `spacing` apart, spread over the whole city rather than clustered where
 * the dice fell, and a few by the cafés. Nothing in this file knows the stub
 * apart — it reads the world through `PlacementInput`.
 */
import type { AABB2, World } from '../contracts';
import type { Rng } from '../lib/rng';
import { TUNE } from './config';
import { overlaps, type ColliderGrid } from './collision';

export interface Spot {
  x: number;
  z: number;
}

/** A mug's place on the pavement. `nearCafe` is set when it stands by a café. */
export interface Placed extends Spot {
  nearCafe: boolean;
}

export interface PlacementInput {
  halfSize: number;
  grid: ColliderGrid;
  /** where the player starts — no mug on their toes */
  avoid: Spot & { r: number };
  count: number;
  spacing: number;
  clearance: number;
  /** how many of the mugs try to stand by a café */
  nearCafe: number;
  cafes: readonly Spot[];
  /** sidewalk waypoints: the streets' own idea of where people walk */
  sidewalks: readonly Spot[];
}

interface Cell {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  cafes: Spot[];
  nodes: Spot[];
}

const TAU = Math.PI * 2;

/** Everything `placeMugs` needs, read from the world only through the contract. */
export function placementInput(world: World, grid: ColliderGrid): PlacementInput {
  const cafés = world.pois.filter((p) => p.kind === 'cafe');
  return {
    halfSize: world.halfSize,
    grid,
    avoid: { x: world.spawn.x, z: world.spawn.z, r: TUNE.mugs.avoidSpawn },
    count: TUNE.mugs.count,
    spacing: TUNE.mugs.spacing,
    clearance: TUNE.mugs.clearance,
    nearCafe: TUNE.mugs.nearCafe,
    cafes: cafés.map((p) => ({ x: p.position.x, z: p.position.z })),
    sidewalks: world.sidewalks.map((p) => ({ x: p.x, z: p.z })),
  };
}

export function placeMugs(rng: Rng, input: PlacementInput): Placed[] {
  const { grid, halfSize: H, count: n, spacing, clearance } = input;
  const placed: Placed[] = [];
  if (n <= 0) return placed;

  const clear = (s: Spot): boolean => {
    if (Math.abs(s.x) > H - clearance || Math.abs(s.z) > H - clearance) return false;
    if (Math.hypot(s.x - input.avoid.x, s.z - input.avoid.z) < input.avoid.r) return false;
    if (overlaps(grid, s.x, s.z, clearance)) return false;
    for (let i = 0; i < placed.length; i++) {
      if (Math.hypot(placed[i].x - s.x, placed[i].z - s.z) < spacing) return false;
    }
    return true;
  };

  // --- stratify: the city becomes a grid of cells, each at least one `spacing` wide ---
  const cols = Math.max(1, Math.min(Math.floor((2 * H) / spacing), Math.ceil(Math.sqrt(n * 2))));
  const side = (2 * H) / cols;
  const cells: Cell[] = [];
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < cols; j++) {
      cells.push({ x0: -H + i * side, x1: -H + (i + 1) * side, z0: -H + j * side, z1: -H + (j + 1) * side, cafes: [], nodes: [] });
    }
  }
  const at = (v: number): number => Math.min(cols - 1, Math.max(0, Math.floor((v + H) / side)));
  const cellOf = (s: Spot): Cell => cells[at(s.x) * cols + at(s.z)];
  for (const c of input.cafes) cellOf(c).cafes.push(c);
  for (const p of input.sidewalks) cellOf(p).nodes.push(p);

  const around = (o: Spot, r0: number, r1: number): Spot => {
    const a = rng.range(0, TAU);
    const r = rng.range(r0, r1);
    return { x: o.x + Math.cos(a) * r, z: o.z + Math.sin(a) * r };
  };
  const sample = (cell: Cell, cafe: boolean): Spot => {
    if (cafe && cell.cafes.length > 0) return around(rng.pick(cell.cafes), 2.6, 5.5);
    if (!cafe && cell.nodes.length > 0 && rng.chance(0.75)) return around(rng.pick(cell.nodes), 1.2, 5);
    return { x: rng.range(cell.x0, cell.x1), z: rng.range(cell.z0, cell.z1) };
  };

  // mugs visit the cells in a shuffled order, so which cell gets one is still up to the seed
  const order = cells.slice();
  for (let i = order.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [order[i], order[j]] = [order[j], order[i]];
  }

  const hasCafe = cells.some((c) => c.cafes.length > 0);
  let cafeLeft = hasCafe ? Math.min(input.nearCafe, n) : 0;
  let tries = 0;
  let attempt = 0;
  while (placed.length < n) {
    // a city with no room for twelve gets as many as fit — the HUD counts what exists
    if (++tries > 6000) break;
    if (tries > 2500) cafeLeft = Math.min(cafeLeft, placed.length);
    const i = placed.length;
    const cafe = i < cafeLeft;
    const cell = order[(i + attempt) % order.length];
    const s = sample(cell, cafe);
    if (!clear(s)) {
      attempt++;
      continue;
    }
    placed.push({ x: s.x, z: s.z, nearCafe: cafe });
    attempt = 0;
  }
  return placed;
}

/** Re-stated for the self-test: every rule the placement promises, checked without the grid. */
export function placementFaults(input: PlacementInput, placed: readonly Placed[], boxes: readonly AABB2[]): string[] {
  const faults: string[] = [];
  const { halfSize: H, spacing, clearance } = input;
  if (placed.length > input.count) faults.push(`${placed.length} mugs, wanted at most ${input.count}`);
  for (let i = 0; i < placed.length; i++) {
    const m = placed[i];
    if (Math.abs(m.x) > H - clearance + 1e-6 || Math.abs(m.z) > H - clearance + 1e-6) faults.push(`mug ${i} outside the city`);
    if (Math.hypot(m.x - input.avoid.x, m.z - input.avoid.z) < input.avoid.r - 1e-6) faults.push(`mug ${i} on the spawn`);
    for (const b of boxes) {
      const dx = Math.max(b.minX - m.x, 0, m.x - b.maxX);
      const dz = Math.max(b.minZ - m.z, 0, m.z - b.maxZ);
      if (dx * dx + dz * dz < clearance * clearance - 1e-6) faults.push(`mug ${i} inside a collider`);
    }
    for (let j = 0; j < i; j++) {
      if (Math.hypot(placed[j].x - m.x, placed[j].z - m.z) < spacing - 1e-6) faults.push(`mugs ${j} and ${i} closer than ${spacing} m`);
    }
  }
  return faults;
}
