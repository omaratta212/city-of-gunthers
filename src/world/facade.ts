/**
 * One street face of a building, authored in face-local space: x runs along
 * the face (centred), y is up from the ground, +z points out of the wall.
 *
 *   roof   ─ cornice
 *   …      ─ sash windows, floor after floor (string courses on brownstones)
 *   3.6 m  ─ fascia board with the café's name, hanging blade sign
 *   3.0 m  ─ striped awning
 *   ground ─ bulkhead, mullioned shop window with gold lettering, the door
 */
import * as THREE from 'three';
import { FH, GH, PARAPET, WALK_Y } from './layout';
import { CAFE_NAMES } from './names';
import { AWNING, AWNING_CREAM, BOARD, CREAM, DOOR, GOLD, IRON, STONE, STOREFRONT } from './palette';
import { F_NY, F_NZ, F_PZ, F_PY, F_SIDES, Geo, WHITE, cyl, frame, mul, pose, rgb, sub, type RGB } from './geom';
import { inFrame, type Ctx } from './ctx';
import type { Building, Face, Unit } from './plan';
import { WARM } from './windows';

const GREEN = rgb(STOREFRONT);
const CREAMC = rgb(CREAM);
const GOLDC = rgb(GOLD);
const STONEC = rgb(STONE);
const IRONC = rgb(IRON);
const DOORC = rgb(DOOR);
const BOARDC = BOARD.map((b) => rgb(b));

export function faceMatrix(f: Face): THREE.Matrix4 {
  return frame(f.cx, 0, f.cz, f.yaw);
}

function cornice(g: Geo, hw: number, y: number, style: number): void {
  if (style >= 3) return; // stone shafts: the crown does the talking
  if (style === 0) {
    g.box(-hw - 0.12, y - 0.36, 0, hw + 0.12, y - 0.04, 0.26, CREAMC);
    g.box(-hw - 0.2, y - 0.5, 0, hw + 0.2, y - 0.36, 0.36, CREAMC);
  } else if (style === 1) {
    g.box(-hw - 0.06, y - 0.5, 0, hw + 0.06, y - 0.3, 0.16, CREAMC);
    g.box(-hw - 0.14, y - 0.3, 0, hw + 0.14, y - 0.12, 0.28, CREAMC);
    g.box(-hw - 0.22, y - 0.12, 0, hw + 0.22, y, 0.4, CREAMC);
  } else g.box(-hw - 0.1, y - 0.28, 0, hw + 0.1, y, 0.24, mul(CREAMC, 0.94));
}

/** Striped awning: slope, underside, scalloped valance, closed ends. */
function awning(g: Geo, x0: number, x1: number, st: number): void {
  const yW = 3.0;
  const yE = 2.44;
  const out = 1.35;
  const n = Math.max(2, Math.round((x1 - x0) / 0.55));
  const cA = rgb(AWNING[0]);
  const cB = st === 2 ? rgb(AWNING_CREAM) : rgb(AWNING[1]);
  for (let i = 0; i < n; i++) {
    const a = x0 + ((x1 - x0) * i) / n;
    const b = x0 + ((x1 - x0) * (i + 1)) / n;
    const c = i % 2 ? cB : cA;
    g.face([b, yW, 0.02, a, yW, 0.02, a, yE, out, b, yE, out], c);
    g.face([a, yW - 0.02, 0.02, b, yW - 0.02, 0.02, b, yE - 0.02, out, a, yE - 0.02, out], mul(c, 0.55));
    g.face([a, yE - 0.32, out, b, yE - 0.32, out, b, yE, out, a, yE, out], c);
    g.triO([a, yE - 0.32, out], [b, yE - 0.32, out], [(a + b) / 2, yE - 0.44, out], c, 0, 0, 1);
  }
  g.triO([x0, yW, 0.02], [x0, yE, out], [x0, yE - 0.32, 0.02], cA, -1, 0, 0);
  g.triO([x1, yW, 0.02], [x1, yE, out], [x1, yE - 0.32, 0.02], cA, 1, 0, 0);
}

