/** Pedestrian simulation: graph-walking, lateral lanes, soft avoidance, idling at POIs. No rendering in here. */
import * as THREE from 'three';
import type { GuntherInfo, PathNode, Poi, World } from '../contracts';
import type { Rng } from '../lib/rng';
import type { Look, Pose } from './rig';

export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const damp = (k: number, dt: number) => 1 - Math.exp(-k * dt);

export type Mode = 'walk' | 'idle' | 'talk' | 'stare';

export interface Walker {
  info: GuntherInfo;
  look: Look;
  x: number; z: number; yaw: number;
  a: number; b: number;
  lat: number; speed: number; v: number;
  phase: number; stride: number;
  mode: Mode; idleT: number; face: number; poi: Poi | null; lookUp: boolean;
  headYaw: number; headPitch: number;
  held: number | null;
  frame: number;
  /** ground height under the walker (set by the crowd after each step) */
  gy: number;
  /** mode to return to when a stare ends */
  before?: Mode;
}

export interface Graph {
  nodes: PathNode[];
  poiAt: (Poi | null)[];
}

const IDLE_KINDS = new Set(['cafe', 'couch', 'billboard']);

export function buildGraph(world: World): Graph {
  const nodes = world.sidewalks;
  const spots = world.pois.filter((p) => IDLE_KINDS.has(p.kind));
  const poiAt = nodes.map((n) => {
    let best: Poi | null = null, bd = Infinity;
    for (const p of spots) {
      const d = Math.hypot(p.position.x - n.x, p.position.z - n.z);
      if (d < Math.max(p.radius, 3) + 6 && d < bd) { best = p; bd = d; }
    }
    return best;
  });
  return { nodes, poiAt };
}

/** Total undirected edge length of the sidewalk graph. */
export function edgeLength(nodes: PathNode[]): number {
  let t = 0;
  nodes.forEach((n, i) => n.next.forEach((j) => { if (j > i || !nodes[j].next.includes(i)) t += Math.hypot(nodes[j].x - n.x, nodes[j].z - n.z); }));
  return t;
}

export const heldArm = (look: Look): number | null =>
  look.accessories.some((a) => a.id === 'mug') ? -1.15
    : look.accessories.some((a) => a.id === 'briefcase') ? -0.12
      : look.accessories.some((a) => a.id === 'cane') ? -0.3
        : look.accessories.some((a) => a.id === 'balloon') ? -0.4 : null;

export function lanePoint(g: Graph, w: Walker, out: { x: number; z: number }) {
  const A = g.nodes[w.a], B = g.nodes[w.b];
  const dx = B.x - A.x, dz = B.z - A.z; const l = Math.hypot(dx, dz) || 1;
  out.x = B.x - (dz / l) * w.lat; out.z = B.z + (dx / l) * w.lat;
}

function chooseNext(g: Graph, w: Walker, rng: Rng) {
  const opts = g.nodes[w.b].next;
  const cand = opts.filter((j) => j !== w.a);
  const from = w.b;
  w.a = from;
  w.b = cand.length ? rng.pick(cand) : opts.length ? rng.pick(opts) : from;
}

const _t = { x: 0, z: 0 };

