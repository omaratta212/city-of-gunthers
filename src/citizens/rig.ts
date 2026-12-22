/**
 * The instanced Gunther renderer. One InstancedMesh per body part / accessory type,
 * written through `BodyRig.write(i, pose)`. No skeletons: legs/arms/head are pivoted instances.
 */
import * as THREE from 'three';
import type { Rng } from '../lib/rng';
import { ACCENTS, type Archetype } from './archetypes';
import { cellOffset, type Atlas } from './atlas';
import {
  ACCESSORIES, HIP, NECK_Y, SHOULDER, armGeo, handGeo, hairGeo, headGeo, legGeo, tieGeo, torsoGeo,
} from './parts';

export interface Look {
  arch: Archetype;
  cell: number;
  sleeve: THREE.Color;
  trousers: THREE.Color;
  tie: THREE.Color | null;
  skin: THREE.Color;
  scale: number;
  hair: 'normal' | 'odd' | 'toque';
  accessories: { id: string; color: THREE.Color }[];
}

export interface Pose {
  x: number; y: number; z: number;
  yaw: number;
  scale: number;
  bob: number;
  lean: number;
  legA: number; // left leg angle (right = -)
  armA: number; // left arm angle (right = -) unless armR override
  armR?: number;
  sit?: boolean;
  headYaw: number;
  headPitch: number;
}

const SKIN = [0xf2c9a5, 0xeebd96, 0xf5d0b0, 0xe8b48d];
const hueDist = (a: THREE.Color, b: THREE.Color) => {
  const A = { h: 0, s: 0, l: 0 }, B = { h: 0, s: 0, l: 0 };
  a.getHSL(A); b.getHSL(B);
  const d = Math.abs(A.h - B.h);
  return Math.min(d, 1 - d);
};

export function makeLook(rng: Rng, arch: Archetype, atlas: Atlas, odd: boolean): Look {
  const cell = rng.pick(arch.cells);
  const shirt = atlas.main[cell];
  const skin = new THREE.Color(arch.skin ?? rng.pick(SKIN));
  const sleeve = arch.sleeve === 'skin' ? skin.clone() : typeof arch.sleeve === 'number' ? new THREE.Color(arch.sleeve) : shirt.clone();
  let tie: THREE.Color | null = null;
  if (!arch.noTie) {
    const opts = ACCENTS.map((h) => new THREE.Color(h)).filter((c) => hueDist(c, shirt) > 0.12);
    tie = (opts.length ? rng.pick(opts) : new THREE.Color(0xf03e3e)).clone();
  }
  const accessories: Look['accessories'] = [];
  for (const id of arch.accessories) {
    const def = ACCESSORIES[id];
    if (!def) continue;
    const pool = def.tint === 'hat' ? arch.hats ?? [0x333338] : def.tint === 'accent' ? arch.accents ?? ACCENTS : null;
    accessories.push({ id, color: new THREE.Color(pool ? rng.pick(pool) : 0xffffff) });
  }
  // Every citizen is Gunther: mustard apron and round glasses over whatever the day's job is.
  const hasGlasses = accessories.some((a) => a.id === 'glasses' || a.id === 'shades');
  const kept = accessories.filter((a) => a.id !== 'apron' && a.id !== 'glasses');
  accessories.length = 0;
  accessories.push(...kept, { id: 'guntherapron', color: new THREE.Color(0xffffff) });
  if (!hasGlasses || arch.id === 'old' || arch.id === 'business') accessories.push({ id: 'roundglasses', color: new THREE.Color(0xffffff) });
  return {
    arch, cell, sleeve, skin, tie, accessories,
    trousers: new THREE.Color(rng.pick(arch.trousers)),
    scale: (arch.scale ?? 1) * rng.range(0.95, 1.06),
    hair: odd ? 'odd' : arch.noHair ? 'toque' : 'normal',
  };
}

type Pool = { mesh: THREE.InstancedMesh; n: number };