/** The café: everything from the bulkhead to the blade sign. */
function storefront(c: Ctx, u: Unit, M: THREE.Matrix4): void {
  const g = c.g.plain;
  const sa = c.g.signA;
  const sb = c.g.signB;
  const st = CAFE_NAMES[u.name][1];
  const dy = u.stoop ? 0.48 : 0;
  const panes: [number, number][] = [];
  if (u.door - 0.7 - (u.a + 0.24) > 0.5) panes.push([u.a + 0.24, u.door - 0.7]);
  if (u.e - 0.24 - (u.door + 0.7) > 0.5) panes.push([u.door + 0.7, u.e - 0.24]);
  const pool: RGB = [0.62, 0.47, 0.26];

  for (const [p0, p1] of panes) {
    g.box(p0, WALK_Y, 0, p1, 0.76, 0.1, GREEN);
    g.box(p0, 2.5, 0, p1, 2.66, 0.13, GREEN);
    const n = Math.max(1, Math.round((p1 - p0) / 1.5));
    for (let i = 0; i <= n; i++) {
      const x = p0 + ((p1 - p0) * i) / n;
      g.box(x - 0.055, 0.76, 0, x + 0.055, 2.5, 0.11, GREEN);
    }
    const mid = (p0 + p1) / 2;
    c.windows.pane(M, mid, 1.63, 0.045, p1 - p0 - 0.12, 1.72, 0.06 + (u.cafe % 5) * 0.05, WARM[u.cafe % 3]);
    awning(g, p0 - 0.06, p1 + 0.06, st);
    // what the shop window throws on the pavement after dark
    c.g.pool.face([p0 - 0.4, WALK_Y + 0.035, 3.1, p1 + 0.4, WALK_Y + 0.035, 3.1, p1 + 0.4, WALK_Y + 0.035, 0.15, p0 - 0.4, WALK_Y + 0.035, 0.15], pool, [0, 0, 1, 1]);
    if (p1 - p0 > 2.2) {
      sa.plate(mid - 0.95, 1.42, mid + 0.95, 1.9, 0.125, c.tiles.lettering[u.name]);
      if (c.rng.next() < 0.6) c.batch('table', tableUnit).add(M.clone().multiply(frame(mid, WALK_Y, 0.8)));
    }
  }

  // door
  g.box(u.door - 0.64, WALK_Y, 0, u.door - 0.5, 2.88, 0.15, GREEN);
  g.box(u.door + 0.5, WALK_Y, 0, u.door + 0.64, 2.88, 0.15, GREEN);
  g.box(u.door - 0.64, 2.74, 0, u.door + 0.64, 2.88, 0.15, GREEN);
  g.box(u.door - 0.5, WALK_Y + dy, -0.1, u.door + 0.5, 2.74, -0.03, DOORC);
  c.windows.pane(M, u.door, WALK_Y + dy + 1.5, -0.02, 0.6, 1.15, 0.04, WARM[1]);
  g.box(u.door + 0.2, WALK_Y + dy + 0.95, -0.04, u.door + 0.34, WALK_Y + dy + 1.3, 0.02, GOLDC);
  if (u.stoop) {
    for (let i = 0; i < 3; i++) g.box(u.door - 0.85, WALK_Y, 0, u.door + 0.85, WALK_Y + 0.16 * (i + 1), 0.9 - 0.3 * i, STONEC);
  } else g.box(u.door - 0.8, WALK_Y, 0, u.door + 0.8, WALK_Y + 0.04, 0.5, STONEC);

  // fascia board + name
  const fa = u.a + 0.1;
  const fb = u.e - 0.1;
  const fm = (fa + fb) / 2;
  sa.box(fa, 3.04, 0, fb, 3.6, 0.1, BOARDC[st], { tile: c.tiles.whiteA });
  sa.plate(fm - 1, 3.07, fm + 1, 3.57, 0.105, c.tiles.fascia[u.name]);

  // hanging blade sign, out past the awning edge
  const bx = u.door < 0 ? fb - 0.75 : fa + 0.75;
  g.box(bx - 0.03, 3.36, 0, bx + 0.03, 3.42, 1.95, IRONC);
  for (const z of [1.5, 1.82]) g.box(bx - 0.015, 3.3, z - 0.015, bx + 0.015, 3.36, z + 0.015, IRONC);
  const y0 = 1.95;
  const y1 = 3.3;
  const z0 = 1.42;
  const z1 = 1.9;
  const tile = c.tiles.blade[u.blade];
  const x = bx + 0.03;
  sb.face([x, y0, z1, x, y0, z0, x, y1, z0, x, y1, z1], WHITE, tile);
  sb.face([x - 0.06, y0, z0, x - 0.06, y0, z1, x - 0.06, y1, z1, x - 0.06, y1, z0], WHITE, tile);
  g.box(x - 0.06, y0, z0, x, y1, z1, GREEN, { faces: F_PY | F_NY | F_PZ | F_NZ });
}

