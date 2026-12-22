/**
 * The plaza: the four blocks around the origin, paved as one square with the
 * old street lines inlaid in dark stone. The fountain in the middle, the
 * orange chair beside it on a rug, lawns, and — at the south end of the
 * avenue — the statue (statue.ts).
 */
import * as THREE from 'three';
import { PLAZA_CURB, ROAD_Y, R, WALK_Y } from './layout';
import { BRASS, CHAIR, CHAIR_DARK, CURB, LAWN, PLAZA, PLAZA_DARK, PLAZA_FRAME, ROPE, RUG, RUG_EDGE, STONE, WALNUT } from './palette';
import { F_PY, F_SIDES, ball, cyl, frame, limb, mul, pose, rgb, sub, type Geo } from './geom';
import { inFrame, type Ctx } from './ctx';
import { buildStatue } from './statue';

/** Orange flowers planted in this shape, in the bed by the spawn. */
const HEART = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];

function fountain(c: Ctx): void {
  const g = c.g.plain;
  const w = c.g.water;
  const { x, z, r } = c.city.fountain;
  const light = rgb(0xd8ccb4);
  const dark = rgb(0x9c9484);
  const t = 0.55;
  const top = { faces: F_SIDES | F_PY };
  const y = WALK_Y;
  // basin: four rim walls and a floor
  g.box(x - r, y - 0.02, z - r, x + r, y + 0.44, z - r + t, light, top);
  g.box(x - r, y - 0.02, z + r - t, x + r, y + 0.44, z + r, light, top);
  g.box(x - r, y - 0.02, z - r + t, x - r + t, y + 0.44, z + r - t, light, top);
  g.box(x + r - t, y - 0.02, z - r + t, x + r, y + 0.44, z + r - t, light, top);
  g.box(x - r + t, y - 0.02, z - r + t, x + r - t, y + 0.3, z + r - t, dark, { faces: F_PY });
  // pedestal and bowl
  cyl(g, x, y + 0.3, z, 0.85, 0.6, 1.5, light, 10);
  sub(g, frame(x, y + 2.15, z), () => g.addGeometry(new THREE.CylinderGeometry(2.05, 0.45, 0.8, 14), light));
  cyl(g, x, y + 2.9, z, 0.22, 0.3, 0.5, light, 8);
  ball(g, x, y + 3.5, z, 0.34, light, 8);
  // water: the pool, the bowl, a jet, and four arcs spilling into the pool
  w.box(x - r + t, y + 0.37, z - r + t, x + r - t, y + 0.37, z + r - t, [1, 1, 1], { faces: F_PY });
  cyl(w, x, y + 2.5, z, 1.9, 1.9, 0.04, [1, 1, 1], 14);
  cyl(w, x, y + 3.6, z, 0.13, 0.06, 1.5, [1, 1, 1], 6);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const k = Math.SQRT1_2;
      const arc = [
        [1.7, 2.62],
        [2.5, 2.74],
        [3.3, 2.2],
        [3.8, 0.5],
      ];
      for (let i = 0; i + 1 < arc.length; i++) {
        limb(w, x + sx * arc[i][0] * k, y + arc[i][1], z + sz * arc[i][0] * k, x + sx * arc[i + 1][0] * k, y + arc[i + 1][1], z + sz * arc[i + 1][0] * k, 0.07, 0.06, [1, 1, 1], 5);
      }
    }
  }
  c.pois.push({ id: 'fountain', kind: 'fountain', name: 'The Fountain', position: new THREE.Vector3(x, y, z - 7.4), radius: 6 });
}

