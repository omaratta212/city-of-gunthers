/** Cosmetic critters that also have the hair: the dog-walkers' dogs and a dozen fountain pigeons. */
import * as THREE from 'three';
import type { World } from '../contracts';
import type { Rng } from '../lib/rng';
import { ball, box, cone, merge } from './shapes';
import { hairAt } from './parts';
import { makeMaterial } from './rig';

const _m = new THREE.Matrix4(); const _q = new THREE.Quaternion(); const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _p = new THREE.Vector3(); const _s = new THREE.Vector3(1, 1, 1);
const put = (mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, yaw: number, pitch = 0, roll = 0, s = 1) => {
  _e.set(pitch, yaw, roll); _q.setFromEuler(_e); _s.set(s, s, s);
  mesh.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q, _s));
};
const dynMesh = (geo: THREE.BufferGeometry, n: number, shadow = false) => {
  const m = new THREE.InstancedMesh(geo, makeMaterial(), Math.max(1, n));
  m.count = n; m.visible = n > 0; m.frustumCulled = false; m.castShadow = shadow;
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return m;
};

/* ───────────────────────────── dogs ───────────────────────────── */

function dogGeo() {
  const fur = 0xc48a4a, dark = 0x8a5a2e;
  const parts = [
    box(0.24, 0.26, 0.6, { y: 0.4, color: fur }),
    box(0.2, 0.2, 0.22, { y: 0.52, z: 0.38, color: fur }), // head
    box(0.12, 0.1, 0.14, { y: 0.47, z: 0.52, color: 0xe8c9a0 }), // snout
    box(0.05, 0.04, 0.04, { y: 0.5, z: 0.6, color: 0x111111 }), // nose
    box(0.05, 0.12, 0.08, { x: 0.1, y: 0.52, z: 0.33, color: dark, rz: -0.3 }),
    box(0.05, 0.12, 0.08, { x: -0.1, y: 0.52, z: 0.33, color: dark, rz: 0.3 }), // ears
    box(0.04, 0.04, 0.02, { x: 0.05, y: 0.56, z: 0.495, color: 0x111111 }),
    box(0.04, 0.04, 0.02, { x: -0.05, y: 0.56, z: 0.495, color: 0x111111 }),
    box(0.05, 0.05, 0.22, { y: 0.52, z: -0.38, color: dark, rx: 0.9 }), // tail
    hairAt('normal', 0.5, 0, 0.58, 0.36), // THE HAIR on the dog
  ];
  for (const sx of [-1, 1]) for (const z of [-0.2, 0.2]) parts.push(box(0.07, 0.28, 0.07, { x: sx * 0.08, y: 0.14, z, color: dark }));
  return merge(parts);
}

export interface Dogs { mesh: THREE.InstancedMesh; update(dt: number, elapsed: number): void }
export interface DogOwner { x: number; z: number; yaw: number; speed: number; gy: number }

export function createDogs(owners: DogOwner[]): Dogs {
  const mesh = dynMesh(dogGeo(), owners.length, true);
  const d = owners.map((o) => ({ x: o.x + 0.7, z: o.z + 0.9, yaw: o.yaw, ph: o.x }));
  return {
    mesh,
    update(dt, elapsed) {
      owners.forEach((o, i) => {
        const s = Math.sin(o.yaw), c = Math.cos(o.yaw);
        const tx = o.x + s * 0.9 + c * 0.75, tz = o.z + c * 0.9 - s * 0.75;
        const k = 1 - Math.exp(-4 * dt);
        const p = d[i];
        const dx = tx - p.x, dz = tz - p.z; const dist = Math.hypot(dx, dz);
        p.x += dx * k; p.z += dz * k;
        if (dist > 0.05) p.yaw += Math.atan2(Math.sin(Math.atan2(dx, dz) - p.yaw), Math.cos(Math.atan2(dx, dz) - p.yaw)) * (1 - Math.exp(-8 * dt));
        else p.yaw += Math.atan2(Math.sin(o.yaw - p.yaw), Math.cos(o.yaw - p.yaw)) * k;
        const moving = Math.min(1, dist * 3 + o.speed * 0.4);
        p.ph += dt * 11 * moving;
        put(mesh, i, p.x, o.gy + Math.abs(Math.sin(p.ph)) * 0.045 * moving, p.z, p.yaw, Math.sin(p.ph) * 0.07 * moving, Math.sin(p.ph * 0.5) * 0.04 * moving);
      });
      mesh.instanceMatrix.needsUpdate = true;
      void elapsed;
    },
  };
}

/* ──────────────────────────── pigeons ──────────────────────────── */

