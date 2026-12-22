/**
 * Navigation data. Two graphs, both derived from the same plan as the geometry.
 *
 *   sidewalks — every block has a ring 1.5 m out from its facades (the plaza
 *     too), with a node at each corner, each café door and at least mid-block.
 *     Rings are joined ONLY across zebras, never anywhere else. The plaza gets
 *     a lattice inside its ring. Anything that ends up inside a collider, or
 *     whose edge would cut through one, is pruned before it is returned.
 *
 *   roads — right-hand traffic. Each street segment has a lane each way,
 *     offset 2 m to the right of the centreline, with a node at each end and
 *     mid-block; at an intersection every arriving lane links to every lane
 *     leaving it except the one it came from.
 */
import * as THREE from 'three';
import type { AABB2, PathNode, Poi } from '../contracts';
import { BLOCK, HALF, PLAZA_CURB, R, WALK_Y, type Crossing } from './layout';
import type { City, Rect } from './plan';

const HB = BLOCK / 2;
const RING = 1.5; // ring line, metres from a facade
const X = 8.2; // zebra centre, metres from an intersection centre
const K = 7; // ring-corner node, metres from an intersection centre

interface N {
  x: number;
  z: number;
  next: Set<number>;
  keep: boolean;
}

/** What the last `buildNav` had to throw away — the bench prints it. */
export const NAV_STATS = { raw: 0, nodesDropped: 0, unreachable: 0, edgesCut: {} as Record<string, number>, samples: [] as string[] };

class Graph {
  nodes: N[] = [];
  private key = new Map<string, number>();
  node(x: number, z: number): number {
    const k = `${Math.round(x * 20)},${Math.round(z * 20)}`;
    let i = this.key.get(k);
    if (i === undefined) {
      i = this.nodes.length;
      this.nodes.push({ x, z, next: new Set(), keep: true });
      this.key.set(k, i);
    }
    return i;
  }
  link(a: number, b: number): void {
    if (a !== b) {
      this.nodes[a].next.add(b);
      this.nodes[b].next.add(a);
    }
  }
}

const inside = (b: AABB2, x: number, z: number, m: number): boolean => x > b.minX - m && x < b.maxX + m && z > b.minZ - m && z < b.maxZ + m;

/** Does segment a→b pass through the box grown by `m` on every side? */
export function segHits(ax: number, az: number, bx: number, bz: number, b: AABB2, m: number): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = bx - ax;
  const dz = bz - az;
  const slabs: [number, number, number, number][] = [
    [ax, dx, b.minX - m, b.maxX + m],
    [az, dz, b.minZ - m, b.maxZ + m],
  ];
  for (const [p, d, lo, hi] of slabs) {
    if (Math.abs(d) < 1e-9) {
      if (p < lo || p > hi) return false;
    } else {
      let u = (lo - p) / d;
      let v = (hi - p) / d;
      if (u > v) [u, v] = [v, u];
      t0 = Math.max(t0, u);
      t1 = Math.min(t1, v);
      if (t0 > t1) return false;
    }
  }
  return true;
}

const touches = (isRoad: (x: number, z: number) => boolean, a: N, b: N): boolean => {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.5));
  for (let i = 0; i <= n; i++) {
    if (isRoad(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n)) return true;
  }
  return false;
};

