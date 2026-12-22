/** createCrowd: assembles looks, rig, walkers, taxis, dogs and pigeons into the Crowd contract. */
import * as THREE from 'three';
import type { Crowd, CitizenInfo, World } from '../contracts';
import { createRng } from '../lib/rng';
import { ARCHETYPES, byId } from './archetypes';
import { makeAtlas } from './atlas';
import { pickLine, type LineState } from './lines';
import { createDogs, createPigeons, type DogOwner } from './pets';
import { BodyRig, makeLook, type Look, type Pose } from './rig';
import { createTaxis } from './taxis';
import {
  Grid, buildGraph, edgeLength, heldArm, poseFor, stepWalker, wrap, type Walker,
} from './walkers';

const MAX_CROWD = 150;
const FAR = 80;
/** how far the chair stare reaches */
const STARE_R = 40;

export function createCrowd(world: World, seed: number): Crowd {
  const rng = createRng(seed ^ 0x6e7468);
  const runtime = createRng(seed ^ 0x51ed27);
  const lineState: LineState = { lineRng: createRng(seed ^ 0x11e5), oddSpoken: 0 };
  const graph = buildGraph(world);
  const nodes = graph.nodes;
  const atlas = makeAtlas(createRng(seed ^ 0xa71a5));

  const group = new THREE.Group();
  group.name = 'citizens';
  const citizens: CitizenInfo[] = [];
  const looks: Look[] = [];
  const walkers: Walker[] = [];

  // ── how many, who ──────────────────────────────────────────────
  const total = Math.round(edgeLength(nodes) / 12);
  const count = Math.min(MAX_CROWD, Math.max(8, total));
  const pool = ARCHETYPES.filter((a) => a.weight > 0);
  const bag = pool.filter(() => true);
  const weights = pool.map((a) => a.weight);
  const sumW = weights.reduce((a, b) => a + b, 0);
  const pickArch = () => { let r = rng.range(0, sumW); for (let i = 0; i < pool.length; i++) { r -= weights[i]; if (r <= 0) return pool[i]; } return pool[0]; };

  // odd one: seeded node, ≥ 60 m from spawn when the city is big enough
  const far = nodes.map((n, i) => ({ i, d: Math.hypot(n.x - world.spawn.x, n.z - world.spawn.z) })).sort((a, b) => b.d - a.d);
  const farEnough = far.filter((f) => f.d > 60);
  const oddNode = (farEnough.length ? rng.pick(farEnough) : far[0]).i;
  const oddIndex = rng.int(0, count - 1);

  for (let i = 0; i < count; i++) {
    const odd = i === oddIndex;
    const arch = odd ? byId('gunther') : i < bag.length ? bag[i] : pickArch();
    const look = makeLook(rng, arch, atlas, odd);
    let a = rng.int(0, nodes.length - 1);
    if (odd) a = oddNode;
    const b = nodes[a].next.length ? rng.pick(nodes[a].next) : a;
    const t = odd ? 0 : rng.next();
    const A = nodes[a], B = nodes[b];
    const sx = A.x + (B.x - A.x) * t, sz = A.z + (B.z - A.z) * t;
    const gy = world.groundAt(sx, sz);
    const info: CitizenInfo = {
      id: i, variant: arch.id, title: odd ? 'Gunther' : arch.title,
      position: new THREE.Vector3(sx, gy, sz), isOddOne: odd, inVehicle: false,
      height: 2.1 * look.scale,
    };
    const w: Walker = {
      info, look, x: sx, z: sz, yaw: Math.atan2(B.x - A.x, B.z - A.z), a, b,
      lat: rng.range(-0.9, 0.9), speed: rng.range(...arch.speed), v: 0, phase: rng.range(0, 6.28), stride: rng.range(3.1, 3.8),
      mode: 'walk', idleT: 0, face: 0, poi: null, lookUp: false, headYaw: 0, headPitch: 0, held: heldArm(look), frame: i,
      gy, before: undefined,
    };
    w.v = w.speed;
    if (!odd) {
      // ~15% start loitering at a café / chair / billboard node
      const idleNodes = nodes.map((_, k) => k).filter((k) => graph.poiAt[k]);
      if (idleNodes.length && rng.chance(0.15)) {
        const k = rng.pick(idleNodes), poi = graph.poiAt[k]!;
        w.a = k; w.b = nodes[k].next.length ? rng.pick(nodes[k].next) : k;
        w.x = nodes[k].x + rng.range(-1.6, 1.6); w.z = nodes[k].z + rng.range(-1.6, 1.6);
        w.gy = world.groundAt(w.x, w.z);
        w.mode = 'idle'; w.idleT = rng.range(6, 40); w.poi = poi; w.v = 0;
        w.face = Math.atan2(poi.position.x - w.x, poi.position.z - w.z); w.yaw = w.face;
        w.lookUp = poi.kind === 'billboard';
        info.position.set(w.x, w.gy, w.z);
      }
    }
    citizens.push(info); looks.push(look); walkers.push(w);
  }

  // ── taxis (+ drivers as extra instances in the same rig) ──────
  const taxis = createTaxis(world, rng);
  const driverIdx: number[] = [];
  for (let k = 0; k < taxis.count; k++) {
    const arch = byId('taxi-driver');
    const look = makeLook(rng, arch, atlas, false);
    look.scale = 0.8;
    const id = citizens.length;
    citizens.push({ id, variant: arch.id, title: arch.title, position: new THREE.Vector3(), isOddOne: false, inVehicle: true, height: 2.1 * look.scale });
    looks.push(look); driverIdx.push(id);
  }

  const rig = new BodyRig(looks, atlas);
  group.add(rig.group);
  if (taxis.mesh) group.add(taxis.mesh);

  const owners: DogOwner[] = walkers.filter((w) => w.look.arch.pet).map((w) => ({ get x() { return w.x; }, get z() { return w.z; }, get yaw() { return w.yaw; }, get speed() { return w.v; }, get gy() { return w.gy; } }));
  const dogs = createDogs(owners);
  group.add(dogs.mesh);
  const pigeons = createPigeons(world, rng, runtime);
  pigeons.meshes.forEach((m) => group.add(m));

  // ── runtime ─────────────────────────────────────────────────────
  const grid = new Grid();
  const pose: Pose = { x: 0, y: 0, z: 0, yaw: 0, scale: 1, bob: 0, lean: 0, legA: 0, armA: 0, headYaw: 0, headPitch: 0 };
  const push = new Float32Array(count * 2);
  const slow = new Float32Array(count);
  const seat = { x: 0, y: 0, z: 0, yaw: 0 };
  let talking: number | null = null;
  let stareAt: THREE.Vector3 | null = null;
  let frameNo = 0;
  const cols = world.colliders;
  const stats = { updates: 0, ms: 0, max: 0 };
  const report = () => {
    let meshes = 0, tris = 0;
    group.traverse((o) => {
      const m = o as THREE.InstancedMesh;
      if (!m.isInstancedMesh || !m.visible || m.count === 0) return;
      meshes++;
      const g = m.geometry; tris += ((g.index ? g.index.count : g.attributes.position.count) / 3) * m.count;
    });
    return { citizens: count, taxis: taxis.count, meshes, triangles: tris, avgUpdateMs: stats.ms / Math.max(1, stats.updates), maxUpdateMs: stats.max };
  };

  /** A citizen's own radius, for the player to bump against. */
  const BODY = 0.3;

  function avoid(i: number) {
    const w = walkers[i];
    let px = 0, pz = 0, sl = 1;
    const fx = Math.sin(w.yaw), fz = Math.cos(w.yaw);
    grid.each(w.x, w.z, (j) => {
      if (j === i) return;
      const o = walkers[j];
      const dx = w.x - o.x, dz = w.z - o.z; const d2 = dx * dx + dz * dz;
      if (d2 > 1.44 || d2 < 1e-6) return;
      const d = Math.sqrt(d2), f = (1.2 - d) / 1.2;
      px += (dx / d) * f * 1.4; pz += (dz / d) * f * 1.4;
      const ahead = (-dx * fx - dz * fz) / d; // other is in front of me
      if (ahead > 0.6 && o.v < w.v + 0.1) sl = Math.min(sl, Math.max(0.35, (d - 0.45) / 0.8));
    });
    push[i * 2] = px; push[i * 2 + 1] = pz; slow[i] = sl;
  }

  function collide(w: Walker) {
    for (let k = 0; k < cols.length; k++) {
      const c = cols[k], r = 0.3;
      if (w.x < c.minX - r || w.x > c.maxX + r || w.z < c.minZ - r || w.z > c.maxZ + r) continue;
      const l = w.x - (c.minX - r), rr = c.maxX + r - w.x, t = w.z - (c.minZ - r), b = c.maxZ + r - w.z;
      const m = Math.min(l, rr, t, b);
      if (m === l) w.x = c.minX - r; else if (m === rr) w.x = c.maxX + r; else if (m === t) w.z = c.minZ - r; else w.z = c.maxZ + r;
    }
  }

  return {
    group,
    citizens,
    nearest(pos, maxDist) {
      let best: CitizenInfo | null = null, bd = maxDist * maxDist;
      for (let i = 0; i < count; i++) {
        const p = citizens[i].position; const dx = p.x - pos.x, dz = p.z - pos.z; const d = dx * dx + dz * dz;
        if (d < bd) { bd = d; best = citizens[i]; }
      }
      return best;
    },
    setTalking(id, facing) {
      if (talking !== null && talking < count) { const w = walkers[talking]; if (w.mode === 'talk') { w.mode = 'walk'; w.v = 0; } }
      talking = null;
      if (id === null || id === undefined || id < 0 || id >= count) return;
      const w = walkers[id];
      talking = id; w.mode = 'talk';
      if (facing) w.face = Math.atan2(facing.x - w.x, facing.z - w.z);
    },
    lineFor(id) {
      const g = citizens[id];
      return g ? pickLine(lineState, id, g.variant, g.isOddOne) : 'Mm.';
    },
    stare(focus) { stareAt = focus; },
    bump(x, z, r, out) {
      // a citizen's body is a disk; whoever walks into one is eased aside, never held
      for (let i = 0; i < count; i++) {
        const w = walkers[i];
        const dx = x - w.x, dz = z - w.z, reach = r + BODY;
        const d2 = dx * dx + dz * dz;
        if (d2 >= reach * reach) continue;
        const d = Math.sqrt(d2);
        const push = (reach - d) * 0.5;
        if (d < 1e-4) { out.x += push; continue; }
        out.x += (dx / d) * push;
        out.z += (dz / d) * push;
      }
      taxis.bump(x, z, r, out);
    },
    devStats: report,
    update(dt, elapsed, mainPlayer) {
      const t0 = performance.now();
      dt = Math.min(dt, 0.1); frameNo++;
      rig.setNight(world.night()); // platinum reads a little brighter after dark
      const player = mainPlayer;
      grid.clear();
      for (let i = 0; i < count; i++) grid.add(i, walkers[i].x, walkers[i].z);
      for (let i = 0; i < count; i++) {
        const w = walkers[i];
        avoid(i);
        const dx = player.x - w.x, dz = player.z - w.z;
        const d = Math.hypot(dx, dz);
        // the chair stare: on-foot Gunthers within range stop and face the player
        const inStare = stareAt !== null && d < STARE_R;
        if (inStare !== (w.mode === 'stare')) {
          if (inStare) { w.before = w.mode; w.mode = 'stare'; }
          else { w.mode = w.before ?? 'walk'; w.before = undefined; }
          w.v = 0;
        }
        if (inStare) w.face = Math.atan2(dx, dz);
        const near = d < FAR;
        if (!near && (frameNo + i) % 4) continue; // far citizens: a quarter of the updates, 4× the step
        const step = near ? dt : dt * 4;
        stepWalker(graph, w, step, runtime, slow[i], push[i * 2], push[i * 2 + 1]);
        collide(w);
        w.gy = world.groundAt(w.x, w.z);
        w.info.position.set(w.x, w.gy, w.z);
        poseFor(w, step, dx, dz, d, near, pose);
        rig.write(i, pose);
        if (w.mode === 'talk') { w.headYaw += (wrap(Math.atan2(dx, dz) - w.yaw) - w.headYaw) * 0.2; }
      }
      // taxis
      taxis.update(dt, elapsed, player);
      for (let k = 0; k < driverIdx.length; k++) {
        taxis.seat(k, seat);
        const id = driverIdx[k], g = citizens[id];
        g.position.set(seat.x, seat.y, seat.z);
        const dx = player.x - seat.x, dz = player.z - seat.z, d = Math.hypot(dx, dz);
        const hy = d < 8 ? THREE.MathUtils.clamp(wrap(Math.atan2(dx, dz) - seat.yaw), -1.2, 1.2) : 0;
        pose.x = seat.x; pose.y = seat.y + 0.15; pose.sit = true; pose.z = seat.z; pose.yaw = seat.yaw; pose.scale = looks[id].scale;
        pose.bob = 0; pose.lean = 0; pose.legA = -1.45; pose.armA = -1.15; pose.armR = -1.15;
        pose.headYaw = hy * (0.5 + 0.5 * Math.min(1, (8 - Math.min(8, d)) / 2)); pose.headPitch = 0;
        rig.write(id, pose);
      }
      rig.flush();
      dogs.update(dt, elapsed);
      pigeons.update(dt, elapsed, player);
      { const ms = performance.now() - t0; stats.updates++; stats.ms += ms; stats.max = Math.max(stats.max, ms); }
    },
  };
}
