/**
 * City of Gunthers — the city.
 *
 *   plan.ts      seeded data: blocks, buildings, cafés, landmarks
 *   layout.ts    the grid both geometry and navigation are derived from
 *   signs.ts     every sign in the city, drawn on canvas into two atlases
 *   builders     append into a handful of merged buffers (ground, plaza,
 *                buildings, billboard, props, boundary)
 *   nav.ts       the walk graph and the lane graph, checked in dev
 *   sky.ts       sun / moon / stars / fog, one shadow-casting light
 *
 * Everything is procedural and seeded: same seed, same city.
 */
import * as THREE from 'three';
import type { World } from '../contracts';
import { createRng } from '../lib/rng';
import { HALF, PLAZA_CURB, R, ROAD_Y, WALK_Y } from './layout';
import { planCity } from './plan';
import { buildSigns } from './signs';
import { createMaterials } from './materials';
import { Windows } from './windows';
import { hairGeometry } from './hair';
import { Batch, Geo } from './geom';
import type { Ctx, Geos } from './ctx';
import { buildGround } from './ground';
import { buildPlaza } from './plaza';
import { buildBuildings } from './buildings';
import { buildBillboard } from './billboard';
import { buildProps, streetNames } from './props';
import { buildBoundary } from './boundary';
import { buildNav, navOverlay, validateWorld } from './nav';
import { Sky } from './sky';
import { Particles } from './particles';

/** Lub-dub. One beat every 1.1 s — the billboard's blink. */
const beat = (t: number): number => {
  const b = t % 1.1;
  return Math.exp(-(((b - 0.1) / 0.07) ** 2)) + 0.6 * Math.exp(-(((b - 0.34) / 0.08) ** 2));
};

export function createWorld(seed: number): World {
  const rng = createRng(seed);
  const city = planCity(rng);
  const kit = buildSigns(streetNames(city.layout));
  const mat = createMaterials(kit);
  const group = new THREE.Group();
  group.name = 'world';

  const g: Geos = {
    plain: new Geo(),
    kit: new Geo(),
    brick: new Geo(),
    asphalt: new Geo(),
    paving: new Geo(),
    signA: new Geo(),
    signB: new Geo(),
    glow: new Geo(),
    pool: new Geo(),
    water: new Geo(),
  };
  const batches = new Map<string, Batch>();
  const c: Ctx = {
    city,
    rng,
    mat,
    tiles: kit.tiles,
    g,
    hair: hairGeometry(),
    windows: new Windows(new THREE.MeshLambertMaterial({ flatShading: true })),
    steam: [],
    solid: [],
    props: [],
    pois: [],
    lamps: [],
    batches,
    batch(name, make, shadow = false) {
      let b = batches.get(name);
      if (!b) {
        b = new Batch(make, shadow);
        batches.set(name, b);
      }
      return b;
    },
  };

  buildGround(c);
  buildPlaza(c);
  buildBuildings(c);
  const bill = buildBillboard(c);
  buildProps(c);
  buildBoundary(c);
  for (const cf of city.cafes) c.pois.push({ id: cf.id, kind: 'cafe', name: cf.name, position: new THREE.Vector3(cf.x, WALK_Y, cf.z), radius: 2.2, out: { x: cf.dx, z: cf.dz } });
  for (const [, b] of batches) if (!b.asInstances) b.merge(g.kit);

  const mesh = (geo: Geo, material: THREE.Material, name: string, cast = false, recv = true): THREE.Mesh | null => {
    if (geo.tris === 0) return null;
    const m = new THREE.Mesh(geo.build(), material);
    m.castShadow = cast;
    m.receiveShadow = recv;
    m.name = name;
    group.add(m);
    return m;
  };
  mesh(g.plain, mat.plain, 'city', true);
  mesh(g.kit, mat.plain, 'props');
  mesh(g.brick, mat.brick, 'brick', true);
  mesh(g.asphalt, mat.asphalt, 'roads');
  mesh(g.paving, mat.paving, 'paving');
  mesh(g.signA, mat.signA, 'signs-cafes');
  mesh(g.signB, mat.signB, 'signs');
  mesh(g.glow, mat.glow, 'lamps-lit', false, false);
  const pools = mesh(g.pool, mat.pool, 'light-pools', false, false);
  if (pools) pools.renderOrder = 2;
  const water = mesh(g.water, mat.water, 'fountain-water');
  group.add(bill);
  for (const m of c.windows.meshes()) group.add(m);
  for (const [, b] of batches) {
    const im = b.asInstances ? b.instanced(mat.plain, 'instanced') : null;
    if (im) group.add(im);
  }

  // navigation, checked once in dev
  const nav = buildNav(city, c.solid);
  const spawn = new THREE.Vector3(city.spawn.x, WALK_Y, city.spawn.z);
  if (import.meta.env.DEV) {
    for (const v of validateWorld({ colliders: c.solid, sidewalks: nav.sidewalks, roads: nav.roads, pois: c.pois, spawn })) {
      console.error(`[world] ${v}`);
    }
  }
  const query = typeof location === 'undefined' ? '' : location.search;
  if (new URLSearchParams(query).has('nav')) group.add(navOverlay(nav.sidewalks, nav.roads));

  const sky = new Sky(group, new THREE.Vector3(city.statue.x, 0, city.statue.z));
  const particles = new Particles(c.steam, c.lamps);
  group.add(particles.group);
  let t = 0;
  const billMat = bill.material as THREE.MeshLambertMaterial;
  // how high the walkable surface is here — the same road test nav.ts uses
  const nearLine = (v: number): boolean => city.layout.lines.some((l) => Math.abs(v - l) <= R + 0.05);
  const isRoad = (x: number, z: number): boolean =>
    Math.max(Math.abs(x), Math.abs(z)) <= HALF - 2.5 && !(Math.abs(x) < PLAZA_CURB && Math.abs(z) < PLAZA_CURB) && (nearLine(x) || nearLine(z));

  return {
    group,
    halfSize: city.layout.halfSize,
    colliders: c.solid,
    props: c.props,
    sidewalks: nav.sidewalks,
    roads: nav.roads,
    pois: c.pois,
    spawn,
    timeOfDay: () => sky.tod,
    night: () => sky.night,
    groundAt: (x: number, z: number) => (isRoad(x, z) ? ROAD_Y : WALK_Y),
    update(dt) {
      const step = Math.max(0, dt);
      sky.update(step);
      t += step;
      const night = sky.night;
      c.windows.night.value = night;
      mat.glow.emissiveIntensity = 1.7 * night;
      mat.signA.emissiveIntensity = 1.15 * night;
      mat.signB.emissiveIntensity = 1.15 * night;
      mat.pool.opacity = 0.5 * night;
      billMat.emissiveIntensity = night * (0.95 + 0.35 * beat(t));
      mat.water.emissiveIntensity = 0.2 + 0.9 * night;
      mat.water.map!.offset.set(t * 0.01, -t * 0.03);
      if (water) water.scale.y = 1 + 0.03 * Math.sin(t * 9);
      particles.update(step, night);
      // Fog lives on the scene, which main.ts owns: adopt it once, and only
      // if nobody else has. (Contract request: hand the world the scene.)
      const parent = group.parent as THREE.Scene | null;
      if (parent && parent.isScene && !parent.fog) parent.fog = sky.fog;
    },
  };
}