function sidewalkGraph(city: City, G: Graph, zebra: Set<string>): number {
  const L = city.layout;
  const P = PLAZA_CURB - RING;
  const rects: (Rect & { plaza: boolean })[] = L.blocks.map((b) => ({ x0: b.cx - HB - RING, z0: b.cz - HB - RING, x1: b.cx + HB + RING, z1: b.cz + HB + RING, plaza: false }));
  rects.push({ x0: -P, z0: -P, x1: P, z1: P, plaza: true });

  // points that must exist wherever a ring side passes them
  const must: { x: number; z: number; pr: number }[] = [];
  for (const cx of L.lines) {
    for (const cz of L.lines) {
      if (cx === 0 && cz === 0) continue;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) must.push({ x: cx + sx * K, z: cz + sz * K, pr: 3 });
    }
  }
  for (const cr of L.crossings) {
    for (const s of [-1, 1]) must.push({ x: cr.x - s * cr.dz * K, z: cr.z + s * cr.dx * K, pr: 3 });
  }
  for (const cf of city.cafes) must.push({ x: cf.x, z: cf.z, pr: 2 });

  const plazaRings: { side: string; ids: number[] }[] = [];
  for (const r of rects) {
    for (const side of ['S', 'N', 'E', 'W']) {
      const ax = side === 'S' || side === 'N' ? 'x' : 'z';
      const at = side === 'S' ? r.z1 : side === 'N' ? r.z0 : side === 'E' ? r.x1 : r.x0;
      const from = ax === 'x' ? r.x0 : r.z0;
      const to = ax === 'x' ? r.x1 : r.z1;
      const st: { t: number; pr: number }[] = [{ t: from, pr: 3 }, { t: to, pr: 3 }];
      for (const m of must) {
        const t = ax === 'x' ? m.x : m.z;
        const o = ax === 'x' ? m.z : m.x;
        if (Math.abs(o - at) < 0.02 && t >= from - 0.02 && t <= to + 0.02) st.push({ t, pr: m.pr });
      }
      for (let t = from + 8; t < to - 2.5; t += 8) st.push({ t, pr: 1 });
      st.push({ t: (from + to) / 2, pr: 1 });
      st.sort((p, q) => p.t - q.t);
      // thin out: within 0.7 m keep only the most important point
      const kept: { t: number; pr: number }[] = [];
      for (const x of st) {
        const last = kept[kept.length - 1];
        if (last && x.t - last.t < 0.7) {
          if (x.pr > last.pr) kept[kept.length - 1] = x;
        } else kept.push(x);
      }
      const ids = kept.map((x) => (ax === 'x' ? G.node(x.t, at) : G.node(at, x.t)));
      for (let i = 0; i + 1 < ids.length; i++) G.link(ids[i], ids[i + 1]);
      if (r.plaza) plazaRings.push({ side, ids });
    }
  }

  // zebras are the only way across a road
  for (const cr of L.crossings) {
    const a = G.node(cr.x - cr.dz * K, cr.z - cr.dx * K);
    const b = G.node(cr.x + cr.dz * K, cr.z + cr.dx * K);
    G.link(a, b);
    zebra.add(`${Math.min(a, b)}|${Math.max(a, b)}`);
  }
  // the promenade along the wall joins the blocks either side of each gate
  const dead = L.deadEnd;
  for (const s of L.stubs) {
    if (s.axis === dead.axis && s.at === dead.at && s.side === dead.side) continue;
    const a = s.side * (HALF - 1);
    const pts = s.axis === 'z' ? [[s.at - K, a], [s.at, a], [s.at + K, a]] : [[a, s.at - K], [a, s.at], [a, s.at + K]];
    const [p, q, r] = pts.map(([x, z]) => G.node(x, z));
    G.link(p, q);
    G.link(q, r);
  }

  // plaza lattice, tied to its ring
  const lat = new Map<string, number>();
  for (let i = -5; i <= 5; i++) {
    for (let j = -5; j <= 5; j++) lat.set(`${i},${j}`, G.node(i * 6, j * 6));
  }
  for (const key of lat.keys()) {
    const [i, j] = key.split(',').map(Number);
    for (const [di, dj] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      const o = lat.get(`${i + di},${j + dj}`);
      if (o !== undefined) G.link(lat.get(key)!, o);
    }
    // border nodes reach the ring on their own side only
    const side = i === -5 ? 'W' : i === 5 ? 'E' : j === -5 ? 'N' : j === 5 ? 'S' : null;
    if (!side) continue;
    const n = G.nodes[lat.get(key)!];
    const ring = plazaRings.find((p) => p.side === side);
    if (!ring) continue;
    let near = -1;
    let best = 1e9;
    for (const o of ring.ids) {
      const m = G.nodes[o];
      const d = side === 'S' || side === 'N' ? Math.abs(m.x - n.x) : Math.abs(m.z - n.z);
      if (d < best) {
        best = d;
        near = o;
      }
    }
    if (best <= 3.6) G.link(lat.get(key)!, near);
  }
  const link = (id: number, maxD: number): void => {
    for (const o of lat.values()) {
      const m = G.nodes[o];
      if (Math.hypot(m.x - G.nodes[id].x, m.z - G.nodes[id].z) <= maxD) G.link(id, o);
    }
  };
  // in front of the coffee table, and where the player starts
  link(G.node(city.chair.x, city.chair.z - 1.4), 4.2);
  const spawn = G.node(city.spawn.x, city.spawn.z);
  link(spawn, 4.5);
  for (const t of city.taxis) link(G.node(t.x - Math.sign(t.x) * 0.9, t.z), 4.5);
  return spawn;
}