/** Move one walker by dt. `slow` ∈ (0,1] is the crowding factor, `push` the soft-separation displacement. */
export function stepWalker(g: Graph, w: Walker, dt: number, rng: Rng, slow: number, px: number, pz: number) {
  const I = w.info;
  if (w.mode === 'walk') {
    lanePoint(g, w, _t);
    let guard = 0;
    while (Math.hypot(_t.x - w.x, _t.z - w.z) < 0.9 && guard++ < 4) {
      const here = g.poiAt[w.b];
      chooseNext(g, w, rng);
      if (here && !I.isOddOne && rng.chance(0.3)) {
        w.mode = 'idle'; w.idleT = rng.range(8, 28); w.poi = here;
        w.face = Math.atan2(here.position.x - w.x, here.position.z - w.z);
        w.lookUp = here.kind === 'billboard';
        break;
      }
      w.lat = THREE.MathUtils.clamp(w.lat + rng.range(-0.25, 0.25), -1.0, 1.0);
      lanePoint(g, w, _t);
    }
    if (w.mode === 'walk') {
      const want = Math.atan2(_t.x - w.x, _t.z - w.z);
      const diff = wrap(want - w.yaw);
      w.yaw += diff * damp(7, dt);
      const turn = Math.max(0.25, 1 - Math.abs(diff) / 1.6);
      w.v += (w.speed * turn * slow - w.v) * damp(4, dt);
      w.x += Math.sin(w.yaw) * w.v * dt; w.z += Math.cos(w.yaw) * w.v * dt;
      w.phase += dt * w.stride * Math.max(w.v, 0.2) * (w.look.scale < 0.7 ? 1.5 : 1);
    }
  } else {
    w.v += (0 - w.v) * damp(6, dt);
    if (w.mode === 'idle') {
      w.yaw += wrap(w.face - w.yaw) * damp(3, dt);
      w.idleT -= dt;
      if (w.idleT <= 0) w.mode = 'walk';
      w.phase += dt * 0.9;
    } else {
      // talk and stare: hold still, turn to face
      w.yaw += wrap(w.face - w.yaw) * damp(7, dt);
      w.phase += dt * 0.9;
    }
  }
  w.x += px * dt; w.z += pz * dt;
  I.position.x = w.x; I.position.z = w.z;
}

/** Fill a pose for the rig; also eases head tracking. `dx/dz/dist` point to the player. */
export function poseFor(w: Walker, dt: number, dx: number, dz: number, dist: number, anim: boolean, out: Pose) {
  const arch = w.look.arch;
  const swing = (arch.swing ?? 1) * 0.62;
  const moving = Math.min(1, w.v / 0.8);
  const s = Math.sin(w.phase);
  let tYaw = 0, tPitch = 0;
  if (dist < 8) {
    tYaw = THREE.MathUtils.clamp(wrap(Math.atan2(dx, dz) - w.yaw), -1.35, 1.35);
    tPitch = THREE.MathUtils.clamp(dist < 3 ? 0.08 : 0, -0.5, 0.5);
  } else if (w.mode === 'idle' && w.lookUp) tPitch = -0.55;
  if (w.mode === 'idle' && w.lookUp && dist >= 8) tYaw = Math.sin(w.phase * 0.4) * 0.25;
  const k = damp(dist < 8 ? 9 : 4, dt);
  w.headYaw += (tYaw - w.headYaw) * k;
  w.headPitch += (tPitch - w.headPitch) * k;
  out.sit = false; out.x = w.x; out.y = w.gy; out.z = w.z; out.yaw = w.yaw; out.scale = w.look.scale;
  out.headYaw = w.headYaw; out.headPitch = w.headPitch;
  out.lean = (arch.lean ?? 0.04) * moving;
  if (!anim) { out.legA = 0; out.armA = 0; out.armR = w.held ?? 0; out.bob = 0; return; }
  out.legA = s * swing * moving;
  out.armA = -out.legA * 0.9 + (1 - moving) * Math.sin(w.phase * 0.7) * 0.04;
  out.armR = w.held !== null ? w.held + (w.held === -0.3 ? s * 0.12 * moving : 0) : undefined;
  out.bob = Math.abs(Math.cos(w.phase)) * 0.045 * moving * (w.look.scale) + (1 - moving) * Math.sin(w.phase) * 0.006;
}

/** Cell hash for soft separation. */
export class Grid {
  private cells = new Map<number, number[]>();
  private pool: number[][] = [];
  clear() { for (const [, a] of this.cells) { a.length = 0; this.pool.push(a); } this.cells.clear(); }
  add(i: number, x: number, z: number) {
    const key = Math.floor(x / 2) * 4096 + Math.floor(z / 2);
    let a = this.cells.get(key);
    if (!a) { a = this.pool.pop() ?? []; this.cells.set(key, a); }
    a.push(i);
  }
  each(x: number, z: number, f: (j: number) => void) {
    const cx = Math.floor(x / 2), cz = Math.floor(z / 2);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const a = this.cells.get((cx + i) * 4096 + (cz + j));
      if (a) for (let k = 0; k < a.length; k++) f(a[k]);
    }
  }
}
