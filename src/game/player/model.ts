import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * The player's body: one skinned mesh built from rounded boxes.
 *
 * It is a rig, not a pile of parented meshes, because the card asks for "simple
 * walk/jog/idle limb animation" that still feels like a body — bending elbows
 * and knees, a foot that rolls heel-to-toe, hips that swing and sink. Rigid
 * pieces parented to each other cannot do that without seams at every joint.
 *
 * Bone order matters: `root` carries the figure's place in the world (position,
 * heading, squash) and has no vertex bound to it. Every other vertex is bound
 * rigidly to exactly one bone. Bones 4–9 are the left side; adding `SIDE` (6)
 * gives the matching right one.
 */
export const BONE = {
  root: 0,
  hips: 1,
  spine: 2,
  head: 3,
  armL: 4,
  foreL: 5,
  thighL: 6,
  shinL: 7,
  footL: 8,
  eyeL: 9,
  armR: 10,
  foreR: 11,
  thighR: 12,
  shinR: 13,
  footR: 14,
  eyeR: 15,
} as const;
/** right bone = left bone + SIDE */
export const SIDE = 6;
export const BONE_COUNT = 16;
/** metres from the floor to the hip joints when standing */
export const HIP_HEIGHT = 0.86;

/** the leg, measured on the bind pose below — animation.ts leans on these */
export const LEG = {
  /** hip joint → knee */
  thigh: 0.42,
  /** knee → the shoe's pivot */
  shin: 0.3225,
  /** how far ahead of the knee's plumb line the shoe's pivot sits */
  ankleFwd: 0.05,
  /** shoe pivot → sole */
  sole: 0.0775,
  /** shoe pivot → toe, and → heel */
  shoe: 0.165,
} as const;

/**
 * [parent, x, y, z] — where each bone sits in the bind pose, relative to its
 * parent. +Z is forward, +X is the figure's own left.
 */
const SKELETON: ReadonlyArray<readonly [number, number, number, number]> = [
  [-1, 0, 0, 0], // root
  [0, 0, HIP_HEIGHT, 0], // hips
  [1, 0, 0, 0], // spine
  [2, 0, 0.52, 0], // head
  [2, 0.3, 0.43, 0], // armL
  [4, 0, -0.29, 0], // foreL
  [1, 0.115, 0, 0], // thighL
  [6, 0, -LEG.thigh, 0], // shinL
  [7, 0, -LEG.shin, LEG.ankleFwd], // footL
  [3, 0.075, 0.175, 0.152], // eyeL
  [2, -0.3, 0.43, 0], // armR
  [10, 0, -0.29, 0], // foreR
  [1, -0.115, 0, 0], // thighR
  [12, 0, -LEG.thigh, 0], // shinR
  [13, 0, -LEG.shin, LEG.ankleFwd], // footR
  [3, -0.075, 0.175, 0.152], // eyeR
];

const HOODIE = '#8b8e93';
const HOOD = '#7c7f85';
const JEANS = '#41597e';
const SKIN = '#e9b794';
const HAIR = '#241b18';
const SHOE = '#ece6da';
const SOLE = '#6d7177';
const BELT = '#5a4432';
const BUCKLE = '#d9b45a';
const WHITE = '#fbf7ee';
const PUPIL = '#1c1a22';

const IDENTITY = new THREE.Matrix4();
const tint = new THREE.Color();

/** every vertex of `geo` follows one bone, fully */
function bind(geo: THREE.BufferGeometry, bone: number): void {
  const n = geo.attributes.position.count;
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4).fill(bone), 4));
  const w = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) w[i * 4] = 1;
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(w, 4));
}

function paint(geo: THREE.BufferGeometry, color: string): void {
  tint.set(color);
  const n = geo.attributes.position.count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    c[i * 3] = tint.r;
    c[i * 3 + 1] = tint.g;
    c[i * 3 + 2] = tint.b;
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
}

/** Collects body parts. `m` is 1 for the centre line and the left side, −1 to mirror a side. */
class Body {
  readonly chunks: THREE.BufferGeometry[] = [];
  private readonly m: 1 | -1;

  constructor(m: 1 | -1) {
    this.m = m;
  }

  /** the same bone on the mirrored side */
  side(b: number): number {
    return this.m === 1 ? b : b + SIDE;
  }

  /** a rounded box of the given size, centred at (x, y, z) in bind-pose coordinates */
  box(bone: number, color: string, w: number, h: number, d: number, x: number, y: number, z: number, r = 0.045): this {
    const rad = Math.max(0.004, Math.min(r, w / 2 - 0.004, h / 2 - 0.004, d / 2 - 0.004));
    return this.add(new RoundedBoxGeometry(w, h, d, 2, rad), bone, color, x, y, z);
  }

  add(source: THREE.BufferGeometry, bone: number, color: string, x: number, y: number, z: number): this {
    // rounded boxes come unindexed, spheres and cylinders indexed; merge wants one or the other
    const geo = source.index ? source.toNonIndexed() : source;
    geo.translate(x * this.m, y, z);
    bind(geo, bone);
    paint(geo, color);
    this.chunks.push(geo);
    return this;
  }
}

