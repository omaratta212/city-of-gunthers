/** Standalone Gunther (for a title screen etc.): a small posable Group with real pivots. */
import * as THREE from 'three';
import { createRng } from '../lib/rng';
import { ARCHETYPES, byId } from './archetypes';
import { cellOffset, makeAtlas } from './atlas';
import {
  ACCESSORIES, HIP, NECK_Y, SHOULDER, armGeo, handGeo, hairGeo, headGeo, legGeo, tieGeo, torsoGeo,
} from './parts';
import { makeLook } from './rig';

export interface GuntherOptions {
  /** archetype id, e.g. 'cop' (default 'gunther') */
  variant?: string;
  seed?: number;
  /** dark all the way up: the one who stopped bleaching */
  odd?: boolean;
}

export function createGunther(options: GuntherOptions = {}): THREE.Group {
  const rng = createRng(options.seed ?? 1);
  const atlas = makeAtlas(createRng((options.seed ?? 1) ^ 0xa71a5));
  const arch = byId(options.variant ?? 'gunther') ?? ARCHETYPES[0];
  const look = makeLook(rng, arch, atlas, !!options.odd);
  const root = new THREE.Group();
  root.name = `gunther:${arch.id}`;
  root.scale.setScalar(look.scale);

  const mk = (geo: THREE.BufferGeometry, color: THREE.Color | number, map?: THREE.Texture, double = false) => {
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, color, map: map ?? null, side: double ? THREE.DoubleSide : THREE.FrontSide }));
    m.castShadow = true;
    return m;
  };
  const torsoG = torsoGeo();
  const [u, v] = cellOffset(look.cell);
  const uv = torsoG.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + u, uv.getY(i) + v);

  const body = new THREE.Group(); body.name = 'body';
  const head = new THREE.Group(); head.name = 'head';
  head.position.set(0, NECK_Y, 0);
  const headIn = new THREE.Group(); headIn.position.set(0, -NECK_Y, 0); head.add(headIn);
  body.add(mk(torsoG, 0xffffff, atlas.texture));
  if (look.tie) body.add(mk(tieGeo(), look.tie));
  headIn.add(mk(headGeo(), look.skin));
  const hair = mk(hairGeo(look.hair), 0xffffff);
  if (look.hair !== 'odd') (hair.material as THREE.MeshLambertMaterial).emissive.setScalar(0.2);
  headIn.add(hair);

  const arms: THREE.Group[] = [], legs: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(s * SHOULDER.x, SHOULDER.y, 0);
    arm.add(mk(armGeo(), look.sleeve), mk(handGeo(), look.skin));
    body.add(arm); arms.push(arm);
    const leg = new THREE.Group(); leg.position.set(s * HIP.x, HIP.y, 0);
    leg.add(mk(legGeo(), look.trousers));
    root.add(leg); legs.push(leg);
  }
  body.add(head);
  for (const a of look.accessories) {
    const def = ACCESSORIES[a.id];
    const mesh = mk(def.build(), a.color, undefined, true);
    if (def.slot === 'head') headIn.add(mesh);
    else if (def.slot === 'torso') body.add(mesh);
    else { const arm = arms[def.slot === 'armR' ? 1 : 0]; arm.add(mesh); }
  }
  root.add(body);
  root.userData = { look, arms, legs, head };
  return root;
}