/** Walkable-but-not-a-path things on the plaza: lawns, the bed, the roped-off chair. */
function softObstacles(city: City): Rect[] {
  return [
    ...city.lawns,
    { x0: -27.9, z0: 15.9, x1: -23.1, z1: 20.2 },
    { x0: city.chair.x - 3.5, z0: city.chair.z - 0.1, x1: city.chair.x + 3.5, z1: city.chair.z + 3.5 },
  ];
}

function prune(G: Graph, zebra: Set<string>, solid: AABB2[], soft: Rect[], isRoad: (x: number, z: number) => boolean, from: number): N[] {
  const box = { minX: 0, maxX: 0, minZ: 0, maxZ: 0 };
  for (const n of G.nodes) {
    n.keep = !solid.some((b) => inside(b, n.x, n.z, 0.12)) && !soft.some((r) => inside({ ...box, minX: r.x0, maxX: r.x1, minZ: r.z0, maxZ: r.z1 }, n.x, n.z, 0.6));
    if (!n.keep) NAV_STATS.nodesDropped++;
  }
  for (let a = 0; a < G.nodes.length; a++) {
    const A = G.nodes[a];
    for (const b of A.next) {
      if (b <= a) continue;
      const B = G.nodes[b];
      let why = !A.keep || !B.keep ? 'node' : solid.some((r) => segHits(A.x, A.z, B.x, B.z, r, 0.05)) ? 'collider' : soft.some((r) => segHits(A.x, A.z, B.x, B.z, { ...box, minX: r.x0, maxX: r.x1, minZ: r.z0, maxZ: r.z1 }, 0.15)) ? 'soft' : !zebra.has(`${a}|${b}`) && touches(isRoad, A, B) ? 'road' : '';
      if (why) {
        NAV_STATS.edgesCut[why] = (NAV_STATS.edgesCut[why] ?? 0) + 1;
        if (NAV_STATS.samples.length < 40) NAV_STATS.samples.push(`${why} (${A.x},${A.z})-(${B.x},${B.z})`);
        A.next.delete(b);
        B.next.delete(a);
      }
    }
  }
  // everything must be reachable from where the player starts
  const seen = new Uint8Array(G.nodes.length);
  const stack = [from];
  seen[from] = 1;
  while (stack.length) {
    const i = stack.pop()!;
    for (const j of G.nodes[i].next) {
      if (!seen[j]) {
        seen[j] = 1;
        stack.push(j);
      }
    }
  }
  const out: N[] = [];
  const remap = new Map<number, number>();
  G.nodes.forEach((n, i) => {
    if (n.keep && seen[i] && n.next.size) {
      remap.set(i, out.length);
      out.push(n);
    } else NAV_STATS.unreachable++;
  });
  out.forEach((n) => {
    n.next = new Set([...n.next].map((j) => remap.get(j)).filter((j): j is number => j !== undefined));
  });
  return out;
}

