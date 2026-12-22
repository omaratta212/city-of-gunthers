/**
 * The mug run: oversized coffees standing on the pavement, each under a plume
 * of steam tall enough to spot over the rooftops. One instanced cup, one plume,
 * one glow, three puffs per mug — four draw calls for the whole quest.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TUNE } from './config';
import { smooth } from './math';
import { groundGlow, plume } from './textures';

/** the cup is modelled 0.95 m tall; the one on the street is this fraction of that — a big mug, not a bucket */
const SIZE = 0.5;
const HEIGHT = 0.95 * SIZE;
/** metres: how high the steam climbs — the column that says "coffee, over here" */
const PLUME = 16;
/** seconds: one mug's birth, and the pop when one is run through */
const BIRTH = 0.5;
const POP = 0.55;
/** radians a second, and radians a second again: the idle turn and the bob */
const SPIN = 0.5;
const BOB = 1.5;
/** seconds for one puff of steam to climb out of a mug */
const RISE = 1.7;
const PUFFS = 3;
const TAU = Math.PI * 2;
/** the golden angle: every mug turns and bobs out of step with the others */
const GOLDEN = 2.39996;

const CREAM = 0xf3ead8;
const CHINA = 0xe6dccb;

/** A stripe's edge is two points at the same height, so the paint stops on a line. */
function wall(y: number): THREE.Vector2 {
  return new THREE.Vector2(0.34 + (0.07 * y) / HEIGHT, y);
}

/** The cup and its handle, painted by height. One geometry, one draw call. */
function cupGeometry(): THREE.BufferGeometry {
  const profile = [new THREE.Vector2(0, 0.03), new THREE.Vector2(0.26, 0.03), wall(0.07)];
  for (const y of [0.46, 0.6, 0.635, 0.93, 0.95]) {
    profile.push(wall(y - 0.0006), wall(y));
  }
  // over the lip, down the inside, and across the coffee
  profile.push(new THREE.Vector2(0.37, 0.95), new THREE.Vector2(0.355, 0.72), new THREE.Vector2(0.352, 0.72), new THREE.Vector2(0, 0.72));
  const coffee = profile.length - 2;
  const body = new THREE.LatheGeometry(profile, 16);
  paint(body, coffee);
  // a whole ring: the half inside the cup is under the coffee, and so hides itself
  const handle = new THREE.TorusGeometry(0.19, 0.06, 7, 14);
  handle.translate(0.42, 0.95 * 0.5, 0);
  paint(handle, Infinity);
  const merged = mergeGeometries([body, handle]);
  if (!merged) throw new Error('mug: the cup and the handle would not merge');
  return merged.scale(SIZE, SIZE, SIZE);
}

/** Cream china, a burnt-orange band, a forest-green line — and coffee from `coffee` on. */
function paint(g: THREE.BufferGeometry, coffee: number): void {
  const pos = g.getAttribute('position');
  const colour = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    c.set(y < 0.46 ? CREAM : y < 0.6 ? 0xd9772f : y < 0.635 ? 0x2f5d46 : CHINA);
    if (i >= coffee) c.set(0x4a2a14);
    colour[i * 3] = c.r;
    colour[i * 3 + 1] = c.g;
    colour[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colour, 3));
}

/** Two upright quads crossed at right angles: a column from every side. */
function plumeGeometry(): THREE.BufferGeometry {
  const one = new THREE.PlaneGeometry(1.5, PLUME).translate(0, PLUME / 2, 0);
  const other = one.clone().rotateY(Math.PI / 2);
  const merged = mergeGeometries([one, other]);
  if (!merged) throw new Error('mug: the two sides of the plume would not merge');
  return merged;
}

function instanced(geometry: THREE.BufferGeometry, material: THREE.Material, count: number): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  // the mugs are spread over the whole city: culling by the base geometry's bounds would hide them
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return mesh;
}

