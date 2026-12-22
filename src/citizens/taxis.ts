/** Boxy yellow cabs on the directed lane graph. Each wears the haircut on its roof sign and a Gunther at the wheel. */
import * as THREE from 'three';
import type { PathNode, World } from '../contracts';
import type { Rng } from '../lib/rng';
import { box, cyl, merge } from './shapes';
import { hairAt } from './parts';
import { makeMaterial } from './rig';

const YELLOW = 0xffc41a;
/** Half the cab's body: across, along. */
const HALF = { x: 0.95, z: 2.2 };
export const SEAT = { x: 0.42, y: -0.3, z: -0.12 };

function taxiGeo() {
  const parts = [
    box(1.8, 0.62, 4.3, { y: 0.6, color: YELLOW }),
    box(1.74, 0.22, 1.3, { y: 0.98, z: 1.5, color: YELLOW }), // hood bump
    box(1.84, 0.1, 4.34, { y: 0.78, color: 0x16161a }), // belt line
    box(1.7, 0.08, 2.4, { y: 2.0, z: -0.2, color: YELLOW }), // roof
    box(1.6, 0.7, 0.2, { y: 1.25, z: -1.2, color: 0x3a3a44 }), // rear seat back
    box(1.7, 0.14, 0.08, { y: 1.52, z: 0.95, color: 0x16161a, rx: -0.5 }), // windscreen header
    box(0.56, 0.17, 0.26, { y: 2.13, z: -0.2, color: 0xfffbe0 }), // roof sign
    hairAt('normal', 0.95, 0, 2.2, -0.2), // ...with the haircut on it
    box(0.36, 0.04, 0.36, { x: SEAT.x, y: 0.97, z: SEAT.z - 0.18, color: 0x23232a }),
    cyl(0.17, 0.17, 0.03, 10, { x: SEAT.x, y: 1.1, z: 0.62, rx: 1.0, color: 0x16161a }), // steering wheel
  ];
  for (const sx of [-1, 1]) {
    for (const z of [-1.4, 1.45]) {
      parts.push(cyl(0.36, 0.36, 0.24, 12, { x: sx * 0.9, y: 0.36, z, rz: Math.PI / 2, color: 0x111114 }));
      parts.push(cyl(0.2, 0.2, 0.26, 8, { x: sx * 0.9, y: 0.36, z, rz: Math.PI / 2, color: 0xcfd2d8 }));
    }
    parts.push(box(0.04, 1.05, 0.07, { x: sx * 0.84, y: 1.45, z: -1.3, color: YELLOW }), box(0.04, 1.05, 0.07, { x: sx * 0.84, y: 1.45, z: 0.88, color: YELLOW }));
    parts.push(box(0.32, 0.16, 0.06, { x: sx * 0.6, y: 0.7, z: 2.16, color: 0xfff6c8 }), box(0.3, 0.14, 0.06, { x: sx * 0.62, y: 0.7, z: -2.16, color: 0xd9272e }));
    for (let k = 0; k < 8; k++) parts.push(box(0.02, 0.1, 0.24, { x: sx * 0.905, y: 0.5, z: -1.7 + k * 0.48, color: k % 2 ? 0x16161a : 0xffffff }));
  }
  parts.push(box(1.9, 0.18, 0.1, { y: 0.34, z: 2.18, color: 0x2a2a30 }), box(1.9, 0.18, 0.1, { y: 0.34, z: -2.18, color: 0x2a2a30 }));
  return merge(parts);
}

interface Cab { a: number; b: number; t: number; x: number; z: number; yaw: number; speed: number; cruise: number }

export interface Taxis {
  mesh: THREE.InstancedMesh | null;
  count: number;
  update(dt: number, elapsed: number, player?: { x: number; z: number }): void;
  /** Adds to `out` the shove that takes a disk at (x, z) out of any cab's body. */
  bump(x: number, z: number, r: number, out: { x: number; z: number }): void;
  /** Driver seat in world space for cab k. */
  seat(k: number, out: { x: number; y: number; z: number; yaw: number }): void;
}

