/**
 * THE HAIR. The whole joke is this silhouette: a tall, bleached, swept-up, overhanging quiff
 * that must read as "Gunther's haircut" from 50 m. Authored around the head centre (0, HEAD_Y, 0).
 */
import * as THREE from 'three';
import { lerpCol, merge, piece, cone } from './shapes';

export const HEAD_Y = 1.62;
/** the hair, and the logo: bleached platinum. */
export const PLATINUM = 0xf4efc0;

/** side profile: [forward z, up y] relative to head centre (head top ≈ 0.17) */
const PROFILE: [number, number][] = [
  [-0.18, 0.0], [-0.21, 0.14], [-0.17, 0.3], [-0.06, 0.43], [0.08, 0.52], [0.24, 0.53],
  [0.37, 0.45], [0.4, 0.35], [0.3, 0.34], [0.22, 0.28], [0.19, 0.17], [0.0, 0.15],
];

function lock(width: number, scale: number, o: { x?: number; rz?: number; ry?: number; paint: (y: number) => THREE.Color }) {
  const shape = new THREE.Shape();
  PROFILE.forEach(([z, y], i) => (i === 0 ? shape.moveTo(z * scale, y * scale) : shape.lineTo(z * scale, y * scale)));
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 1, steps: 1,
  });
  geo.rotateY(-Math.PI / 2); // shape x (forward) -> +z, extrusion -> -x
  geo.translate(width / 2, 0, 0);
  return piece(geo, {
    x: o.x ?? 0, y: HEAD_Y, rz: o.rz ?? 0, ry: o.ry ?? 0,
    paint: (_x, y) => o.paint(y - HEAD_Y),
  });
}

/** The quiff: centre sweep, two flanking locks tilted outward, side-burns covering the ears. */
export function buildHair(kind: 'normal' | 'odd' | 'toque', k = 1): THREE.BufferGeometry {
  const platinum = (y: number) => lerpCol(0xd9cf8a, PLATINUM, y / 0.3).lerp(new THREE.Color(0xfffbe0), Math.max(0, (y - 0.3) / 0.4));
  // the odd one stopped bleaching: his is dark all the way up, so no tip gives him away
  const natural = (y: number) => new THREE.Color(0x3a2616).lerp(new THREE.Color(0x5a3d24), y / 0.45);
  const toque = (y: number) => lerpCol(0xcfd2d6, 0xffffff, y / 0.5);
  const paint = kind === 'odd' ? natural : kind === 'toque' ? toque : platinum;
  const parts = [
    lock(0.3 * k, k, { paint }),
    lock(0.17 * k, 0.88 * k, { paint, x: 0.13 * k, rz: -0.28 }),
    lock(0.17 * k, 0.88 * k, { paint, x: -0.13 * k, rz: 0.28 }),
    lock(0.1 * k, 0.5 * k, { paint, x: 0.2 * k, rz: -0.6, ry: 0.2 }),
    lock(0.1 * k, 0.5 * k, { paint, x: -0.2 * k, rz: 0.6, ry: -0.2 }),
  ];
  if (kind !== 'toque') {
    // side-burns + a few rebellious spikes at the back
    for (const s of [-1, 1]) {
      parts.push(piece(new THREE.BoxGeometry(0.05, 0.16, 0.2), { x: s * 0.168, y: HEAD_Y + 0.07, z: -0.02, paint: (_x, y) => paint(y - HEAD_Y) }));
      parts.push(cone(0.04, 0.22, 4, { x: s * 0.07, y: HEAD_Y + 0.36, z: -0.2, rx: -0.9, rz: s * 0.2, paint: (_x, y) => paint(y - HEAD_Y) }));
    }
  } else {
    parts.push(piece(new THREE.BoxGeometry(0.4, 0.07, 0.38), { y: HEAD_Y + 0.14, color: 0xffffff }));
  }
  return merge(parts);
}
