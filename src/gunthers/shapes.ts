/**
 * Tiny geometry kit. Every "piece" is non-indexed (so normals are flat = low-poly look),
 * carries a vertex colour, and is authored in absolute rest-pose coordinates (metres, +z = forward).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type ColorIn = number | THREE.Color;
export interface PieceOpts {
  x?: number; y?: number; z?: number;
  rx?: number; ry?: number; rz?: number;
  sx?: number; sy?: number; sz?: number;
  color?: ColorIn;
  /** per-vertex colour by final position (overrides `color`) */
  paint?: (x: number, y: number, z: number) => THREE.Color;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

export function piece(geo: THREE.BufferGeometry, o: PieceOpts = {}): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const k of Object.keys(g.attributes)) {
    if (k !== 'position' && k !== 'uv' && k !== 'normal') g.deleteAttribute(k);
  }
  const n = g.attributes.position.count;
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  _e.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0);
  _q.setFromEuler(_e);
  _p.set(o.x ?? 0, o.y ?? 0, o.z ?? 0);
  _s.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
  g.applyMatrix4(_m.compose(_p, _q, _s));
  g.computeVertexNormals();
  const col = new Float32Array(n * 3);
  const base = new THREE.Color(o.color ?? 0xffffff);
  const pos = g.attributes.position;
  for (let i = 0; i < n; i++) {
    const c = o.paint ? o.paint(pos.getX(i), pos.getY(i), pos.getZ(i)) : base;
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

export function merge(pieces: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(pieces, false);
  if (!g) throw new Error('gunthers: mergeGeometries failed');
  pieces.forEach((p) => p.dispose());
  return g;
}

export const box = (w: number, h: number, d: number, o: PieceOpts = {}) =>
  piece(new THREE.BoxGeometry(w, h, d), o);
export const cyl = (rt: number, rb: number, h: number, seg: number, o: PieceOpts = {}) =>
  piece(new THREE.CylinderGeometry(rt, rb, h, seg), o);
export const ball = (r: number, ws: number, hs: number, o: PieceOpts = {}) =>
  piece(new THREE.SphereGeometry(r, ws, hs), o);
export const cone = (r: number, h: number, seg: number, o: PieceOpts = {}) =>
  piece(new THREE.ConeGeometry(r, h, seg), o);

/** A ring (annulus) lying flat, e.g. a hat brim — open in the middle so the hair can poke through. */
export function brim(rIn: number, rOut: number, h: number, seg: number, o: PieceOpts = {}) {
  const pts = [
    new THREE.Vector2(rIn, 0), new THREE.Vector2(rOut, 0),
    new THREE.Vector2(rOut, h), new THREE.Vector2(rIn, h), new THREE.Vector2(rIn, 0),
  ];
  return piece(new THREE.LatheGeometry(pts, seg), o);
}

/** Four boxes around the head: a hat band hair can erupt out of. */
export function band(y: number, h: number, color: ColorIn, halfW = 0.17, halfD = 0.165, t = 0.03) {
  return [
    box(halfW * 2 + t, h, t, { y, z: halfD, color }),
    box(halfW * 2 + t, h, t, { y, z: -halfD, color }),
    box(t, h, halfD * 2, { y, x: halfW, color }),
    box(t, h, halfD * 2, { y, x: -halfW, color }),
  ];
}

export const col = (hex: number) => new THREE.Color(hex);
export const lerpCol = (a: number, b: number, t: number) =>
  new THREE.Color(a).lerp(new THREE.Color(b), Math.min(1, Math.max(0, t)));
