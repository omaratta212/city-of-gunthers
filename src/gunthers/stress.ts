/**
 * Dev-only (`?stress`): a synthetic 240 m grid city so the crowd, taxis and budget can be exercised
 * before the real World lands. Grid of 40 m blocks; sidewalks on both sides of each street, one-way lanes.
 */
import * as THREE from 'three';
import type { PathNode, Poi, World } from '../contracts';

export function stressWorld(base: World): World {
  const N = 6, step = 40, off = -((N - 1) * step) / 2;
  const sw: PathNode[] = [], roads: PathNode[] = [];
  const at = (i: number, j: number) => j * N + i;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = off + i * step, z = off + j * step;
    sw.push({ x: x + 5, z: z + 5, next: [] }); roads.push({ x, z, next: [] });
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const n = at(i, j);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= N || b >= N) continue;
      sw[n].next.push(at(a, b));
      // one-way ring-ish lanes: east on even rows, west on odd; south on even cols, north on odd
      if ((dj === 0 && di === (j % 2 ? -1 : 1)) || (di === 0 && dj === (i % 2 ? -1 : 1))) roads[n].next.push(at(a, b));
    }
  }
  const poi = (id: string, kind: Poi['kind'], x: number, z: number): Poi => ({ id, kind, name: id, position: new THREE.Vector3(x, 0, z), radius: 4 });
  return {
    ...base, halfSize: 120, sidewalks: sw, roads,
    pois: [poi('cafe', 'cafe', sw[at(2, 2)].x, sw[at(2, 2)].z), poi('couch', 'couch', sw[at(3, 3)].x, sw[at(3, 3)].z),
      poi('fountain', 'fountain', 0, 0), poi('billboard', 'billboard', sw[at(1, 4)].x, sw[at(1, 4)].z)],
    spawn: new THREE.Vector3(5, 0, 5),
  };
}
