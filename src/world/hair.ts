/**
 * The platinum swoosh. Authored on a unit head (radius 1) looking down +z:
 * it starts at the forehead, swells over the top with a quiff, and tapers to
 * a ducktail at the nape. Reused at every scale — the statue (×3.3), water
 * towers (×1.9), the hairdo tower (×6), street-sign toppers (×0.1).
 */
import * as THREE from 'three';
import { cyl, frame, rgb, sub, type Geo } from './geom';
import { LIMESTONE, PLATINUM } from './palette';

export function hairGeometry(stations = 12, radial = 8): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  const out: THREE.Vector3[] = [];
  const a: number[] = []; // half width
  const b: number[] = []; // half thickness
  for (let i = 0; i < stations; i++) {
    const t = i / (stations - 1);
    const th = 0.5 + 3.3 * t; // 29° → 218°: from +z over the top to the nape
    const quiff = Math.exp(-(((th - 0.95) / 0.4) ** 2));
    const r = 1.03 + 0.22 * quiff + 0.1 * Math.max(0, (t - 0.85) / 0.15) ** 2;
    const p = new THREE.Vector3(0, Math.sin(th) * r, Math.cos(th) * r);
    pts.push(p);
    out.push(p.clone().normalize());
    a.push(0.6 + 0.4 * Math.min(1, t * 3.5) - 0.4 * Math.max(0, (t - 0.8) / 0.2));
    b.push(0.3 + 0.12 * Math.sin(Math.PI * t) - 0.2 * Math.max(0, (t - 0.75) / 0.25));
  }
  const rings = pts.map((p, i) => {
    const tan = (i === 0 ? pts[1].clone().sub(p) : i === stations - 1 ? p.clone().sub(pts[i - 1]) : pts[i + 1].clone().sub(pts[i - 1])).normalize();
    const o = new THREE.Vector3(1, 0, 0).cross(tan).normalize();
    if (o.dot(out[i]) < 0) o.negate();
    const s = new THREE.Vector3().crossVectors(tan, o).normalize();
    const ring: THREE.Vector3[] = [];
    for (let j = 0; j < radial; j++) {
      const ph = -2.25 + (4.5 * j) / (radial - 1);
      ring.push(p.clone().addScaledVector(s, Math.sin(ph) * a[i]).addScaledVector(o, Math.cos(ph) * b[i]));
    }
    return { p, ring, tan };
  });

  const pos: number[] = [];
  const push = (p: THREE.Vector3, q0: THREE.Vector3, r0: THREE.Vector3, inside: THREE.Vector3): void => {
    let q = q0;
    let r = r0;
    const n = new THREE.Vector3().subVectors(q, p).cross(new THREE.Vector3().subVectors(r, p));
    if (n.dot(new THREE.Vector3().subVectors(p, inside).add(new THREE.Vector3().subVectors(r, inside))) < 0) [q, r] = [r, q];
    pos.push(p.x, p.y, p.z, q.x, q.y, q.z, r.x, r.y, r.z);
  };
  for (let i = 0; i + 1 < stations; i++) {
    const ref = rings[i].p.clone().add(rings[i + 1].p).multiplyScalar(0.5);
    for (let j = 0; j + 1 < radial; j++) {
      push(rings[i].ring[j], rings[i].ring[j + 1], rings[i + 1].ring[j + 1], ref);
      push(rings[i].ring[j], rings[i + 1].ring[j + 1], rings[i + 1].ring[j], ref);
    }
  }
  const first = rings[0];
  const last = rings[stations - 1];
  for (let j = 0; j + 1 < radial; j++) {
    push(first.p, first.ring[j], first.ring[j + 1], first.p.clone().sub(first.tan));
    push(last.p, last.ring[j], last.ring[j + 1], last.p.clone().add(last.tan));
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
}

/**
 * Puts the hair on something. Without a head underneath the brim is hollow, so
 * anything that is not already a head gets a short drum to sit in.
 */
export function putHair(g: Geo, hair: THREE.BufferGeometry, x: number, y: number, z: number, s: number, drum = true): void {
  if (drum) cyl(g, x, y - 0.02 * s, z, s * 0.96, s * 0.93, s * 0.42, rgb(LIMESTONE), 14);
  const platinum = rgb(PLATINUM);
  sub(g, frame(x, y, z, 0, s), () => g.addGeometry(hair, platinum));
}
