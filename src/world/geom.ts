/**
 * Geometry builder. Everything static in the city is appended, triangle by
 * triangle, into a handful of `Geo` buffers (position / normal / uv / colour)
 * so the whole world is a few draw calls. No meshes per prop.
 *
 * Coordinates are metres, y up. A `Geo` carries an optional local→world frame
 * (`sub()`), so a prop can be authored in its own little space and stamped
 * anywhere. Vertex colours are linear RGB (`rgb()` converts from sRGB hex).
 */
import * as THREE from 'three';

export type RGB = [number, number, number];

const rgbCache = new Map<number, RGB>();
export const WHITE: RGB = [1, 1, 1];
const IDX = [0, 1, 2, 0, 2, 3];
const UP = new THREE.Vector3(0, 1, 0);
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();

/** sRGB hex → linear RGB (the form a vertex-colour attribute wants). */
export function rgb(hex: number): RGB {
  let c = rgbCache.get(hex);
  if (!c) {
    const t = new THREE.Color(hex);
    c = [t.r, t.g, t.b];
    rgbCache.set(hex, c);
  }
  return c;
}
export const mul = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
export const mixc = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/** Growable float buffer. */
class Buf {
  a = new Float32Array(1 << 13);
  n = 0;
  private room(k: number): void {
    if (this.n + k > this.a.length) {
      const b = new Float32Array(this.a.length * 2 + k);
      b.set(this.a.subarray(0, this.n));
      this.a = b;
    }
  }
  push1(v: number): void {
    this.room(1);
    this.a[this.n++] = v;
  }
  push2(u: number, v: number): void {
    this.room(2);
    this.a[this.n++] = u;
    this.a[this.n++] = v;
  }
  push3(x: number, y: number, z: number): void {
    this.room(3);
    const a = this.a;
    const n = this.n;
    a[n] = x;
    a[n + 1] = y;
    a[n + 2] = z;
    this.n = n + 3;
  }
  view(): Float32Array {
    return this.a.subarray(0, this.n);
  }
}

// Box face bits.
export const F_PZ = 1;
export const F_NZ = 2;
export const F_PX = 4;
export const F_NX = 8;
export const F_PY = 16;
export const F_NY = 32;
export const F_SIDES = 15;
export const F_ALL = 63;

export interface BoxOpts {
  faces?: number;
  /** Metres per texture repeat; 0 = no UVs. */
  uv?: number;
  /** Atlas tile [u0,v0,u1,v1] on every face (overrides `uv`). */
  tile?: ArrayLike<number>;
  side?: RGB;
  top?: RGB;
  bottom?: RGB;
  /** Value for the extra channel (see `addExtra`). */
  ev?: number;
}

export class Geo {
  pos = new Buf();
  nrm = new Buf();
  uv = new Buf();
  col = new Buf();
  tris = 0;
  /** Current local→world frame. Set through `sub()`. */
  m: THREE.Matrix4 | null = null;
  private extra: { name: string; buf: Buf } | null = null;
  private p = new Float32Array(12);
  /** `face` emits one triangle (corners 0,1,2) instead of a quad. Set by `addGeometry`. */
  private one = false;

  /** Adds a per-vertex float channel, filled by `BoxOpts.ev` / `face(..., ev)`. */
  addExtra(name: string): void {
    this.extra = { name, buf: new Buf() };
  }