function makeMesh(geo: THREE.BufferGeometry, mat: THREE.Material, count: number, shadow: boolean): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, count));
  m.count = count;
  m.frustumCulled = false;
  m.castShadow = shadow;
  m.visible = count > 0;
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return m;
}

/** Standard Lambert + vertex colour (+ optional atlas map with per-instance cell offset). */
export function makeMaterial(atlas?: Atlas, double = false, glow = 0): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: atlas?.texture ?? null, side: double ? THREE.DoubleSide : THREE.FrontSide });
  if (glow) mat.emissive.setScalar(glow); // hair: platinum should shine even in shade
  if (atlas) {
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 instUv;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv += instUv;\n#endif');
    };
    mat.customProgramCacheKey = () => 'gunther-torso';
  }
  return mat;
}

export class BodyRig {
  readonly group = new THREE.Group();
  private torso: THREE.InstancedMesh; private tie: THREE.InstancedMesh | null = null;
  private head: THREE.InstancedMesh; private arms: THREE.InstancedMesh; private hands: THREE.InstancedMesh; private legs: THREE.InstancedMesh;
  private hairs: Record<string, Pool> = {};
  private acc: Record<string, THREE.InstancedMesh> = {};
  private slotOf: { tie: number; hair: number; acc: { id: string; idx: number }[] }[] = [];
  private looks: Look[];
  /** the platinum hair's glow — lifts a little after dark, so heads read at night */
  private hairMat: THREE.MeshLambertMaterial;

