/**
 * Inside a café. One room template — a counter, a barista, a few tables, a
 * way out — dressed differently by the café's own seed. The room stands in
 * the middle of the map on its own collider set: the street is hidden while
 * you are in, and the exit puts you back on the café's own doorstep.
 *
 * Nothing here touches the city: it builds a Group, a list of boxes and a few
 * numbers, and gives them to the game.
 */
import * as THREE from 'three';
import type { AABB2, CitizenInfo } from '../contracts';
import { createGunther } from '../citizens';
import { createRng, type Rng } from '../lib/rng';
import { Mugs } from './mugs';
import { TUNE } from './config';

/** the room: metres across (x) and deep (z); the door is on the +z wall */
export const ROOM = { w: 11, d: 9.5, high: 3.3 } as const;
const HX = ROOM.w / 2;
const HZ = ROOM.d / 2;
/** how wide the doorway is */
const DOOR_W = 1.9;
/** the thickness the walls collide with, outside the room */
const SKIN = 0.7;

/** the walls, the floor and the trim of one café: picked by seed */
const PALETTES: ReadonlyArray<{ wall: number; trim: number; floorA: string; floorB: string; wood: number }> = [
  { wall: 0xe9d8b4, trim: 0x2f6b5a, floorA: '#8a5a3a', floorB: '#7a4c30', wood: 0x6f4a2f },
  { wall: 0xcfe1d4, trim: 0x8a3b2e, floorA: '#d8cdb4', floorB: '#bfb398', wood: 0x8c6a45 },
  { wall: 0xf1c9a5, trim: 0x22404a, floorA: '#3d4f55', floorB: '#34454a', wood: 0x5b3a22 },
  { wall: 0xdcd2ee, trim: 0xb2792b, floorA: '#6b5b73', floorB: '#5d4e64', wood: 0x7a553a },
  { wall: 0xf0e4c6, trim: 0x1f7f78, floorA: '#c9b48c', floorB: '#b9a47c', wood: 0x6a4630 },
];

/** what he says across the counter: deadpan, a few lines per visit */
const BARISTA_LINES: readonly string[] = [
  'Coffee.',
  'We have coffee. And, as a second option, coffee.',
  'No, I do not know the other Gunther. I am the other Gunther.',
  'The menu is on the wall. It has one item. It is large.',
  'You may sit. Chairs are free. Sitting is not.',
  'It is a quiet day. It is always a quiet day. I check.',
  'Your order is ready. You have not ordered. It is ready.',
  'I make this in four different ways. They are all the same.',
  'Somebody left a mug here. Somebody always does.',
  'The espresso machine and I have an understanding. It is mostly silence.',
  'We close at some point. We do not say when.',
  'Please enjoy your visit. It has been recorded.',
  'The cat does not work here. The cat is not here. Mind the cat.',
  'Another Gunther has the same shop two doors down. We rotate.',
  'Decaf. I said it. Do not make me say it again.',
];

export interface CafeRoom {
  group: THREE.Group;
  solids: AABB2[];
  /** a mug on the floor, when this café has one: its own little `Mugs` */
  mug: Mugs | null;
  /** where the doorway is, on x: you leave by walking out of it */
  doorX: number;
  /** where a person who just came in stands */
  entry: { x: number; z: number };
  /** the one behind the counter, as the talk wants to see him */
  barista: CitizenInfo;
  say(n: number): string;
  update(dt: number, time: number): void;
  dispose(): void;
}

const mat = (color: number, extra: Partial<THREE.MeshLambertMaterialParameters> = {}): THREE.MeshLambertMaterial =>
  new THREE.MeshLambertMaterial({ color, ...extra });

function box(g: THREE.Group, w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material, shadow = true): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y + h / 2, z);
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}

