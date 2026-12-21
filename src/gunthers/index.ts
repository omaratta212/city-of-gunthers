/**
 * STUB — replaced by the Gunthers card. Six capsules shuffling round the
 * sidewalk graph, one of them the odd one, so the game card has something to
 * talk to.
 */
import * as THREE from 'three';
import type { Crowd, GuntherInfo, World } from '../contracts';

export function createCrowd(world: World, _seed: number): Crowd {
  const group = new THREE.Group();
  const nodes = world.sidewalks;
  const gunthers: GuntherInfo[] = [];
  const meshes: THREE.Mesh[] = [];
  const target: number[] = [];
  let talking: number | null = null;

  for (let i = 0; i < 6; i++) {
    const start = nodes[i % nodes.length];
    const mesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.35, 1.1, 4, 8),
      new THREE.MeshStandardMaterial({ color: i === 0 ? 0x4a3524 : 0xf5f0c8 }),
    );
    mesh.position.set(start.x + i * 0.6, 0.9, start.z);
    group.add(mesh);
    meshes.push(mesh);
    target.push((i + 1) % nodes.length);
    gunthers.push({
      id: i,
      variant: 'stub',
      title: `Gunther #${i + 1}`,
      position: mesh.position,
      isOddOne: i === 0,
      inVehicle: false,
    });
  }

  return {
    group,
    gunthers,
    nearest(pos, maxDist) {
      let best: GuntherInfo | null = null;
      let bestD = maxDist;
      for (const g of gunthers) {
        const d = Math.hypot(g.position.x - pos.x, g.position.z - pos.z);
        if (!g.inVehicle && d < bestD) {
          best = g;
          bestD = d;
        }
      }
      return best;
    },
    setTalking(id) {
      talking = id;
    },
    lineFor: () => 'Mm.',
    update(dt) {
      meshes.forEach((mesh, i) => {
        if (talking === i) return;
        const node = nodes[target[i]];
        const dx = node.x - mesh.position.x;
        const dz = node.z - mesh.position.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.3) {
          target[i] = node.next[0] ?? 0;
          return;
        }
        mesh.position.x += (dx / d) * 1.2 * dt;
        mesh.position.z += (dz / d) * 1.2 * dt;
      });
    },
  };
}