export function createTaxis(world: World, rng: Rng): Taxis {
  const nodes: PathNode[] = world.roads;
  const drivable = nodes.map((n, i) => (n.next.length ? i : -1)).filter((i) => i >= 0);
  let total = 0;
  nodes.forEach((n) => n.next.forEach((j) => (total += Math.hypot(nodes[j].x - n.x, nodes[j].z - n.z))));
  const want = drivable.length ? Math.max(1, Math.min(rng.int(6, 10), Math.floor(total / 40))) : 0;
  const cabs: Cab[] = [];
  const dir = (a: number, b: number) => Math.atan2(nodes[b].x - nodes[a].x, nodes[b].z - nodes[a].z);

  for (let i = 0; i < want; i++) {
    let best = -1, bestD = -1, bt = 0, bb = 0;
    for (let tries = 0; tries < 30; tries++) {
      const a = rng.pick(drivable); const b = rng.pick(nodes[a].next); const t = rng.next();
      const x = nodes[a].x + (nodes[b].x - nodes[a].x) * t, z = nodes[a].z + (nodes[b].z - nodes[a].z) * t;
      let d = Infinity;
      for (const c of cabs) d = Math.min(d, Math.hypot(c.x - x, c.z - z));
      if (d > bestD) { bestD = d; best = a; bt = t; bb = b; }
      if (d > 25) break;
    }
    const a = best, b = bb;
    cabs.push({ a, b, t: bt, x: nodes[a].x + (nodes[b].x - nodes[a].x) * bt, z: nodes[a].z + (nodes[b].z - nodes[a].z) * bt, yaw: dir(a, b), speed: 0, cruise: rng.range(6, 9) });
  }

  let mesh: THREE.InstancedMesh | null = null;
  if (cabs.length) {
    mesh = new THREE.InstancedMesh(taxiGeo(), makeMaterial(), cabs.length);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  const m = new THREE.Matrix4(); const q = new THREE.Quaternion(); const up = new THREE.Vector3(0, 1, 0);
  const p = new THREE.Vector3(); const one = new THREE.Vector3(1, 1, 1);

  const write = () => {
    cabs.forEach((c, i) => { q.setFromAxisAngle(up, c.yaw); m.compose(p.set(c.x, world.groundAt(c.x, c.z), c.z), q, one); mesh!.setMatrixAt(i, m); });
    mesh!.instanceMatrix.needsUpdate = true;
  };
  if (mesh) write();

  return {
    mesh,
    count: cabs.length,
    seat(k, out) {
      const c = cabs[k]; const s = Math.sin(c.yaw), co = Math.cos(c.yaw);
      out.x = c.x + SEAT.x * co + SEAT.z * s; out.z = c.z - SEAT.x * s + SEAT.z * co; out.y = world.groundAt(c.x, c.z); out.yaw = c.yaw;
    },
    bump(x, z, r, out) {
      for (const c of cabs) {
        const dx = x - c.x, dz = z - c.z;
        if (dx * dx + dz * dz > 25) continue;
        const s = Math.sin(c.yaw), co = Math.cos(c.yaw);
        // the cab's own axes: lx across, lz along
        const lx = dx * co - dz * s, lz = dx * s + dz * co;
        const ox = HALF.x + r - Math.abs(lx), oz = HALF.z + r - Math.abs(lz);
        if (ox <= 0 || oz <= 0) continue;
        // out by the shorter way, then back into the world's axes
        const px = ox < oz ? ox * Math.sign(lx || 1) : 0, pz = ox < oz ? 0 : oz * Math.sign(lz || 1);
        out.x += px * co + pz * s;
        out.z += -px * s + pz * co;
      }
    },
    update(dt, elapsed, player) {
      if (!mesh) return;
      for (let i = 0; i < cabs.length; i++) {
        const c = cabs[i];
        const A = nodes[c.a], B = nodes[c.b];
        const len = Math.hypot(B.x - A.x, B.z - A.z) || 0.001;
        // keep distance to the cab ahead
        let cap = c.cruise;
        const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
        for (let j = 0; j < cabs.length; j++) {
          if (j === i) continue;
          const dx = cabs[j].x - c.x, dz = cabs[j].z - c.z;
          const ahead = dx * fx + dz * fz;
          if (ahead > 0 && ahead < 16 && Math.abs(dx * fz - dz * fx) < 1.8) cap = Math.min(cap, Math.max(0, (ahead - 5.5) * 1.4), cabs[j].speed + 0.5);
        }
        // somebody on foot in the lane ahead: stop short of them, never over them
        if (player) {
          const dx = player.x - c.x, dz = player.z - c.z;
          const ahead = dx * fx + dz * fz;
          if (ahead > 0 && ahead < 12 && Math.abs(dx * fz - dz * fx) < 1.7) cap = Math.min(cap, Math.max(0, (ahead - 3.4) * 1.6));
        }
        // slow for the corner ahead
        const rem = (1 - c.t) * len;
        const nb = nodes[c.b].next;
        if (nb.length && rem < 8) {
          const turn = Math.abs(Math.atan2(Math.sin(dir(c.b, nb[0]) - c.yaw), Math.cos(dir(c.b, nb[0]) - c.yaw)));
          cap = Math.min(cap, c.cruise * (1 - 0.65 * Math.min(1, turn / 1.2)));
        }
        c.speed += (cap - c.speed) * (1 - Math.exp(-2.2 * dt));
        c.t += (c.speed * dt) / len;
        while (c.t >= 1) {
          c.t -= 1;
          const next = nodes[c.b].next;
          if (!next.length) { const a = rng.pick(drivable); c.a = a; c.b = rng.pick(nodes[a].next); c.t = 0; break; }
          c.a = c.b; c.b = rng.pick(next);
        }
        const a2 = nodes[c.a], b2 = nodes[c.b];
        c.x = a2.x + (b2.x - a2.x) * c.t; c.z = a2.z + (b2.z - a2.z) * c.t;
        const want = Math.atan2(b2.x - a2.x, b2.z - a2.z);
        c.yaw += Math.atan2(Math.sin(want - c.yaw), Math.cos(want - c.yaw)) * (1 - Math.exp(-5 * dt));
      }
      write();
    },
  };
}
