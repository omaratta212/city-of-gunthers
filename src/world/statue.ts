/**
 * The giant Gunther: verdigris, 37 m of him on an 8 m limestone pedestal,
 * raising the pour-over kettle the way other cities raise torches. The other hand
 * carries a tray with one cup on it. Built from primitives; the hair is the
 * real hair (hair.ts), scaled ×3.3. He faces north, at the billboard.
 */
import * as THREE from 'three';
import { WALK_Y } from './layout';
import { GOLD, LIMESTONE, PLATINUM, VERDIGRIS, VERDIGRIS_DARK, VERDIGRIS_LIGHT } from './palette';
import { F_PY, F_SIDES, ball, frame, limb, mul, pose, rgb, sub, type Geo, type RGB } from './geom';
import type { Ctx } from './ctx';

export const PED_H = 8;

export function buildStatue(c: Ctx): void {
  const g = c.g.plain;
  const { x: sx, z: sz } = c.city.statue;
  const lime = rgb(LIMESTONE);
  const lime2 = mul(lime, 0.9);
  const gold = rgb(GOLD);
  const V = rgb(VERDIGRIS);
  const VD = rgb(VERDIGRIS_DARK);
  const VL = rgb(VERDIGRIS_LIGHT);
  const dark = rgb(0x1c3a33);
  const solid = { faces: F_SIDES | F_PY };

  // pedestal, three tiers and a cornice
  g.box(sx - 6.5, -0.06, sz - 6.5, sx + 6.5, 1.1, sz + 6.5, lime2, solid);
  g.box(sx - 5.6, 1.1, sz - 5.6, sx + 5.6, 2.3, sz + 5.6, lime, solid);
  g.box(sx - 4.6, 2.3, sz - 4.6, sx + 4.6, 7.5, sz + 4.6, lime, solid);
  g.box(sx - 5.05, 7.5, sz - 5.05, sx + 5.05, PED_H, sz + 5.05, lime2, solid);
  c.g.signB.plateBack(sx - 1.9, 3.6, sx + 1.9, 6.2, sz - 4.62, c.tiles.s.plaque);
  c.solid.push({ minX: sx - 6.5, maxX: sx + 6.5, minZ: sz - 6.5, maxZ: sz + 6.5 });

  const cup: number[] = [];
  sub(g, frame(sx, PED_H, sz, Math.PI), () => {
    // trousers and shoes
    for (const s of [-1, 1]) {
      limb(g, s * 1.7, 1, 0.2, s * 1.75, 14.6, 0, 1.3, 1.55, VD, 10);
      g.box(s * 1.7 - 1.25, 0, -1.3, s * 1.7 + 1.25, 1.05, 2.5, dark, { faces: F_SIDES | F_PY });
    }
    g.box(-3.5, 13.2, -1.9, 3.5, 17.4, 1.9, VD);
    // mustard apron
    g.box(-3.2, 9.8, 1.95, 3.2, 17.3, 2.22, rgb(0xd9a21b));
    g.box(-1.1, 11.4, 2.22, 1.1, 12.9, 2.28, rgb(0xb9850f));
    // torso: a shirt, with the pattern
    sub(g, frame(0, 22.5, 0, 0, 1, 1, 0.62), () => g.addGeometry(new THREE.CylinderGeometry(4.9, 3.7, 11, 14), V));
    const UP = new THREE.Vector3(0, 1, 0);
    const dot = new THREE.CylinderGeometry(0.46, 0.46, 0.16, 8);
    for (const y of [19.4, 22.1, 24.8]) {
      const r = 3.7 + ((y - 17) / 11) * 1.2;
      for (const a of [-0.95, -0.5, 0.5, 0.95]) {
        const p = new THREE.Vector3(r * Math.sin(a), y, 0.62 * r * Math.cos(a));
        const n = new THREE.Vector3(Math.sin(a) / r, 0, Math.cos(a) / (0.62 * r)).normalize();
        sub(g, new THREE.Matrix4().compose(p.addScaledVector(n, 0.03), new THREE.Quaternion().setFromUnitVectors(UP, n), new THREE.Vector3(1, 1, 1)), () => g.addGeometry(dot, VL));
      }
    }
    // tie
    sub(g, pose(0, 19.5, 2.66, 0.0675), () => g.box(-0.72, 0, -0.08, 0.72, 7, 0.12, VD));
    g.box(-0.62, 26.4, 2.85, 0.62, 27.5, 3.25, VD);
    // right arm raised with the pot
    limb(g, -4.2, 27, 0, -7.4, 32, 0.5, 1.25, 1.1, V, 10);
    limb(g, -7.4, 32, 0.5, -6.8, 39.8, 1.3, 1.1, 0.95, V, 10);
    ball(g, -6.8, 40.6, 1.5, 1.3, V, 8);
    // left arm carrying the tray
    limb(g, 4.2, 27, 0, 5, 21.4, 1.4, 1.25, 1.1, V, 10);
    limb(g, 5, 21.4, 1.4, 3, 21.8, 6, 1.1, 0.95, V, 10);
    ball(g, 2.6, 22, 6.6, 1.2, V, 8);
    // neck and head
    cylLocal(g, 0, 27.6, 0, 1.2, 1.15, 2.2, V);
    ball(g, 0, 32, 0.2, 3.3, V, 14);
    // the face: two dots, a flat mouth
    for (const s of [-1, 1]) sub(g, pose(s * 1.25, 32.6, 3.2, Math.PI / 2), () => g.addGeometry(new THREE.CylinderGeometry(0.42, 0.42, 0.16, 8), dark));
    g.box(-0.95, 30.75, 3.2, 0.95, 31, 3.42, dark);
    g.box(-0.42, 31.1, 3.2, 0.42, 32.2, 3.9, V);
    for (const s of [-1, 1]) g.box(s * 3.3 - 0.2, 31.6, -0.3, s * 3.3 + 0.2, 32.6, 0.6, V);
    // round glasses
    for (const s of [-1, 1]) sub(g, pose(s * 1.25, 32.7, 3.3, 0), () => g.addGeometry(new THREE.TorusGeometry(0.9, 0.12, 5, 14), dark));
    g.box(-0.4, 32.9, 3.2, 0.4, 33.05, 3.45, dark);
    // the hair
    sub(g, frame(0, 32, 0.2, 0, 3.3), () => g.addGeometry(c.hair, rgb(PLATINUM)));

    // the pot: lathed body, spout, handle, lid
    const profile = [
      [0.01, 0], [1.7, 0], [2, 0.6], [1.75, 2.8], [1.25, 3.4], [1.3, 3.6], [1.5, 3.72], [1, 4.3], [0.3, 4.6], [0.02, 4.95],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    sub(g, frame(-6.8, 42.4, 1.6), () => g.addGeometry(new THREE.LatheGeometry(profile, 14), gold));
    // a fat spout out to the side (a thin one pointing skyward reads as a rude gesture), and a lid knob
    limb(g, -5.6, 43.4, 1.6, -3.4, 46.4, 1.6, 0.95, 0.5, gold, 8);
    ball(g, -6.8, 47.7, 1.6, 0.55, gold, 8);
    sub(g, pose(-8.9, 44.3, 1.6, 0, Math.PI / 2, 0), () => g.addGeometry(new THREE.TorusGeometry(1.25, 0.22, 6, 12), gold));
    c.steam.push({ x: sx + 3.4, y: PED_H + 46.8, z: sz - 1.6, size: 5.5, rise: 24, n: 16, sway: 3.5 });

    // the tray, and one cup on it
    cylLocal(g, 1.9, 22.72, 7.3, 3.1, 3.1, 0.22, gold, 16);
    cylLocal(g, 1.2, 22.94, 7.6, 1.5, 1.4, 0.08, VL, 12);
    cylLocal(g, 1.2, 23.02, 7.6, 0.95, 0.85, 1.3, VL, 12);
    sub(g, pose(2.25, 23.65, 7.6), () => g.addGeometry(new THREE.TorusGeometry(0.55, 0.14, 5, 9), VL));
    cup.push(-1.2, PED_H + 24.5, -7.6);
  });
  c.steam.push({ x: sx + cup[0], y: cup[1], z: sz + cup[2], size: 2.2, rise: 9, n: 8, sway: 1 });
  c.pois.push({ id: 'statue', kind: 'statue', name: 'The Gunther Statue', position: new THREE.Vector3(sx, WALK_Y, sz - 9.6), radius: 10 });
}

function cylLocal(g: Geo, x: number, y: number, z: number, r0: number, r1: number, h: number, col: RGB, seg = 10): void {
  sub(g, frame(x, y + h / 2, z), () => g.addGeometry(new THREE.CylinderGeometry(r1, r0, h, seg), col));
}
