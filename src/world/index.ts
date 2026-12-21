/**
 * STUB — replaced by the World card. A flat lot with four boxes and a square
 * sidewalk loop, just enough for the other modules to develop against.
 */
import * as THREE from 'three';
import type { AABB2, PathNode, World } from '../contracts';

export function createWorld(_seed: number): World {
  const group = new THREE.Group();
  const halfSize = 60;

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(halfSize * 2, halfSize * 2),
    new THREE.MeshStandardMaterial({ color: 0x3a3a40 }),
  );
  ground.rotation.x = -Math.PI / 2;
  group.add(ground);

  group.add(new THREE.HemisphereLight(0xffe2b8, 0x20202a, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.2);
  sun.position.set(30, 60, 20);
  group.add(sun);

  const colliders: AABB2[] = [];
  for (const [x, z] of [[-25, -25], [25, -25], [-25, 25], [25, 25]]) {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(20, 14, 20),
      new THREE.MeshStandardMaterial({ color: 0x8a5a44 }),
    );
    box.position.set(x, 7, z);
    group.add(box);
    colliders.push({ minX: x - 10, maxX: x + 10, minZ: z - 10, maxZ: z + 10 });
  }

  const r = 12;
  const sidewalks: PathNode[] = [
    { x: -r, z: -r, next: [1, 3] },
    { x: r, z: -r, next: [2, 0] },
    { x: r, z: r, next: [3, 1] },
    { x: -r, z: r, next: [0, 2] },
  ];

  return {
    group,
    halfSize,
    colliders,
    sidewalks,
    roads: [],
    pois: [
      { id: 'couch', kind: 'couch', name: 'The Couch', position: new THREE.Vector3(0, 0, 0), radius: 3 },
    ],
    spawn: new THREE.Vector3(0, 0, 6),
    timeOfDay: () => 0.5,
    update: () => {},
  };
}