  /** One flat quad: 12 numbers, four corners, CCW seen from the front. */
  face(q: ArrayLike<number>, c: RGB, tile?: ArrayLike<number>, uvMetres = 0, ev?: number): void {
    const m = this.m;
    const p = this.p;
    if (m) {
      const e = m.elements;
      for (let i = 0; i < 12; i += 3) {
        const x = q[i];
        const y = q[i + 1];
        const z = q[i + 2];
        p[i] = e[0] * x + e[4] * y + e[8] * z + e[12];
        p[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
        p[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      }
    } else {
      for (let i = 0; i < 12; i++) p[i] = q[i];
    }
    const ux = p[3] - p[0];
    const uy = p[4] - p[1];
    const uz = p[5] - p[2];
    const vx = p[6] - p[0];
    const vy = p[7] - p[1];
    const vz = p[8] - p[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    const ax = Math.abs(nx);
    const ay = Math.abs(ny);
    const az = Math.abs(nz);
    const flat = ay >= ax && ay >= az;
    const alongZ = ax >= az;
    const ex = ev !== undefined ? this.extra : null;
    const n = this.one ? 3 : 6;
    for (let k = 0; k < n; k++) {
      const i = IDX[k];
      const X = p[i * 3];
      const Y = p[i * 3 + 1];
      const Z = p[i * 3 + 2];
      this.pos.push3(X, Y, Z);
      this.nrm.push3(nx, ny, nz);
      this.col.push3(c[0], c[1], c[2]);
      if (tile) this.uv.push2(i === 1 || i === 2 ? tile[2] : tile[0], i >= 2 ? tile[3] : tile[1]);
      else if (uvMetres > 0) {
        // World-aligned box mapping: pick the plane the face lies in.
        if (flat) this.uv.push2(X / uvMetres, Z / uvMetres);
        else if (alongZ) this.uv.push2(Z / uvMetres, Y / uvMetres);
        else this.uv.push2(X / uvMetres, Y / uvMetres);
      } else this.uv.push2(0, 0);
      if (ex) ex.buf.push1(ev ?? 0);
    }
    this.tris += n / 3;
  }

  /** Triangle a,b,c with its front forced toward (rx,ry,rz). */
  triO(a: ArrayLike<number>, b: ArrayLike<number>, c: ArrayLike<number>, col: RGB, rx: number, ry: number, rz: number): void {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    const dot = (uy * vz - uz * vy) * rx + (uz * vx - ux * vz) * ry + (ux * vy - uy * vx) * rz;
    const p = this.p;
    const flip = dot < 0;
    const m0 = a;
    const m1 = flip ? c : b;
    const m2 = flip ? b : c;
    for (let i = 0; i < 3; i++) {
      p[i] = m0[i];
      p[3 + i] = m1[i];
      p[6 + i] = m2[i];
      p[9 + i] = m0[i];
    }
    this.one = true;
    this.face(p, col);
    this.one = false;
  }

  /** Axis-aligned box (in the current frame). */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: RGB, o?: BoxOpts): void {
    const f = o?.faces ?? F_ALL;
    const uvM = o?.uv ?? 0;
    const side = o?.side ?? c;
    const top = o?.top ?? c;
    const bot = o?.bottom ?? c;
    const ev = o?.ev;
    const tile = o?.tile;
    const p = this.p;
    const q = (
      ax: number, ay: number, az: number, bx: number, by: number, bz: number,
      cx: number, cy: number, cz: number, dx: number, dy: number, dz: number, col: RGB,
    ): void => {
      p[0] = ax; p[1] = ay; p[2] = az; p[3] = bx; p[4] = by; p[5] = bz;
      p[6] = cx; p[7] = cy; p[8] = cz; p[9] = dx; p[10] = dy; p[11] = dz;
      this.face(p, col, tile, uvM, ev);
    };
    if (f & F_PZ) q(x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1, side);
    if (f & F_NZ) q(x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0, side);
    if (f & F_PX) q(x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1, side);
    if (f & F_NX) q(x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0, side);
    if (f & F_PY) q(x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0, top);
    if (f & F_NY) q(x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1, bot);
  }

  /** Textured quad facing local +z, carrying an atlas tile. Corners: (x0,y0) bottom-left. */
  plate(x0: number, y0: number, x1: number, y1: number, z: number, tile: ArrayLike<number>, c: RGB = WHITE): void {
    const p = this.p;
    p[0] = x0; p[1] = y0; p[2] = z; p[3] = x1; p[4] = y0; p[5] = z;
    p[6] = x1; p[7] = y1; p[8] = z; p[9] = x0; p[10] = y1; p[11] = z;
    this.face(p, c, tile);
  }

  /** Same, facing local −z (the back of a sign). */
  plateBack(x0: number, y0: number, x1: number, y1: number, z: number, tile: ArrayLike<number>, c: RGB = WHITE): void {
    const p = this.p;
    p[0] = x1; p[1] = y0; p[2] = z; p[3] = x0; p[4] = y0; p[5] = z;
    p[6] = x0; p[7] = y1; p[8] = z; p[9] = x1; p[10] = y1; p[11] = z;
    this.face(p, c, tile);
  }

  /** Appends a three.js geometry (flat-shaded, one colour) through the current frame. */
  addGeometry(src: THREE.BufferGeometry, c: RGB): void {
    const g = src.index ? src.toNonIndexed() : src;
    const a = g.attributes.position.array as ArrayLike<number>;
    const p = this.p;
    this.one = true;
    for (let i = 0; i + 8 < a.length; i += 9) {
      for (let k = 0; k < 9; k++) p[k] = a[i + k];
      p[9] = a[i]; p[10] = a[i + 1]; p[11] = a[i + 2];
      this.face(p, c);
    }
    this.one = false;
  }

  /** Stamps a built geometry (own vertex colours) at `m`, on top of the current frame. */
  stamp(src: THREE.BufferGeometry, m: THREE.Matrix4 | null): void {
    const g = src.index ? src.toNonIndexed() : src;
    const a = g.attributes.position.array as ArrayLike<number>;
    const col = g.attributes.color?.array as ArrayLike<number> | undefined;
    const ex = this.extra ? (g.attributes[this.extra.name]?.array as ArrayLike<number> | undefined) : undefined;
    const prev = this.m;
    this.m = m ? (prev ? new THREE.Matrix4().multiplyMatrices(prev, m) : m) : prev;
    const p = this.p;
    const c: RGB = [1, 1, 1];
    this.one = true;
    for (let i = 0; i + 8 < a.length; i += 9) {
      for (let k = 0; k < 9; k++) p[k] = a[i + k];
      p[9] = a[i]; p[10] = a[i + 1]; p[11] = a[i + 2];
      if (col) { c[0] = col[i]; c[1] = col[i + 1]; c[2] = col[i + 2]; }
      this.face(p, col ? c : WHITE, undefined, 0, ex ? ex[i] : undefined);
    }
    this.one = false;
    this.m = prev;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.view(), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nrm.view(), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv.view(), 2));
    g.setAttribute('color', new THREE.BufferAttribute(this.col.view(), 3));
    if (this.extra) g.setAttribute(this.extra.name, new THREE.BufferAttribute(this.extra.buf.view(), 1));
    return g;
  }
}

