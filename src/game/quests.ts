/**
 * The parts of the day's rules that are pure: where the couch puts you, which
 * place a point stands in, what E is worth right now. Nothing here touches the
 * page or the frame — `index.ts` asks, these answer.
 */
import type { AABB2, Poi } from '../contracts';
import { TUNE } from './config';

/** Where sitting on a couch puts the player: on the seat, facing the room. */
export interface Seat {
  x: number;
  /** metres above the pavement: the top of the cushion */
  y: number;
  z: number;
  /** bearing the seated player faces, measured the way a heading is */
  yaw: number;
}

/** The one thing E does now. */
export enum Errand {
  None,
  Talk,
  NextLine,
  Sit,
  Stand,
}

/** True if the box has the point in it, edge included. */
function holds(b: AABB2, x: number, z: number): boolean {
  return x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
}

/**
 * The couch is the one collider that contains its marker (if it has one). Its
 * front is whichever face the player walked up to: people do not climb over
 * the back.
 */
export function findSeat(colliders: ReadonlyArray<AABB2>, poi: Poi, px: number, pz: number, out: Seat): Seat {
  const dx = px - poi.position.x;
  const dz = pz - poi.position.z;
  const box = colliders.find((b) => holds(b, poi.position.x, poi.position.z));
  if (box) {
    // the nearest point of the couch to the player is on its front face
    const nx = Math.max(box.minX, Math.min(box.maxX, px));
    const nz = Math.max(box.minZ, Math.min(box.maxZ, pz));
    const ox = px - nx;
    const oz = pz - nz;
    const inset = TUNE.couch.inset;
    if (Math.abs(ox) >= Math.abs(oz)) {
      // at a corner the longer way round wins
      const side = Math.sign(ox) || 1;
      out.x = nx - side * inset;
      out.z = nz;
      out.yaw = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    } else {
      const side = Math.sign(oz) || 1;
      out.x = nx;
      out.z = nz - side * inset;
      out.yaw = side > 0 ? 0 : Math.PI;
    }
  } else {
    // no collider for the couch: the marker is the seat, and it faces whoever walked up
    const n = Math.hypot(dx, dz) || 1;
    out.x = poi.position.x;
    out.z = poi.position.z;
    out.yaw = Math.atan2(dx / n, dz / n);
  }
  // the seat is at the couch's own height, not at sea level
  out.y = poi.position.y + TUNE.couch.seatHeight;
  return out;
}

/** The couch the player is close enough to sit on, if any: the nearest one. */
export function couchAtHand(pois: ReadonlyArray<Poi>, x: number, z: number): Poi | null {
  let best: Poi | null = null;
  let bestD = Infinity;
  for (const poi of pois) {
    if (poi.kind !== 'couch') continue;
    const d = Math.hypot(x - poi.position.x, z - poi.position.z);
    // a marker with a generous radius is still only good from arm's length
    if (d <= Math.min(poi.radius, TUNE.couch.reach) && d < bestD) {
      best = poi;
      bestD = d;
    }
  }
  return best;
}

/**
 * The place the point stands in: the smallest one that holds it, so a café
 * inside a square wins over the square.
 */
export function placeAt(pois: ReadonlyArray<Poi>, x: number, z: number): Poi | null {
  let best: Poi | null = null;
  for (const poi of pois) {
    if (poi.kind === 'couch' || !(poi.radius > 0)) continue;
    if (Math.hypot(x - poi.position.x, z - poi.position.z) > poi.radius) continue;
    if (!best || poi.radius < best.radius) best = poi;
  }
  return best;
}