export class Mugs {
  readonly group = new THREE.Group();
  /** how many have been run through */
  private taken = 0;
  /** the surface each mug stands on: curbs differ by 12 cm */
  private readonly gy: Float32Array;
  private readonly birth: Float64Array;
  private readonly gone: Float64Array;
  private readonly phase: Float64Array;
  private readonly cup: THREE.InstancedMesh;
  private readonly glow: THREE.InstancedMesh;
  private readonly steam: THREE.InstancedMesh;
  private readonly puff: THREE.InstancedMesh;
  private readonly sheet: THREE.Texture;
  private readonly dummy = new THREE.Object3D();
  private readonly tint = new THREE.Color();

  constructor(readonly spots: ReadonlyArray<{ x: number; z: number }>, groundAt: (x: number, z: number) => number = () => 0) {
    const n = spots.length;
    // each mug stands on the pavement's own height, whatever the city made it
    this.gy = Float32Array.from(spots, (s) => groundAt(s.x, s.z));
    this.birth = new Float64Array(n);
    this.gone = new Float64Array(n).fill(-1);
    this.phase = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      this.birth[i] = 0.25 + i * 0.07;
      this.phase[i] = i * GOLDEN;
    }
    this.sheet = plume();
    this.cup = instanced(
      cupGeometry(),
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        flatShading: true,
        roughness: 0.38,
        side: THREE.DoubleSide,
        emissive: 0x8a4a12,
        emissiveIntensity: 0.24,
      }),
      n,
    );
    this.cup.castShadow = true;
    this.glow = instanced(
      // the glow is the pickup: its rim sits at TUNE.mugs.pickup, so what you see is what counts
      new THREE.PlaneGeometry(TUNE.mugs.pickup * 2, TUNE.mugs.pickup * 2).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: groundGlow(),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      n,
    );
    this.steam = instanced(
      plumeGeometry(),
      new THREE.MeshBasicMaterial({
        map: this.sheet,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      n,
    );
    this.puff = instanced(
      new THREE.IcosahedronGeometry(1, 1),
      new THREE.MeshBasicMaterial({ color: 0xfff4e2, transparent: true, opacity: 0.5, depthWrite: false }),
      n * PUFFS,
    );
    this.tint.setScalar(1);
    for (let i = 0; i < n; i++) {
      this.cup.setColorAt(i, this.tint);
      this.glow.setColorAt(i, this.tint);
      this.steam.setColorAt(i, this.tint);
    }
    this.group.add(this.cup, this.glow, this.steam, this.puff);
  }

  get collected(): number {
    return this.taken;
  }

  get total(): number {
    return this.spots.length;
  }

  /** `?debug` reads this: is the mug at `i` still standing? */
  standing(i: number): boolean {
    return i >= 0 && i < this.spots.length && this.gone[i] < 0;
  }

  /** The standing mug nearest to a point, or null once the card is full. Only the readout asks. */
  nearestTo(x: number, z: number): { x: number; z: number } | null {
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < this.spots.length; i++) {
      if (this.gone[i] >= 0) continue;
      const at = this.spots[i];
      const d = (at.x - x) ** 2 + (at.z - z) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best < 0 ? null : this.spots[best];
  }

  /**
   * Turn, bob, steam. Returns the index of a mug run through this frame, or −1.
   * `time` is seconds since the page loaded: it only drives cosmetics.
   */
  update(dt: number, time: number, x: number, z: number): number {
    let lost = -1;
    this.sheet.offset.y -= (dt * 0.35) / 3;
    for (let i = 0; i < this.spots.length; i++) {
      const at = this.spots[i];
      const phase = this.phase[i];
      const b = (time - this.birth[i]) / BIRTH;
      const born = b >= 1 ? 1 : b <= 0 ? 0 : (1 + 0.22 * Math.sin(Math.PI * b)) * b * b * (3 - 2 * b);
      let scale = born;
      let lift = 0;
      if (this.gone[i] < 0) {
        if (lost < 0 && Math.abs(x - at.x) < TUNE.mugs.pickup && Math.abs(z - at.z) < TUNE.mugs.pickup) {
          const reach = Math.hypot(x - at.x, z - at.z);
          if (reach < TUNE.mugs.pickup) {
            this.gone[i] = time;
            this.taken++;
            lost = i;
          }
        }
      } else {
        const k = (time - this.gone[i]) / POP;
        if (k >= 1) {
          this.hide(i);
          continue;
        }
        // a pop: it swells, lifts, spins off its own steam, and is gone
        scale = (1 + 0.45 * smooth(0, 0.5, k)) * (1 - smooth(0.4, 1, k));
        lift = 1.1 * k * k;
      }
      const sway = Math.sin(BOB * time + phase);
      const gy = this.gy[i];
      const d = this.dummy;
      d.position.set(at.x, gy + 0.02 + 0.05 * sway + lift, at.z);
      d.rotation.set(0, SPIN * time + phase + lift * 6, 0);
      d.scale.setScalar(scale);
      d.updateMatrix();
      this.cup.setMatrixAt(i, d.matrix);

      const wide = scale * (1 + 0.08 * sway) * (1 + 2.2 * smooth(0, 0.6, lift));
      d.position.set(at.x, gy + 0.035, at.z);
      d.rotation.set(-Math.PI / 2, 0, 0);
      d.scale.setScalar(Math.max(wide, 1e-6));
      d.updateMatrix();
      this.glow.setMatrixAt(i, d.matrix);
      this.tint.setScalar((0.8 + 0.2 * sway) * (1 - smooth(0.1, 0.8, lift)));
      this.glow.setColorAt(i, this.tint);

      const rise = lift * 4;
      d.position.set(at.x, gy + HEIGHT * 0.9 * scale + rise, at.z);
      d.rotation.set(0, phase - SPIN * time, 0);
      d.scale.set(scale, scale * (0.85 + 0.15 * Math.sin(0.9 * time + phase)), scale);
      d.updateMatrix();
      this.steam.setMatrixAt(i, d.matrix);
      this.tint.setScalar((0.75 + 0.25 * sway) * (1 - smooth(0, 0.25, lift)));
      this.steam.setColorAt(i, this.tint);

      for (let j = 0; j < PUFFS; j++) {
        const t = (time / RISE + phase / TAU + j / PUFFS) % 1;
        d.position.set(
          at.x + 0.13 * Math.sin(t * 6 + phase + j * 2.1),
          gy + HEIGHT * scale + 0.05 * sway + t * 1.05 + rise,
          at.z + 0.13 * Math.cos(t * 5 + phase + j * 1.7),
        );
        d.rotation.set(0, 0, 0);
        d.scale.setScalar(Math.max(scale * 0.13 * Math.sin(Math.PI * t) * (0.6 + 0.8 * t), 1e-6));
        d.updateMatrix();
        this.puff.setMatrixAt(i * PUFFS + j, d.matrix);
      }
    }
    this.cup.instanceMatrix.needsUpdate = true;
    this.glow.instanceMatrix.needsUpdate = true;
    this.steam.instanceMatrix.needsUpdate = true;
    this.puff.instanceMatrix.needsUpdate = true;
    this.glow.instanceColor!.needsUpdate = true;
    this.steam.instanceColor!.needsUpdate = true;
    return lost;
  }

  /** A collected mug: cup, glow, steam and puffs all shrink to nothing. */
  private hide(i: number): void {
    const d = this.dummy;
    d.position.set(0, -50, 0);
    d.rotation.set(0, 0, 0);
    d.scale.setScalar(1e-6);
    d.updateMatrix();
    this.cup.setMatrixAt(i, d.matrix);
    this.glow.setMatrixAt(i, d.matrix);
    this.steam.setMatrixAt(i, d.matrix);
    for (let j = 0; j < PUFFS; j++) this.puff.setMatrixAt(i * PUFFS + j, d.matrix);
  }
}
