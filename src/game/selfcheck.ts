/**
 * `?debug` only. Are all the mugs findable? Two checks per mug:
 *  1. clear of every collider (placement.ts's own `placementFaults`);
 *  2. reachable — a flood fill of the player's real disk over the same
 *     collision grid, started at the spawn, 0.5 m cells, 8-connected.
 * Nothing here runs, or is imported at run time, without `?debug`.
 */
import { overlaps, type ColliderGrid } from './collision';
import { TUNE } from './config';
import { placementFaults, type Placed, type PlacementInput } from './placement';

export interface MugReport {
  total: number;
  faults: string[];
  unreachable: number[];
  cells: number;
}

const STEP = 0.5;

export function checkMugs(
  input: PlacementInput,
  grid: ColliderGrid,
  mugs: readonly Placed[],
  spawn: { x: number; z: number },
): MugReport {
  const r = TUNE.radius;
  const H = input.halfSize - r;
  const n = Math.floor((2 * H) / STEP) + 1;
  const ix = (x: number): number => Math.round((x + H) / STEP);
  const free = (i: number, j: number): boolean => i >= 0 && j >= 0 && i < n && j < n && !overlaps(grid, i * STEP - H, j * STEP - H, r);
  const seen = new Uint8Array(n * n);
  const queue: number[] = [];
  const s = ix(spawn.x) + ix(spawn.z) * n;
  seen[s] = 1;
  queue.push(s);
  for (let head = 0; head < queue.length; head++) {
    const c = queue[head];
    const i = c % n;
    const j = (c - i) / n;
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        const a = i + di;
        const b = j + dj;
        if (!free(a, b) || seen[a + b * n]) continue;
        seen[a + b * n] = 1;
        queue.push(a + b * n);
      }
    }
  }
  const unreachable: number[] = [];
  mugs.forEach((m, k) => {
    // a mug is reachable when the player can stand within pick-up reach of it
    const reach = Math.ceil(TUNE.mugs.pickup / STEP) + 1;
    const ci = ix(m.x);
    const cj = ix(m.z);
    for (let a = -reach; a <= reach; a++) {
      for (let b = -reach; b <= reach; b++) {
        const i = ci + a;
        const j = cj + b;
        if (i < 0 || j < 0 || i >= n || j >= n || !seen[i + j * n]) continue;
        if (Math.hypot(i * STEP - H - m.x, j * STEP - H - m.z) <= TUNE.mugs.pickup) return;
      }
    }
    unreachable.push(k);
  });
  return { total: mugs.length, faults: placementFaults(input, mugs, grid.boxes()), unreachable, cells: queue.length };
}