/** Runs `fn` with `geo.m` set to a new frame (local to the current frame). */
export function sub(geo: Geo, local: THREE.Matrix4, fn: () => void): void {
  const prev = geo.m;
  geo.m = prev ? new THREE.Matrix4().multiplyMatrices(prev, local) : local;
  fn();
  geo.m = prev;
}

/** Translation + yaw (+ optional scale). */
export function frame(x: number, y: number, z: number, ry = 0, sx = 1, sy = sx, sz = sx): THREE.Matrix4 {
  _e.set(0, ry, 0);
  _q.setFromEuler(_e);
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
}

/** Translation + arbitrary rotation (YXZ order) — for tilted things. */
export function pose(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s = 1): THREE.Matrix4 {
  _e.set(rx, ry, rz, 'YXZ');
  _q.setFromEuler(_e);
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(s, s, s));
}

/** Standing cylinder: base centre (x,baseY,z), radius r0→r1, height h. */
export function cyl(g: Geo, x: number, baseY: number, z: number, r0: number, r1: number, h: number, c: RGB, seg = 8): void {
  sub(g, frame(x, baseY + h / 2, z), () => g.addGeometry(new THREE.CylinderGeometry(r1, r0, h, seg), c));
}

export function ball(g: Geo, x: number, y: number, z: number, r: number, c: RGB, seg = 8): void {
  sub(g, frame(x, y, z, 0, r), () => g.addGeometry(new THREE.SphereGeometry(1, seg, Math.max(4, seg >> 1)), c));
}

/** Cylinder between two points (limbs, ropes, struts). */
export function limb(g: Geo, ax: number, ay: number, az: number, bx: number, by: number, bz: number, r0: number, r1: number, c: RGB, seg = 8): void {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) return;
  _q.setFromUnitVectors(UP, _p.set(dx / len, dy / len, dz / len));
  const m = new THREE.Matrix4().compose(_s.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2), _q, _p.set(1, 1, 1));
  sub(g, m, () => g.addGeometry(new THREE.CylinderGeometry(r1, r0, len, seg), c));
}

/**
 * A prop authored once, placed many times. `merge()` welds every copy into a
 * static Geo (no extra draw call); `instanced()` draws them as one InstancedMesh.
 */
export class Batch {
  readonly mats: THREE.Matrix4[] = [];
  /** true = draw as one InstancedMesh (many, heavy); false = weld into `kit`. */
  asInstances = false;
  private src: THREE.BufferGeometry | null = null;
  constructor(
    private readonly make: () => THREE.BufferGeometry,
    readonly shadow = false,
  ) {}

  add(m: THREE.Matrix4): void {
    this.mats.push(m);
  }
  at(x: number, y: number, z: number, ry = 0, s = 1): void {
    this.add(frame(x, y, z, ry, s));
  }
  geometry(): THREE.BufferGeometry {
    if (!this.src) this.src = this.make();
    return this.src;
  }
  merge(target: Geo): void {
    const g = this.geometry();
    for (const m of this.mats) target.stamp(g, m);
    this.mats.length = 0;
  }
  instanced(material: THREE.Material, name: string): THREE.InstancedMesh | null {
    if (this.mats.length === 0) return null;
    const im = new THREE.InstancedMesh(this.geometry(), material, this.mats.length);
    for (let i = 0; i < this.mats.length; i++) im.setMatrixAt(i, this.mats[i]);
    im.castShadow = this.shadow;
    im.receiveShadow = true;
    im.frustumCulled = false;
    im.name = name;
    return im;
  }
}
