/** Shared build context: every builder appends into these buffers and lists. */
import type * as THREE from 'three';
import type { AABB2, Poi } from '../contracts';
import type { Rng } from '../lib/rng';
import type { Mats } from './materials';
import type { City } from './plan';
import { Batch, Geo } from './geom';
import type { Tiles } from './signs';
import type { Windows } from './windows';

/** A steam source: `n` puffs, born at (x,y,z), rising `rise` metres. */
export interface Emitter {
  x: number;
  y: number;
  z: number;
  size: number;
  rise: number;
  n: number;
  sway: number;
}

export interface Geos {
  /** Big things: towers, statue, bill structure. Casts shadows. */
  plain: Geo;
  /** Small props merged in — same material, but does not cast. */
  kit: Geo;
  brick: Geo;
  asphalt: Geo;
  paving: Geo;
  signA: Geo;
  signB: Geo;
  glow: Geo;
  pool: Geo;
  water: Geo;
}

export interface Ctx {
  city: City;
  rng: Rng;
  mat: Mats;
  tiles: Tiles;
  g: Geos;
  hair: THREE.BufferGeometry;
  windows: Windows;
  steam: Emitter[];
  /** Colliders as the builders discover them. */
  solid: AABB2[];
  /** Street furniture colliders (World.props). */
  props: AABB2[];
  pois: Poi[];
  /** Lamp heads, for halos + light pools. */
  lamps: { x: number; y: number; z: number }[];
  batches: Map<string, Batch>;
  batch(name: string, make: () => THREE.BufferGeometry, shadow?: boolean): Batch;
}

/** Runs `fn` with every Geo in the same local frame. */
export function inFrame(c: Ctx, m: THREE.Matrix4, fn: () => void): void {
  const gs = Object.values(c.g);
  const prev = gs.map((g) => g.m);
  for (const g of gs) g.m = m;
  fn();
  gs.forEach((g, i) => {
    g.m = prev[i];
  });
}