/** THE chair. Face +z in local space (it looks north, at the billboard). */
function chair(c: Ctx): void {
  const kit = c.g.kit;
  const { x, z } = c.city.chair;
  const O = rgb(CHAIR);
  const O2 = mul(O, 1.07);
  const OD = rgb(CHAIR_DARK);
  inFrame(c, frame(x, WALK_Y, z, Math.PI), () => {
    // rug: a field with a border, two boxes so nothing overlaps
    const rug = rgb(RUG);
    const edge = rgb(RUG_EDGE);
    kit.box(-2.3, 0, -1.3, 2.3, 0.04, 3.7, edge);
    kit.box(-2.05, 0, -1.05, 2.05, 0.045, 3.45, rug);
    // one wingback armchair, deep green velvet. Local z grows towards the back.
    const brass = rgb(BRASS);
    kit.box(-0.72, 0.1, 1.2, 0.72, 0.46, 2.28, OD); // the frame under the cushion
    kit.box(-0.58, 0.46, 1.22, 0.58, 0.68, 2.12, O2); // the seat cushion: top at 0.68
    kit.box(-0.72, 0.46, 1.98, 0.72, 1.56, 2.32, O); // the back
    kit.box(-0.56, 1.56, 2.04, 0.56, 1.72, 2.32, O2); // the crest
    for (const s of [-1, 1]) {
      kit.box(s * 0.72 - (s < 0 ? 0.2 : 0), 0.46, 1.2, s * 0.72 + (s > 0 ? 0.2 : 0), 1.02, 2.32, OD); // the arm
      kit.box(s * 0.72 - (s < 0 ? 0.2 : 0), 1.02, 1.95, s * 0.72 + (s > 0 ? 0.2 : 0), 1.5, 2.32, OD); // the wing
      for (const sz of [1.3, 2.2]) kit.box(s * 0.62 - 0.05, 0, sz - 0.05, s * 0.62 + 0.05, 0.1, sz + 0.05, brass); // the brass feet
    }
    // a small round table with a coffee going cold, and the card
    const W = rgb(WALNUT);
    cyl(kit, -1.4, 0.5, 1.6, 0.3, 0.3, 0.04, W, 10);
    cyl(kit, -1.4, 0.03, 1.6, 0.04, 0.05, 0.47, W, 6);
    cyl(kit, -1.4, 0, 1.6, 0.18, 0.18, 0.03, W, 8);
    cyl(kit, -1.45, 0.54, 1.6, 0.045, 0.04, 0.095, rgb(0xefe4cc), 7);
    sub(kit, pose(-1.38, 0.64, 1.6, 0, Math.PI / 2, 0), () => kit.addGeometry(new THREE.TorusGeometry(0.035, 0.01, 4, 7), rgb(0xefe4cc)));
    const card = c.tiles.s.reserved;
    sub(c.g.signB, pose(-1.25, 0.545, 1.7, -0.28), () => c.g.signB.plate(-0.15, 0, 0.15, 0.2, 0, card));
    sub(c.g.signB, pose(-1.25, 0.545, 1.5, -0.28, Math.PI, 0), () => c.g.signB.plate(-0.15, 0, 0.15, 0.2, 0, card));
    // velvet rope behind and beside it. Nobody sits on it. It is being kept.
    const BR = brass;
    const rope = rgb(ROPE);
    const posts: [number, number][] = [[-1.9, 0.5], [-1.9, 2.95], [0, 3.3], [1.9, 2.95], [1.9, 0.5]];
    for (const [px, pz] of posts) {
      cyl(kit, px, 0, pz, 0.17, 0.15, 0.03, BR, 8);
      cyl(kit, px, 0.03, pz, 0.03, 0.028, 0.9, BR, 6);
      ball(kit, px, 0.99, pz, 0.055, BR, 7);
    }
    for (let i = 0; i + 1 < posts.length; i++) {
      const [ax, az] = posts[i];
      const [bx, bz] = posts[i + 1];
      limb(kit, ax, 0.93, az, (ax + bx) / 2, 0.8, (az + bz) / 2, 0.024, 0.024, rope, 5);
      limb(kit, (ax + bx) / 2, 0.8, (az + bz) / 2, bx, 0.93, bz, 0.024, 0.024, rope, 5);
    }
    c.steam.push({ x: x + 1.45, y: WALK_Y + 0.64, z: z - 1.6, size: 0.42, rise: 1.1, n: 4, sway: 0.08 });
  });
  // solid: nobody walks through THE chair (local z 1.2..2.32 under a π
  // frame → world z-2.32..z-0.95), and the marker sits on the cushions so
  // the game's findSeat can find the front face it was approached from
  c.solid.push({ minX: x - 0.92, maxX: x + 0.92, minZ: z - 2.32, maxZ: z - 1.2 });
  c.pois.push({ id: 'seat', kind: 'seat', name: 'The Reserved Chair', position: new THREE.Vector3(x, WALK_Y, z - 1.6), radius: 2.6 });
}

function lawns(c: Ctx): void {
  const kit = c.g.kit;
  const lawn = rgb(LAWN);
  const soil = mul(lawn, 0.5);
  for (const r of c.city.lawns) kit.box(r.x0, WALK_Y - 0.01, r.z0, r.x1, WALK_Y + 0.05, r.z1, lawn, { side: soil, faces: F_PY | F_SIDES });
  // the bed by the spawn
  const cell = 0.58;
  const x0 = -27.6;
  const z0 = 16.2;
  const x1 = x0 + 7 * cell;
  const z1 = z0 + 6 * cell;
  kit.box(x0 - 0.25, WALK_Y, z0 - 0.25, x1 + 0.25, WALK_Y + 0.4, z1 + 0.25, rgb(STONE), { faces: F_SIDES | F_PY });
  kit.box(x0, WALK_Y + 0.3, z0, x1, WALK_Y + 0.46, z1, soil);
  const orange = rgb(CHAIR);
  const gold = rgb(0xe8b93c);
  HEART.forEach((row, j) => {
    [...row].forEach((ch, i) => {
      if (ch !== 'X') return;
      const fx = x0 + (i + 0.5) * cell;
      const fz = z0 + (j + 0.5) * cell;
      const h = 0.2 + ((i * 7 + j * 3) % 3) * 0.05;
      kit.box(fx - 0.21, WALK_Y + 0.44, fz - 0.21, fx + 0.21, WALK_Y + 0.44 + h, fz + 0.21, i % 3 ? orange : gold);
    });
  });
}

export function buildPlaza(c: Ctx): void {
  const pv = c.g.paving;
  const P = PLAZA_CURB;
  const F = 3;
  const tan = rgb(PLAZA);
  const dark = rgb(PLAZA_DARK);
  const frameC = rgb(PLAZA_FRAME);
  const curb = rgb(CURB);
  // 5 × 5 tiles: stone frame, tan fields, the two old street lines in dark stone.
  const b = [-P, -P + F, -R, R, P - F, P];
  for (let i = 0; i < 5; i++) {
    for (let j = 0; j < 5; j++) {
      const outer = i === 0 || i === 4 || j === 0 || j === 4;
      const band = i === 2 || j === 2;
      pv.box(b[i], ROAD_Y, b[j], b[i + 1], WALK_Y, b[j + 1], outer ? frameC : band ? dark : tan, { uv: 3, side: curb });
    }
  }
  const f = c.city.fountain;
  c.solid.push({ minX: f.x - f.r, maxX: f.x + f.r, minZ: f.z - f.r, maxZ: f.z + f.r });
  fountain(c);
  chair(c);
  lawns(c);
  buildStatue(c);
}