function half(m: 1 | -1): Body {
  const b = new Body(m);
  const { hips, spine, head, armL, foreL, thighL, shinL, footL, eyeL } = BONE;
  if (m === 1) {
    // --- centre line ---
    b.box(hips, JEANS, 0.36, 0.2, 0.24, 0, 0.84, 0, 0.07); // seat of the jeans
    b.box(hips, BELT, 0.385, 0.05, 0.25, 0, 0.955, 0, 0.012);
    b.box(hips, BUCKLE, 0.05, 0.035, 0.02, 0, 0.955, 0.132, 0.008);
    b.box(spine, HOODIE, 0.5, 0.5, 0.3, 0, 1.17, 0, 0.11); // torso
    b.box(spine, HOOD, 0.34, 0.2, 0.12, 0, 1.3, -0.16, 0.055); // hood, folded on the back
    b.box(spine, HOOD, 0.3, 0.13, 0.05, 0, 1.03, 0.145, 0.02); // kangaroo pocket
    b.box(spine, HOOD, 0.03, 0.42, 0.02, 0, 1.15, 0.153, 0.008); // zip
    b.add(new THREE.CylinderGeometry(0.075, 0.075, 0.1, 10), spine, SKIN, 0, 1.425, 0);
    b.box(head, SKIN, 0.3, 0.36, 0.32, 0, 1.56, 0, 0.1); // head
    b.box(head, HAIR, 0.325, 0.15, 0.345, 0, 1.68, -0.008, 0.09); // cap of dark hair
    b.box(head, HAIR, 0.315, 0.26, 0.1, 0, 1.62, -0.13, 0.04); // and down the back
    b.box(head, HAIR, 0.26, 0.07, 0.06, 0.03, 1.695, 0.16, 0.025); // fringe
    b.box(head, SKIN, 0.07, 0.07, 0.08, 0, 1.52, 0.17, 0.03); // nose
  }
  // --- one side, mirrored for the other ---
  b.box(head, SKIN, 0.05, 0.09, 0.07, 0.17, 1.54, 0, 0.02); // ear
  b.add(new THREE.SphereGeometry(0.034, 10, 8), b.side(eyeL), WHITE, 0.075, 1.555, 0.152);
  b.add(new THREE.SphereGeometry(0.0155, 8, 6), b.side(eyeL), PUPIL, 0.075, 1.555, 0.18);
  b.box(b.side(armL), HOODIE, 0.145, 0.31, 0.16, 0.3, 1.15, 0, 0.06); // upper sleeve
  b.box(b.side(foreL), HOODIE, 0.135, 0.19, 0.15, 0.3, 0.915, 0, 0.06);
  b.box(b.side(foreL), SKIN, 0.115, 0.16, 0.13, 0.3, 0.755, 0, 0.05); // hand
  b.box(b.side(thighL), JEANS, 0.185, 0.45, 0.21, 0.115, 0.66, 0, 0.07); // thigh
  b.box(b.side(shinL), JEANS, 0.165, 0.35, 0.19, 0.115, 0.265, 0, 0.06); // shin
  // the shoe pivots at its own bone, so it can stay flat while the shin tilts
  b.box(b.side(footL), SHOE, 0.17, 0.085, 0.32, 0.115, 0.1175, 0.05, 0.035); // sneaker
  b.box(b.side(footL), SOLE, 0.175, 0.035, 0.33, 0.115, 0.0575, 0.05, 0.012); // sole — its underside is the floor
  return b;
}

function buildGeometry(): THREE.BufferGeometry {
  const chunks = [...half(1).chunks, ...half(-1).chunks];
  const geo = mergeGeometries(chunks, false);
  if (!geo) throw new Error('player: the body parts did not merge — they must share one attribute set');
  for (const c of chunks) c.dispose();
  geo.computeBoundingSphere();
  return geo;
}

export interface PlayerModel {
  group: THREE.Group;
  mesh: THREE.SkinnedMesh;
  bones: THREE.Bone[];
  material: THREE.MeshStandardMaterial;
}

export function buildPlayer(): PlayerModel {
  const bones: THREE.Bone[] = SKELETON.map(([, x, y, z]) => {
    const bone = new THREE.Bone();
    bone.position.set(x, y, z);
    return bone;
  });
  SKELETON.forEach(([parent], i) => {
    if (parent >= 0) bones[parent].add(bones[i]);
  });

  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, transparent: true });
  const mesh = new THREE.SkinnedMesh(buildGeometry(), material);
  // The mesh itself never moves — `root` does the carrying. With the mesh's own
  // matrix the identity, every vertex lands exactly where its bone puts it.
  bones[BONE.root].updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones), IDENTITY);
  mesh.frustumCulled = false; // the bind pose sits at the origin; the player does not
  mesh.castShadow = true;
  mesh.name = 'player-body';

  const group = new THREE.Group();
  group.name = 'player';
  group.add(bones[BONE.root], mesh);
  return { group, mesh, bones, material };
}