/** One storey of a fire escape: platform, rails, and the stair to the next floor. */
function escapeUnit(sgn: number): () => THREE.BufferGeometry {
  return () => {
    const g = new Geo();
    const hw = 1.25;
    const out = 0.95;
    g.box(-hw, 0, 0.02, hw, 0.07, out, IRONC, { faces: F_PZ | F_PY | 12 });
    for (const y of [0.5, 1]) g.box(-hw, y, out - 0.04, hw, y + 0.035, out, IRONC, { faces: F_PZ | F_PY });
    for (const x of [-hw, hw - 0.045]) {
      g.box(x, 0, out - 0.045, x + 0.045, 1.04, out, IRONC, { faces: F_PZ | 12 });
      g.box(x, 0.74, 0.02, x + 0.045, 0.775, out, IRONC, { faces: F_PY });
    }
    sub(g, pose(0, FH / 2 + 0.08, out * 0.55, 0, 0, -sgn * Math.atan2(FH, 1.9)), () => g.box(-1.5, -0.035, -0.34, 1.5, 0.035, 0.34, IRONC));
    for (let i = 0; i < 7; i++) {
      const t = (i + 0.5) / 7;
      const x = sgn * (0.9 - 1.8 * t);
      const y = 0.2 + 2.75 * t;
      g.box(x - 0.13, y, out * 0.55 - 0.3, x + 0.13, y + 0.04, out * 0.55 + 0.3, IRONC);
    }
    return g.build();
  };
}

/** Bistro table, two chairs along the wall, a coffee somebody has not touched. */
function tableUnit(): THREE.BufferGeometry {
  const g = new Geo();
  const WD = rgb(0x6b4527);
  cyl(g, 0, 0, 0, 0.22, 0.05, 0.03, IRONC, 6);
  cyl(g, 0, 0.03, 0, 0.03, 0.03, 0.68, IRONC, 5);
  cyl(g, 0, 0.71, 0, 0.36, 0.36, 0.035, WD, 8);
  for (const s of [-1, 1]) {
    const x = s * 0.66;
    g.box(x - 0.19, 0.43, -0.19, x + 0.19, 0.47, 0.19, WD, { faces: F_SIDES | F_PY });
    g.box(x + s * 0.17 - 0.02, 0.47, -0.19, x + s * 0.17 + 0.02, 0.9, 0.19, WD, { faces: F_SIDES | F_PY });
    g.box(x - 0.15, 0, -0.14, x + 0.15, 0.43, 0.14, IRONC, { faces: F_SIDES });
  }
  cyl(g, 0.12, 0.745, 0.06, 0.04, 0.04, 0.09, CREAMC, 6);
  return g.build();
}

export function buildFacade(c: Ctx, b: Building, f: Face): void {
  const M = faceMatrix(f);
  const hw = f.w / 2;
  const g = c.g.plain;
  const roof = b.y0 + b.h - PARAPET;
  inFrame(c, M, () => {
    for (const u of f.units) storefront(c, u, M);

    const pitch = b.stone ? 3.3 : FH;
    const base = b.y0 + (f.units.length ? GH : 0.9);
    const cols = Math.max(1, Math.round(f.w / (b.stone ? 2.3 : 2.5)));
    const step = f.w / cols;
    const ww = b.stone ? 1.3 : 1.12;
    const wh = b.stone ? 2 : 1.72;
    for (let k = 0; k < b.upper; k++) {
      const y = base + k * pitch + (b.stone ? 0.5 : 0.74) + wh / 2;
      if (y + wh / 2 > roof - 0.25) break;
      for (let i = 0; i < cols; i++) {
        const x = -hw + step * (i + 0.5);
        const lit = c.rng.next() < 0.42 ? c.rng.range(0.12, 1) : 0;
        c.windows.unit(M, x, y, ww, wh, lit, WARM[(i * 3 + k + b.id) % WARM.length]);
      }
      if (!b.stone) {
        if (b.style === 0) g.box(-hw, y - wh / 2 - 0.18, 0, hw, y - wh / 2 - 0.05, 0.07, CREAMC);
        else if (b.style === 1) g.box(-hw, y + wh / 2 + 0.08, 0, hw, y + wh / 2 + 0.22, 0.09, CREAMC);
      }
    }
    cornice(g, hw, roof, b.stone ? 3 : b.style);

    if (f.escape) {
      const esc = c.batch(`esc${f.escape > 0 ? 1 : 0}`, escapeUnit(f.escape > 0 ? 1 : -1));
      esc.asInstances = true;
      for (let k = 0; k < b.upper; k++) esc.add(M.clone().multiply(frame(f.escape * (hw - 1.55), base + k * pitch + 0.02, 0)));
    }
  });
}
