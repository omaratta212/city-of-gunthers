/**
 * What sits on the roofs: chimneys with mug handles, hair-swoosh water towers,
 * satellite dishes all aimed at the billboard, the giant steaming mug, and
 * the tower crowns — one of which is the hairdo.
 */
import * as THREE from 'three';
import { BRICKS, CREAM, IRON, LIMESTONE } from './palette';
import { PARAPET } from './layout';
import { F_PY, F_SIDES, Geo, cyl, frame, pose, rgb, sub } from './geom';
import { putHair } from './hair';
import type { Ctx } from './ctx';
import type { Building } from './plan';

const UP = new THREE.Vector3(0, 1, 0);

/** Legs, platform, slatted tank — the hair is stamped separately (it is static). */
function waterTower(): THREE.BufferGeometry {
  const g = new Geo();
  const IR = rgb(IRON);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const a = new THREE.Vector3(sx * 1.75, 0, sz * 1.75);
      const b = new THREE.Vector3(sx * 1.35, 3, sz * 1.35);
      const d = b.clone().sub(a);
      const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize()), new THREE.Vector3(1, 1, 1));
      sub(g, m, () => g.addGeometry(new THREE.CylinderGeometry(0.09, 0.11, d.length(), 4), IR));
    }
  }
  cyl(g, 0, 2.95, 0, 2.08, 2.08, 0.14, IR, 12);
  sub(g, frame(0, 4.55, 0), () => {
    // twelve slats, alternating tone
    for (let i = 0; i < 12; i++) g.addGeometry(new THREE.CylinderGeometry(1.9, 1.9, 2.9, 1, 1, true, (i * Math.PI) / 6, Math.PI / 6), i % 2 ? rgb(0x7a5236) : rgb(0x6a462e));
  });
  for (const y of [3.6, 4.6, 5.6]) cyl(g, 0, y, 0, 1.94, 1.94, 0.1, IR, 12);
  return g.build();
}

/** Satellite dish on a short mount; local +y is the direction it listens to. */
function dishUnit(): THREE.BufferGeometry {
  const g = new Geo();
  cyl(g, 0, 0, 0, 0.06, 0.05, 0.7, rgb(IRON), 5);
  cyl(g, 0, 0.62, 0, 0.72, 0.6, 0.1, rgb(0x8d9298), 10);
  cyl(g, 0, 0.7, 0, 0.6, 0.5, 0.06, rgb(0xb9bec4), 10);
  cyl(g, 0, 0.72, 0, 0.02, 0.02, 0.5, rgb(IRON), 4);
  cyl(g, 0, 1.2, 0, 0.07, 0.07, 0.16, rgb(0x2b2e31), 6);
  return g.build();
}

/** The giant rooftop mug. Steam comes out of it (particles.ts reads `steam`). */
function giantMug(c: Ctx, x: number, y: number, z: number): void {
  const g = c.g.plain;
  const CR = rgb(0xefe4cc);
  cyl(g, x, y, z, 2.75, 2.6, 4.2, CR, 18);
  cyl(g, x, y + 4, z, 2.78, 2.78, 0.2, rgb(0xf7f0df), 18);
  cyl(g, x, y + 4.2, z, 2.45, 2.45, 0.06, rgb(0x3a2010), 18);
  sub(g, pose(x + 3.25, y + 2.3, z), () => g.addGeometry(new THREE.TorusGeometry(1.35, 0.3, 8, 14), CR));
  // the logo, facing the plaza
  c.g.signB.plate(x - 1.25, y + 1.3, x + 1.25, y + 3.8, z + 2.72, c.tiles.s.logo);
  c.steam.push({ x, y: y + 4.4, z, size: 6.5, rise: 20, n: 14, sway: 2 });
}