function roadGraph(city: City, solid: AABB2[]): N[] {
  const L = city.layout;
  const G = new Graph();
  const lanes: { E: number; ex: number; ez: number; dx: number; dz: number }[] = [];
  const armsAt = (x: number, z: number): Crossing[] =>
    L.crossings.filter((cr) => !cr.stub && Math.abs(cr.x - cr.dx * X - x) < 0.01 && Math.abs(cr.z - cr.dz * X - z) < 0.01);
  for (const s of L.segments) {
    if (s.stub) continue; // stubs leave the city; no lane graph out there
    for (const dir of [1, -1]) {
      const a = dir > 0 ? Math.min(s.from, s.to) : Math.max(s.from, s.to);
      const b = dir > 0 ? Math.max(s.from, s.to) : Math.min(s.from, s.to);
      const dx = s.axis === 'x' ? dir : 0;
      const dz = s.axis === 'z' ? dir : 0;
      const pt = (along: number): number => G.node((s.axis === 'x' ? along : s.at) - dz * 2, (s.axis === 'z' ? along : s.at) + dx * 2);
      const S = pt(a + dir * 8.5);
      const M = pt((a + b) / 2);
      const E = pt(b - dir * 8.5);
      G.nodes[S].next.add(M);
      G.nodes[M].next.add(E);
      lanes.push({ E, ex: s.axis === 'x' ? b : s.at, ez: s.axis === 'z' ? b : s.at, dx, dz });
    }
  }
  for (const l of lanes) {
    for (const arm of armsAt(l.ex, l.ez)) {
      if (arm.dx === -l.dx && arm.dz === -l.dz) continue; // no U-turns
      // the arriving lane turns into this arm's outgoing lane
      G.nodes[l.E].next.add(G.node(l.ex + arm.dx * 8.5 - arm.dz * 2, l.ez + arm.dz * 8.5 + arm.dx * 2));
    }
  }
  const near = (v: number): boolean => L.lines.some((l) => Math.abs(v - l) <= R + 0.05);
  const isRoad = (x: number, z: number): boolean =>
    Math.max(Math.abs(x), Math.abs(z)) <= HALF - 2.5 && !(Math.abs(x) < PLAZA_CURB && Math.abs(z) < PLAZA_CURB) && (near(x) || near(z));
  // drop anything off the tarmac or through a building (should be nothing)
  for (const n of G.nodes) {
    for (const j of [...n.next]) {
      const m = G.nodes[j];
      const bad = !isRoad(n.x, n.z) || !isRoad(m.x, m.z) || touches((x, z) => !isRoad(x, z) || solid.some((b) => inside(b, x, z, 0.1)), n, m);
      if (bad) n.next.delete(j);
    }
  }
  const out = G.nodes.filter((n) => n.next.size > 0);
  const idx = new Map(out.map((n, i) => [n, i]));
  return out.map((n) => ({ ...n, next: new Set([...n.next].map((j) => idx.get(G.nodes[j])).filter((j): j is number => j !== undefined)) }));
}

export interface Nav {
  sidewalks: PathNode[];
  roads: PathNode[];
}

export function buildNav(city: City, solid: AABB2[]): Nav {
  const near = (v: number): boolean => city.layout.lines.some((l) => Math.abs(v - l) <= R + 0.05);
  const isRoad = (x: number, z: number): boolean =>
    Math.max(Math.abs(x), Math.abs(z)) <= HALF - 2.5 && !(Math.abs(x) < PLAZA_CURB && Math.abs(z) < PLAZA_CURB) && (near(x) || near(z));
  const G = new Graph();
  const zebra = new Set<string>();
  const spawn = sidewalkGraph(city, G, zebra);
  NAV_STATS.raw = G.nodes.length;
  NAV_STATS.nodesDropped = 0;
  NAV_STATS.unreachable = 0;
  NAV_STATS.edgesCut = {};
  NAV_STATS.samples = [];
  const toPath = (nodes: N[]): PathNode[] => nodes.map((n) => ({ x: n.x, z: n.z, next: [...n.next].sort((a, b) => a - b) }));
  return { sidewalks: toPath(prune(G, zebra, solid, softObstacles(city), isRoad, spawn)), roads: toPath(roadGraph(city, solid)) };
}

export interface NavCheck {
  colliders: AABB2[];
  sidewalks: PathNode[];
  roads: PathNode[];
  pois: Poi[];
  spawn: THREE.Vector3;
}

