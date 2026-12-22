/**
 * World bench — the city on its own, no game and no crowd, for looking at it
 * from exactly where you want, at exactly what hour.
 *
 *   /src/world/bench/bench.html?seed=1994&tod=0.72
 *     &cam=x,y,z&look=x,y,z   camera and target (default: behind the spawn, at the chair)
 *     &tod=0.72               hour (0.72 = golden hour); add &run to let time move
 *     &top                    top-down, like the stub game's ?top
 *     &nav                    the navigation overlay
 *     &selftest               prove the nav assertion can fail (injects faults)
 *
 * Read the numbers off `window.__bench` (build time, draw calls, triangles).
 */
import * as THREE from 'three';
import { createWorld } from '../index';
import { validateWorld } from '../nav';
import { DAY_SECONDS, START_TOD } from '../sky';

const q = new URLSearchParams(location.search);
const num = (k: string, d: number): number => (q.has(k) && Number.isFinite(Number(q.get(k))) ? Number(q.get(k)) : d);
const vec = (k: string, d: number[]): THREE.Vector3 => {
  const v = (q.get(k) ?? '').split(',').map(Number);
  return v.length === 3 && v.every(Number.isFinite) ? new THREE.Vector3(v[0], v[1], v[2]) : new THREE.Vector3(d[0], d[1], d[2]);
};

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.setSize(innerWidth, innerHeight);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 900);

const t0 = performance.now();
const world = createWorld(num('seed', 1994));
const buildMs = performance.now() - t0;
scene.add(world.group);
world.update(((num('tod', 0.72) - START_TOD + 1) % 1) * DAY_SECONDS, 0);

const sp = world.spawn;
camera.position.copy(vec('cam', [sp.x - 3.5, 5.4, sp.z + 7]));
camera.lookAt(vec('look', [-10, 1.2, 4]));
if (q.has('top')) {
  camera.position.set(0, world.halfSize * 1.6, 0.01);
  camera.lookAt(0, 0, 0);
}

if (q.has('selftest')) {
  const base = { colliders: world.colliders, sidewalks: world.sidewalks, roads: world.roads, pois: world.pois, spawn: world.spawn };
  const n = world.sidewalks[40];
  const m = world.sidewalks[n.next[0]];
  const over = (p: { x: number; z: number }, r: number) => ({ minX: p.x - r, maxX: p.x + r, minZ: p.z - r, maxZ: p.z + r });
  const clean = validateWorld(base).length;
  const onNode = validateWorld({ ...base, colliders: [...world.colliders, over(n, 0.5)] }).length;
  const onEdge = validateWorld({ ...base, colliders: [...world.colliders, over({ x: (n.x + m.x) / 2, z: (n.z + m.z) / 2 }, 0.05)] }).length;
  const broken = validateWorld({ ...base, sidewalks: world.sidewalks.map((p, i) => (i === 40 ? { ...p, next: [] } : p)) }).length;
  const onSpawn = validateWorld({ ...base, colliders: [...world.colliders, over(world.spawn, 1)] }).length;
  console.log(`[bench] selftest violations — clean: ${clean}, collider on a node: ${onNode}, across an edge: ${onEdge}, isolated node: ${broken}, on the spawn: ${onSpawn}`);
}

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});

let last = performance.now();
let frames = 0;
const bench = { renderer, scene, camera, world, buildMs, calls: 0, triangles: 0, frames: 0, seconds: 0 };
(window as unknown as { __bench: typeof bench }).__bench = bench;
renderer.setAnimationLoop(() => {
  const now = performance.now();
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (q.has('run')) world.update(dt, 0);
  const a = performance.now();
  renderer.render(scene, camera);
  bench.seconds += (performance.now() - a) / 1000;
  bench.frames = ++frames;
  bench.calls = renderer.info.render.calls;
  bench.triangles = renderer.info.render.triangles;
});
console.log(
  `[bench] seed ${num('seed', 1994)}: built in ${buildMs.toFixed(0)} ms — ` +
    `${world.colliders.length} colliders, ${world.sidewalks.length} walk nodes, ${world.roads.length} lane nodes, ${world.pois.length} POIs, tod ${world.timeOfDay().toFixed(3)}`,
);