function cyl(g: THREE.Group, rt: number, rb: number, h: number, x: number, y: number, z: number, m: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 16), m);
  mesh.position.set(x, y + h / 2, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const c = cv.getContext('2d')!;
  draw(c);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function floorTexture(a: string, b: string): THREE.CanvasTexture {
  const t = canvasTex(128, 128, (c) => {
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        c.fillStyle = (i + j) % 2 ? a : b;
        c.fillRect(i * 32, j * 32, 32, 32);
      }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(ROOM.w / 2, ROOM.d / 2);
  t.magFilter = THREE.NearestFilter;
  return t;
}

function sign(name: string, trim: number): THREE.Mesh {
  const hex = `#${trim.toString(16).padStart(6, '0')}`;
  const t = canvasTex(512, 96, (c) => {
    c.fillStyle = hex;
    c.fillRect(0, 0, 512, 96);
    c.strokeStyle = '#f6ecd4';
    c.lineWidth = 5;
    c.strokeRect(8, 8, 496, 80);
    c.fillStyle = '#f6ecd4';
    c.font = 'bold 44px Georgia, serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(name, 256, 50, 470);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.64), new THREE.MeshBasicMaterial({ map: t }));
}

function menu(): THREE.Mesh {
  const t = canvasTex(256, 192, (c) => {
    c.fillStyle = '#23302b';
    c.fillRect(0, 0, 256, 192);
    c.strokeStyle = '#a9835a';
    c.lineWidth = 8;
    c.strokeRect(4, 4, 248, 184);
    c.fillStyle = '#f2ead6';
    c.textAlign = 'center';
    c.font = 'bold 24px Georgia, serif';
    c.fillText('MENU', 128, 40);
    c.font = '20px Georgia, serif';
    c.fillText('Coffee', 128, 84);
    c.fillText('Also coffee', 128, 112);
    c.fillText('Coffee (large)', 128, 140);
    c.font = 'italic 14px Georgia, serif';
    c.fillText('decaf: ask nothing', 128, 172);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.125), new THREE.MeshBasicMaterial({ map: t }));
}

function pick<T>(rng: Rng, items: readonly T[]): T {
  return items[Math.floor(rng.next() * items.length)];
}

/** One café. `seed` is the café's own number; `hasMug` puts one of the town's coffees on the floor. */
export function buildCafe(seed: number, name: string, hasMug: boolean): CafeRoom {
  const rng = createRng(seed >>> 0);
  const pal = pick(rng, PALETTES);
  const g = new THREE.Group();
  g.name = 'cafe-inside';
  const solids: AABB2[] = [];
  const wall = mat(pal.wall);
  const trim = mat(pal.trim);
  const wood = mat(pal.wood);
  const doorX = rng.range(-HX + 1.8, HX - 1.8);

  // light: warm, from above, nothing casting a shadow past the room
  g.add(new THREE.HemisphereLight(0xfff0d8, 0x6a4a34, 1.7));
  const lamp = new THREE.DirectionalLight(0xffe4c0, 1.8);
  lamp.position.set(-2, 7, 4);
  lamp.target.position.set(0, 0, 0);
  g.add(lamp, lamp.target);

  // floor
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(ROOM.w, ROOM.d).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ map: floorTexture(pal.floorA, pal.floorB) }),
  );
  floor.receiveShadow = true;
  g.add(floor);
  // the rug
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.4).rotateX(-Math.PI / 2), mat(pal.trim));
  rug.position.set(rng.range(-1.5, 1.5), 0.01, 1.2);
  g.add(rug);

  // walls: three plain, one with the doorway in it. A wall is cut-away from above, so the view looks in.
  const T = 0.3;
  box(g, ROOM.w + 2 * T, ROOM.high, T, 0, 0, -HZ - T / 2, wall);
  box(g, T, ROOM.high, ROOM.d, -HX - T / 2, 0, 0, wall);
  box(g, T, ROOM.high, ROOM.d, HX + T / 2, 0, 0, wall);
  const lw = doorX - DOOR_W / 2 + HX; // length of the south wall left of the door
  const rw = HX - (doorX + DOOR_W / 2);
  box(g, lw + T, ROOM.high, T, (-HX - T + doorX - DOOR_W / 2) / 2, 0, HZ + T / 2, wall);
  box(g, rw + T, ROOM.high, T, (doorX + DOOR_W / 2 + HX + T) / 2, 0, HZ + T / 2, wall);
  // door frame
  box(g, DOOR_W + 0.3, 0.3, T + 0.1, doorX, 2.2, HZ + T / 2, trim);
  box(g, 0.15, 2.2, T + 0.1, doorX - DOOR_W / 2 - 0.07, 0, HZ + T / 2, trim);
  box(g, 0.15, 2.2, T + 0.1, doorX + DOOR_W / 2 + 0.07, 0, HZ + T / 2, trim);
  // skirting
  box(g, ROOM.w, 0.18, 0.06, 0, 0, -HZ + 0.03, trim, false);
  box(g, 0.06, 0.18, ROOM.d, -HX + 0.03, 0, 0, trim, false);
  box(g, 0.06, 0.18, ROOM.d, HX - 0.03, 0, 0, trim, false);

  solids.push(
    { minX: -HX - SKIN, maxX: HX + SKIN, minZ: -HZ - SKIN, maxZ: -HZ },
    { minX: -HX - SKIN, maxX: -HX, minZ: -HZ - SKIN, maxZ: HZ + SKIN },
    { minX: HX, maxX: HX + SKIN, minZ: -HZ - SKIN, maxZ: HZ + SKIN },
    { minX: -HX - SKIN, maxX: doorX - DOOR_W / 2, minZ: HZ, maxZ: HZ + SKIN },
    { minX: doorX + DOOR_W / 2, maxX: HX + SKIN, minZ: HZ, maxZ: HZ + SKIN },
    // behind the doorway: the doorstep is a step, not a way out of the world
    { minX: doorX - DOOR_W / 2 - SKIN, maxX: doorX + DOOR_W / 2 + SKIN, minZ: HZ + 1.0, maxZ: HZ + 1.0 + SKIN },
  );

  // signs
  const sg = sign(name, pal.trim);
  sg.position.set(doorX, 2.75, HZ - 0.02);
  sg.rotation.y = Math.PI;
  g.add(sg);
  const mn = menu();
  mn.position.set(rng.range(-3.2, 3.2), 2.1, -HZ + 0.02);
  g.add(mn);

  // the counter, along the back wall; the barista stands behind it
  const cw = rng.range(4.4, 6.2);
  const cx = rng.range(-HX + cw / 2 + 0.8, HX - cw / 2 - 0.8);
  const cz = -HZ + 1.75;
  box(g, cw, 1.05, 0.8, cx, 0, cz, wood);
  box(g, cw + 0.15, 0.08, 0.95, cx, 1.05, cz, mat(pal.trim));
  solids.push({ minX: cx - cw / 2, maxX: cx + cw / 2, minZ: cz - 0.4, maxZ: cz + 0.4 });
  // behind the counter: wall is the limit already; the barista has the strip between
  solids.push({ minX: cx - cw / 2 - 0.3, maxX: cx - cw / 2, minZ: -HZ, maxZ: cz }, { minX: cx + cw / 2, maxX: cx + cw / 2 + 0.3, minZ: -HZ, maxZ: cz });
  // the machine, the grinder, a stack of cups
  box(g, 0.9, 0.55, 0.5, cx - cw / 2 + 0.8, 1.13, cz, mat(0x9aa3a8));
  box(g, 0.3, 0.45, 0.3, cx - cw / 2 + 1.7, 1.13, cz, mat(0x2a2a2d));
  for (let i = 0; i < 3; i++) cyl(g, 0.1, 0.08, 0.14, cx + cw / 2 - 0.7 + (i % 2) * 0.05, 1.13 + i * 0.14, cz + 0.1, mat(0xf3ead8));
  // shelf with jars
  box(g, cw, 0.08, 0.3, cx, 1.9, -HZ + 0.15, wood);
  for (let i = 0; i < 6; i++) cyl(g, 0.1, 0.1, 0.28, cx - cw / 2 + 0.5 + (i * (cw - 1)) / 5, 1.98, -HZ + 0.15, mat(i % 2 ? 0xb87333 : 0xe9e0c8));

  // the barista: Gunther, behind his own counter, facing the door
  const baristaBody = createGunther({ variant: 'gunther', seed: seed ^ 0x0770 });
  const bx = cx + rng.range(-cw / 3, cw / 3);
  const bz = -HZ + 0.95;
  baristaBody.position.set(bx, 0, bz);
  baristaBody.rotation.y = 0; // the model looks down +z, which is the door
  g.add(baristaBody);
  const bodyOf = (baristaBody.userData as { arms?: THREE.Group[] }).arms ?? [];
  const barista: CitizenInfo = {
    id: -1,
    variant: 'gunther',
    title: 'Gunther, behind the counter',
    position: new THREE.Vector3(bx, 0, bz),
    isOddOne: false,
    inVehicle: false,
    height: 1.95,
  };

  // tables: a seeded handful on a loose grid, with a stool or two each
  const slots: Array<[number, number]> = [];
  // three columns, two rows: every gap between one table's stool and the next stays wider than a body
  for (const sx of [-3.7, 0, 3.7]) for (const sz of [-0.5, 1.7]) slots.push([sx + rng.range(-0.25, 0.25), sz + rng.range(-0.2, 0.2)]);
  const free = slots.filter(([x, z]) => !(z > 1 && Math.abs(x - doorX) < 1.9) && z - 0.5 > cz + 0.4 + 0.9);
  const n = Math.min(free.length, 3 + Math.floor(rng.next() * 3));
  const tables: Array<[number, number]> = [];
  while (tables.length < n && free.length) tables.push(free.splice(Math.floor(rng.next() * free.length), 1)[0]);
  const tableMat = mat(pal.wood);
  const stoolMat = mat(pal.trim);
  for (const [tx, tz] of tables) {
    cyl(g, 0.45, 0.45, 0.06, tx, 0.74, tz, tableMat);
    cyl(g, 0.05, 0.05, 0.74, tx, 0, tz, tableMat);
    cyl(g, 0.22, 0.22, 0.03, tx, 0, tz, tableMat);
    solids.push({ minX: tx - 0.45, maxX: tx + 0.45, minZ: tz - 0.45, maxZ: tz + 0.45, top: 0.8 });
    for (const sx of [rng.next() < 0.5 ? -0.85 : 0.85]) {
      cyl(g, 0.22, 0.22, 0.06, tx + sx, 0.42, tz, stoolMat);
      cyl(g, 0.04, 0.04, 0.42, tx + sx, 0, tz, stoolMat);
      solids.push({ minX: tx + sx - 0.22, maxX: tx + sx + 0.22, minZ: tz - 0.22, maxZ: tz + 0.22, top: 0.48 });
    }
    // a cup of its own on the table, not for taking
    cyl(g, 0.07, 0.055, 0.1, tx + 0.15, 0.8, tz + 0.05, mat(0xf3ead8));
  }
  // a plant, in the corner furthest from the door
  const side = doorX > 0 ? -1 : 1;
  cyl(g, 0.3, 0.24, 0.5, side * (HX - 0.55), 0, HZ - 0.7, mat(0x9b5a3a));
  const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 1), mat(0x3f8a4a));
  leaf.position.set(side * (HX - 0.55), 1.05, HZ - 0.7);
  leaf.castShadow = true;
  g.add(leaf);
  solids.push({ minX: side * (HX - 0.55) - 0.32, maxX: side * (HX - 0.55) + 0.32, minZ: HZ - 1.02, maxZ: HZ - 0.38 });

  // the coffee on the floor, when this café keeps one: in front of the counter, off every table
  let mug: Mugs | null = null;
  if (hasMug) {
    // somewhere with a body's width of floor all round it: never wedged between a table and a
    // wall, and never within pickup reach of where the door hands you over — a coffee that
    // pops the moment you step in, before you have seen it, is not a find
    const crowded = (x: number, z: number): boolean =>
      solids.some((b) => Math.hypot(Math.max(b.minX - x, 0, x - b.maxX), Math.max(b.minZ - z, 0, z - b.maxZ)) < 0.9) ||
      Math.hypot(x - doorX, z - HZ) < 1.2 ||
      Math.hypot(x - doorX, z - (HZ - 1.5)) < TUNE.mugs.pickup + 0.3;
    // the fallback keeps that same distance: deep in the room, in front of the counter at worst
    let mx = doorX;
    let mz = Math.max(cz + 1.2, HZ - 1.5 - (TUNE.mugs.pickup + 0.35));
    for (let tries = 0; tries < 200; tries++) {
      const x = rng.range(-HX + 1, HX - 1);
      const z = rng.range(cz + 1.2, HZ - 1);
      if (crowded(x, z)) continue;
      mx = x;
      mz = z;
      break;
    }
    mug = new Mugs([{ x: mx, z: mz }], () => 0);
    g.add(mug.group);
  }

  return {
    group: g,
    solids,
    mug,
    doorX,
    entry: { x: doorX, z: HZ - 1.5 },
    barista,
    say: (k) => BARISTA_LINES[(Math.abs(seed | 0) + k * 5) % BARISTA_LINES.length],
    update(_dt, time) {
      // he is not doing anything: the arms hang, with a breath
      for (const a of bodyOf) a.rotation.x = 0.04 * Math.sin(time * 1.3);
      baristaBody.position.y = 0.012 * Math.sin(time * 1.3);
    },
    dispose() {
      g.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mt = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mt)) for (const x of mt) x.dispose();
        else mt?.dispose();
      });
    },
  };
}