/** The invariants the other two modules rely on. Returns one line per violation. */
export function validateWorld(w: NavCheck): string[] {
  const bad: string[] = [];
  const { colliders: C, sidewalks: S, roads: R, pois, spawn } = w;
  C.forEach((b, i) => {
    if (!(b.minX <= b.maxX && b.minZ <= b.maxZ) || !Number.isFinite(b.minX + b.maxX + b.minZ + b.maxZ)) bad.push(`collider ${i} is degenerate`);
  });
  if (S.length === 0) bad.push('sidewalks is empty');
  S.forEach((n, i) => {
    if (n.next.length === 0) bad.push(`sidewalk node ${i} (${n.x}, ${n.z}) is isolated`);
    for (const j of n.next) {
      if (!S[j]) bad.push(`sidewalk node ${i} → ${j}: no such node`);
      else if (!S[j].next.includes(i)) bad.push(`sidewalk edge ${i} → ${j} is one-way`);
    }
    C.forEach((b, k) => {
      if (inside(b, n.x, n.z, 0.01)) bad.push(`sidewalk node ${i} (${n.x}, ${n.z}) is inside collider ${k}`);
    });
  });
  S.forEach((a, i) => {
    for (const j of a.next) {
      if (j <= i) continue;
      C.forEach((b, k) => {
        if (segHits(a.x, a.z, S[j].x, S[j].z, b, 0)) bad.push(`sidewalk edge ${i} ↔ ${j} passes through collider ${k}`);
      });
    }
  });
  if (S.length === 0) bad.push('sidewalks is empty');
  if (S.length > 0) {
    const seen = new Uint8Array(S.length);
    const stack = [0];
    seen[0] = 1;
    while (stack.length) {
      for (const j of S[stack.pop()!].next) {
        if (!seen[j]) {
          seen[j] = 1;
          stack.push(j);
        }
      }
    }
    const lost = seen.filter((v) => v === 0).length;
    if (lost) bad.push(`sidewalk graph is disconnected: ${lost} nodes unreachable from node 0`);
  }
  R.forEach((n, i) => {
    if (n.next.length === 0) bad.push(`road node ${i} (${n.x}, ${n.z}) has no next`);
    for (const j of n.next) if (!R[j]) bad.push(`road node ${i} → ${j}: no such node`);
  });
  pois.forEach((p) =>
    C.forEach((b, k) => {
      // a seat's marker sits inside the seat's own collider by design: `findSeat` reads it from there
      if (p.kind === 'seat') return;
      if (inside(b, p.position.x, p.position.z, 0.2)) bad.push(`poi ${p.id} (${p.position.x}, ${p.position.z}) is inside collider ${k}`);
    }),
  );
  C.forEach((b, k) => {
    if (inside(b, spawn.x, spawn.z, 0.3)) bad.push(`spawn is inside collider ${k}`);
  });
  return bad;
}

/** `?nav` — draws both graphs over everything. Sidewalks cyan, roads magenta. */
export function navOverlay(sidewalks: PathNode[], roads: PathNode[]): THREE.Group {
  const g = new THREE.Group();
  g.name = 'nav-overlay';
  const lines = (nodes: PathNode[], y: number, color: number): void => {
    const pos: number[] = [];
    nodes.forEach((n, i) => {
      for (const j of n.next) {
        if (j <= i) continue;
        pos.push(n.x, y, n.z, nodes[j].x, y, nodes[j].z);
      }
    });
    const dots: number[] = [];
    nodes.forEach((n) => dots.push(n.x, y, n.z));
    const mat = new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.85 });
    const seg = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)), mat);
    const pts = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(dots, 3)),
      new THREE.PointsMaterial({ color, size: 5, sizeAttenuation: false, depthTest: false }),
    );
    seg.renderOrder = 900;
    pts.renderOrder = 901;
    g.add(seg, pts);
  };
  lines(sidewalks, WALK_Y + 0.5, 0x35e0ff);
  lines(roads, 0.5, 0xff3fd0);
  return g;
}