function crown(c: Ctx, b: Building): void {
  const g = c.g.plain;
  const r = b.rect;
  const top = b.y0 + b.h;
  const cx = (r.x0 + r.x1) / 2;
  const cz = (r.z0 + r.z1) / 2;
  const hx = (r.x1 - r.x0) / 2;
  const hz = (r.z1 - r.z0) / 2;
  const L = rgb(LIMESTONE);
  g.box(cx - hx + 1.1, top, cz - hz + 1.1, cx + hx - 1.1, top + 1.4, cz + hz - 1.1, L, { faces: F_SIDES | F_PY });
  g.box(cx - hx + 2.8, top + 1.4, cz - hz + 2.8, cx + hx - 2.8, top + 2.6, cz + hz - 2.8, L, { faces: F_SIDES | F_PY });
  if (b.crown === 'hair') {
    // The tower is his head: a drum, two dots, a flat mouth — and the hair.
    const D = rgb(0x1f3a33);
    cyl(g, cx, top + 2.6, cz, 6.1, 6, 2.6, L, 18);
    for (const sx of [-1, 1]) {
      sub(g, pose(cx + sx * 2.1, top + 4.3, cz + 5.78, Math.PI / 2, 0, 0), () => g.addGeometry(new THREE.CylinderGeometry(0.72, 0.72, 0.3, 10), D));
    }
    g.box(cx - 1.6, top + 3.2, cz + 5.8, cx + 1.6, top + 3.55, cz + 6.1, D);
    putHair(g, c.hair, cx, top + 4.95, cz, 6.2, false);
  } else {
    g.box(cx - hx + 4.2, top + 2.6, cz - hz + 4.2, cx + hx - 4.2, top + 3.4, cz + hz - 4.2, L, { faces: F_SIDES | F_PY });
    g.box(cx - 0.06, top + 3.4, cz - 0.06, cx + 0.06, top + 7.4, cz + 0.06, rgb(IRON));
    c.g.glow.box(cx - 0.22, top + 7.4, cz - 0.22, cx + 0.22, top + 7.85, cz + 0.22, rgb(0xff3b2a));
  }
}

export function buildRoofs(c: Ctx): void {
  const g = c.g.plain;
  const brick = c.g.brick;
  const cap = rgb(CREAM);
  const pot = rgb(0xb5674a);
  const towers = c.batch('wtower', waterTower);
  towers.asInstances = true;
  const dishes = c.batch('dish', dishUnit);
  const target = new THREE.Vector3(c.city.bill.x, c.city.bill.base + 9, c.city.bill.z);
  for (const b of c.city.buildings) {
    if (b.crown) crown(c, b);
    const roof = b.y0 + b.h - PARAPET;
    const tint = rgb(BRICKS[b.brick]);
    for (const p of b.roof) {
      if (p.k === 'chimney') {
        brick.box(p.x - 0.45, roof - 0.05, p.z - 0.45, p.x + 0.45, roof + 1.6, p.z + 0.45, tint, { uv: 2 });
        g.box(p.x - 0.56, roof + 1.6, p.z - 0.56, p.x + 0.56, roof + 1.76, p.z + 0.56, cap, { faces: F_SIDES | F_PY });
        for (const dx of [-0.18, 0.18]) cyl(g, p.x + dx, roof + 1.76, p.z, 0.12, 0.1, 0.4, pot, 6);
        // a handle: every chimney in this city steams like a coffee cup
        sub(g, pose(p.x + 0.62, roof + 0.85, p.z, 0, Math.PI / 2, 0), () => g.addGeometry(new THREE.TorusGeometry(0.3, 0.07, 5, 8), tint));
        if (p.steam) c.steam.push({ x: p.x, y: roof + 2.3, z: p.z, size: 2.4, rise: 8.5, n: 6, sway: 0.7 });
      } else if (p.k === 'tower') {
        towers.add(frame(p.x, roof, p.z, c.rng.next() * 6.28));
        putHair(g, c.hair, p.x, roof + 6, p.z, 1.9);
      } else if (p.k === 'dish') {
        const pos = new THREE.Vector3(p.x, roof + 0.05, p.z);
        const dir = target.clone().sub(pos).normalize();
        dishes.add(new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromUnitVectors(UP, dir), new THREE.Vector3(1, 1, 1)));
      } else if (p.k === 'vent') {
        g.box(p.x - 0.32, roof, p.z - 0.26, p.x + 0.32, roof + 0.5, p.z + 0.26, rgb(0x8d9298));
        cyl(g, p.x, roof + 0.5, p.z, 0.1, 0.1, 0.45, rgb(IRON), 5);
      } else giantMug(c, p.x, roof, p.z);
    }
  }
}