function pigeonGeo() {
  return merge([
    ball(0.085, 7, 5, { y: 0.12, z: -0.01, sz: 1.35, color: 0x8d97a6 }),
    ball(0.05, 6, 4, { y: 0.2, z: 0.09, color: 0x6d7a8f }),
    box(0.035, 0.015, 0.05, { y: 0.195, z: 0.15, color: 0xf0a030 }), // beak
    box(0.11, 0.04, 0.12, { y: 0.14, z: -0.02, color: 0x6b7587 }), // wings
    cone(0.04, 0.12, 4, { y: 0.12, z: -0.16, rx: -Math.PI / 2 - 0.2, color: 0x4a5160 }), // tail
    box(0.01, 0.07, 0.01, { x: 0.025, y: 0.035, z: 0, color: 0xe86a8a }),
    box(0.01, 0.07, 0.01, { x: -0.025, y: 0.035, z: 0, color: 0xe86a8a }),
    box(0.1, 0.012, 0.1, { y: 0.215, z: 0.1, color: 0x3b4252 }),
  ]);
}
const pigeonHair = () => hairAt('normal', 0.17, 0, 0.245, 0.095);

interface Bird { x: number; z: number; hx: number; hz: number; yaw: number; t: number; dur: number; mode: 'peck' | 'hop' | 'fly' | 'perch'; fx: number; fz: number; tx: number; tz: number; h: number }

export interface Pigeons { meshes: THREE.InstancedMesh[]; update(dt: number, elapsed: number, player: THREE.Vector3): void }

export function createPigeons(world: World, rng: Rng, runtime: Rng): Pigeons {
  const fountain = world.pois.find((p) => p.kind === 'fountain');
  const c = fountain ? fountain.position : world.spawn;
  const R = fountain ? Math.max(1.6, fountain.radius * 0.55) : 2;
  const n = 12;
  const body = dynMesh(pigeonGeo(), n, true);
  const hair = dynMesh(pigeonHair(), n, false);
  const birds: Bird[] = [];
  const spot = (r: Rng) => { const a = r.range(0, 6.283), d = R + r.range(0.4, 3.2); return [c.x + Math.cos(a) * d, c.z + Math.sin(a) * d] as const; };
  for (let i = 0; i < n; i++) {
    const [x, z] = spot(rng);
    birds.push({ x, z, hx: x, hz: z, yaw: rng.range(-3, 3), t: rng.range(0, 2), dur: 1, mode: 'peck', fx: x, fz: z, tx: x, tz: z, h: 0 });
  }
  const set = (i: number, b: Bird, y: number, pitch: number) => { const gy = world.groundAt(b.x, b.z); put(body, i, b.x, gy + y, b.z, b.yaw, pitch); put(hair, i, b.x, gy + y, b.z, b.yaw, pitch); };
  return {
    meshes: [body, hair],
    update(dt, elapsed, player) {
      birds.forEach((b, i) => {
        const pd = Math.hypot(player.x - b.x, player.z - b.z);
        if (b.mode !== 'fly' && pd < 3) {
          const a = Math.atan2(b.x - player.x, b.z - player.z) + runtime.range(-0.7, 0.7);
          const d = runtime.range(5, 9);
          Object.assign(b, { mode: 'fly', t: 0, dur: runtime.range(0.9, 1.4), fx: b.x, fz: b.z, tx: b.x + Math.sin(a) * d, tz: b.z + Math.cos(a) * d, h: runtime.range(1.2, 2.4), yaw: a });
        }
        let y = 0, pitch = 0;
        b.t += dt;
        if (b.mode === 'fly') {
          const k = Math.min(1, b.t / b.dur);
          b.x = b.fx + (b.tx - b.fx) * k; b.z = b.fz + (b.tz - b.fz) * k;
          y = Math.sin(k * Math.PI) * b.h + 0.02; pitch = -0.4 * Math.cos(k * Math.PI) + Math.sin(elapsed * 40 + i) * 0.35;
          if (k >= 1) { b.mode = 'perch'; b.t = 0; }
        } else if (b.mode === 'perch') {
          if (pd > 7 && b.t > 3) { const [x, z] = spot(runtime); Object.assign(b, { mode: 'fly', t: 0, dur: 1.2, fx: b.x, fz: b.z, tx: x, tz: z, h: 1.2, yaw: Math.atan2(x - b.x, z - b.z) }); b.hx = x; b.hz = z; }
        } else if (b.mode === 'hop') {
          const k = Math.min(1, b.t / b.dur);
          b.x = b.fx + (b.tx - b.fx) * k; b.z = b.fz + (b.tz - b.fz) * k;
          y = Math.sin(k * Math.PI) * 0.1; pitch = -0.25 * Math.sin(k * Math.PI);
          if (k >= 1) { b.mode = 'peck'; b.t = 0; b.dur = runtime.range(0.5, 2.2); }
        } else {
          pitch = Math.max(0, Math.sin(b.t * 14 + i * 2)) * 0.6 * (b.t % 1.6 < 1 ? 1 : 0);
          if (b.t > b.dur) {
            const [x, z] = Math.hypot(b.x - b.hx, b.z - b.hz) > 3 ? [b.hx, b.hz] : [b.x + runtime.range(-0.5, 0.5), b.z + runtime.range(-0.5, 0.5)];
            Object.assign(b, { mode: 'hop', t: 0, dur: 0.22, fx: b.x, fz: b.z, tx: x, tz: z, yaw: Math.atan2(x - b.x, z - b.z) || b.yaw });
          }
        }
        set(i, b, y, pitch);
      });
      body.instanceMatrix.needsUpdate = true; hair.instanceMatrix.needsUpdate = true;
    },
  };
}