  private base = new THREE.Matrix4(); private tm = new THREE.Matrix4(); private hm = new THREE.Matrix4();
  private am = new THREE.Matrix4(); private bm = new THREE.Matrix4(); private lm = new THREE.Matrix4();
  private t = new THREE.Matrix4(); private r = new THREE.Matrix4();
  private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private s = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0);

  constructor(looks: Look[], atlas: Atlas) {
    this.looks = looks;
    const n = looks.length;
    const plain = makeMaterial();
    const torsoMat = makeMaterial(atlas);
    const accMat = makeMaterial(undefined, true);
    this.hairMat = makeMaterial(undefined, false, 0.2);
    this.torso = makeMesh(torsoGeo(), torsoMat, n, true);
    const uvs = new Float32Array(n * 2);
    looks.forEach((l, i) => { const [u, v] = cellOffset(l.cell); uvs[i * 2] = u; uvs[i * 2 + 1] = v; });
    this.torso.geometry.setAttribute('instUv', new THREE.InstancedBufferAttribute(uvs, 2));
    this.head = makeMesh(headGeo(), plain, n, true);
    this.arms = makeMesh(armGeo(), plain, n * 2, false);
    this.hands = makeMesh(handGeo(), plain, n * 2, false);
    this.legs = makeMesh(legGeo(), plain, n * 2, true);
    looks.forEach((l, i) => {
      this.head.setColorAt(i, l.skin);
      this.arms.setColorAt(i * 2, l.sleeve); this.arms.setColorAt(i * 2 + 1, l.sleeve);
      this.hands.setColorAt(i * 2, l.skin); this.hands.setColorAt(i * 2 + 1, l.skin);
      this.legs.setColorAt(i * 2, l.trousers); this.legs.setColorAt(i * 2 + 1, l.trousers);
      this.torso.setColorAt(i, new THREE.Color(0xffffff));
    });
    const white = new THREE.Color(0xffffff);
    for (const kind of ['normal', 'odd', 'toque'] as const) {
      const cnt = looks.filter((l) => l.hair === kind).length;
      const mesh = makeMesh(hairGeo(kind), kind === 'odd' ? plain : this.hairMat, cnt, true);
      this.hairs[kind] = { mesh, n: 0 };
    }
    const tieCount = looks.filter((l) => l.tie).length;
    if (tieCount) this.tie = makeMesh(tieGeo(), plain, tieCount, false);
    let ti = 0;
    for (let i = 0; i < n; i++) {
      const l = looks[i];
      const slot = { tie: -1, hair: 0, acc: [] as { id: string; idx: number }[] };
      if (l.tie && this.tie) { slot.tie = ti; this.tie.setColorAt(ti++, l.tie); }
      const hp = this.hairs[l.hair]; slot.hair = hp.n; hp.mesh.setColorAt(hp.n++, white);
      for (const a of l.accessories) {
        if (!this.acc[a.id]) {
          const cnt = looks.reduce((c, x) => c + x.accessories.filter((y) => y.id === a.id).length, 0);
          this.acc[a.id] = makeMesh(ACCESSORIES[a.id].build(), accMat, cnt, false);
          (this.acc[a.id].userData as { n: number }).n = 0;
        }
        const m = this.acc[a.id]; const u = m.userData as { n: number };
        m.setColorAt(u.n, a.color); slot.acc.push({ id: a.id, idx: u.n++ });
      }
      this.slotOf.push(slot);
    }
    for (const m of [this.torso, this.head, this.arms, this.hands, this.legs, this.tie, ...Object.values(this.hairs).map((h) => h.mesh), ...Object.values(this.acc)]) {
      if (!m) continue;
      if (m.instanceColor) m.instanceColor.setUsage(THREE.StaticDrawUsage);
      this.group.add(m);
    }
  }

  /** Write every instance matrix of citizen `i` for this pose. */
  write(i: number, o: Pose): void {
    const { base, tm, hm, am, bm, lm, t, r } = this;
    this.q.setFromAxisAngle(this.up, o.yaw);
    base.compose(this.p.set(o.x, o.y, o.z), this.q, this.s.set(o.scale, o.scale, o.scale));
    tm.copy(base).multiply(t.makeTranslation(0, o.bob, 0));
    if (o.lean) tm.multiply(t.makeTranslation(0, HIP.y, 0)).multiply(r.makeRotationX(o.lean)).multiply(t.makeTranslation(0, -HIP.y, 0));
    hm.copy(tm).multiply(t.makeTranslation(0, NECK_Y, 0)).multiply(r.makeRotationY(o.headYaw)).multiply(r.makeRotationX(o.headPitch)).multiply(t.makeTranslation(0, -NECK_Y, 0));
    const sl = this.slotOf[i];
    this.torso.setMatrixAt(i, tm);
    this.head.setMatrixAt(i, hm);
    if (sl.tie >= 0) this.tie?.setMatrixAt(sl.tie, tm);
    this.hairs[this.looks[i].hair].mesh.setMatrixAt(sl.hair, hm);
    const armR = o.armR ?? -o.armA;
    for (let k = 0; k < 2; k++) {
      const sgn = k === 0 ? -1 : 1;
      lm.copy(base).multiply(t.makeTranslation(sgn * HIP.x, HIP.y, 0)).multiply(r.makeRotationX(k === 0 || o.sit ? o.legA : -o.legA));
      this.legs.setMatrixAt(i * 2 + k, lm);
      const m = k === 0 ? am : bm;
      m.copy(tm).multiply(t.makeTranslation(sgn * SHOULDER.x, SHOULDER.y, 0)).multiply(r.makeRotationX(k === 0 ? o.armA : armR));
      this.arms.setMatrixAt(i * 2 + k, m);
      this.hands.setMatrixAt(i * 2 + k, m);
    }
    for (const a of sl.acc) {
      const slot = ACCESSORIES[a.id].slot;
      this.acc[a.id].setMatrixAt(a.idx, slot === 'head' ? hm : slot === 'torso' ? tm : slot === 'armR' ? bm : am);
    }
  }

  /** Platinum picks up a little more glow after dark, so heads read at night. */
  setNight(n: number): void {
    this.hairMat.emissive.setScalar(0.2 + 0.3 * n);
  }

  /** Call once per frame after all writes. */
  flush(): void {
    const all = [this.torso, this.head, this.arms, this.hands, this.legs, this.tie, ...Object.values(this.hairs).map((h) => h.mesh), ...Object.values(this.acc)];
    for (const m of all) if (m) m.instanceMatrix.needsUpdate = true;
    for (const m of all) if (m?.instanceColor) m.instanceColor.needsUpdate = true;
  }
}
