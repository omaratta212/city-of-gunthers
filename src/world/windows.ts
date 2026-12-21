/**
 * Every window in the city: two InstancedMeshes and one patched Lambert.
 * A window is three parts told apart by a per-vertex level (frame / glass /
 * trim) plus a per-instance "lit" threshold. As `uNight` climbs through dusk,
 * each lit window switches on at its own moment and glows in its own warmth.
 */
import * as THREE from 'three';
import { F_PY, F_PZ, Geo, WHITE, frame, type RGB } from './geom';

/** Linear tints for lit windows — a few warmths, and one cold desk lamp. */
export const WARM: RGB[] = [
  [1, 0.8, 0.5],
  [1, 0.88, 0.66],
  [1, 0.72, 0.4],
  [0.86, 0.92, 1],
];

const COLOR = /* glsl */ `
  diffuseColor.rgb *= vGlass < 0.5 ? vec3(0.10, 0.15, 0.12) : (vGlass < 1.5 ? vec3(0.0) : vec3(0.78, 0.71, 0.56));
`;
const GLOW = /* glsl */ `
  float on = smoothstep(vLit - 0.05, vLit + 0.02, uNight) * step(0.001, vLit);
  float key = fract(vLit * 13.7);
  vec3 dayGlass = vec3(0.150, 0.205, 0.270) * (0.75 + 0.5 * key);
  vec3 glass = mix(mix(dayGlass, vec3(0.012, 0.016, 0.028), uNight), vColor.rgb, on);
  totalEmissiveRadiance += vGlass * step(0.5, vGlass) * step(vGlass, 1.5) * glass;
`;

/** A framed sash window, 1.12 × 1.72, centred on a wall facing +z. */
function windowUnit(): THREE.BufferGeometry {
  const g = new Geo();
  g.addExtra('aGlass');
  const hw = 0.56;
  const hh = 0.86;
  g.face([-hw - 0.08, -hh - 0.08, 0.012, hw + 0.08, -hh - 0.08, 0.012, hw + 0.08, hh + 0.08, 0.012, -hw - 0.08, hh + 0.08, 0.012], WHITE, undefined, 0, 0);
  g.face([-hw, -hh, 0.03, hw, -hh, 0.03, hw, hh, 0.03, -hw, hh, 0.03], WHITE, undefined, 0, 1);
  g.face([-0.03, -hh, 0.045, 0.03, -hh, 0.045, 0.03, hh, 0.045, -0.03, hh, 0.045], WHITE, undefined, 0, 2);
  g.face([-hw, -0.03, 0.045, hw, -0.03, 0.045, hw, 0.03, 0.045, -hw, 0.03, 0.045], WHITE, undefined, 0, 2);
  g.box(-hw - 0.13, -hh - 0.11, 0, hw + 0.13, -hh - 0.01, 0.13, WHITE, { faces: F_PZ | F_PY, ev: 2 });
  return g.build();
}

/** A bare pane, 1 × 1, centred, facing +z — shop windows, doors. */
function paneUnit(): THREE.BufferGeometry {
  const g = new Geo();
  g.addExtra('aGlass');
  g.face([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], WHITE, undefined, 0, 1);
  return g.build();
}

interface Rec {
  m: THREE.Matrix4;
  lit: number;
  tint: RGB;
}

export class Windows {
  private readonly units: Rec[] = [];
  private readonly panes: Rec[] = [];
  readonly night = { value: 0 };
  constructor(readonly material: THREE.MeshLambertMaterial) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uNight = this.night;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aGlass;\nattribute float aLit;\nvarying float vGlass;\nvarying float vLit;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlass = aGlass;\nvLit = aLit;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uNight;\nvarying float vGlass;\nvarying float vLit;')
        .replace('#include <color_fragment>', COLOR)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + GLOW);
    };
    material.customProgramCacheKey = () => 'gunther-window';
  }

  /** A sash window of `w × h`, centred at local (x, y) on the wall (z = 0). */
  unit(parent: THREE.Matrix4, x: number, y: number, w: number, h: number, lit: number, tint: RGB): void {
    this.units.push({ m: parent.clone().multiply(frame(x, y, 0.035, 0, w / 1.12, h / 1.72, 1)), lit, tint });
  }

  /** A pane of `w × h` at local (x, y, z). */
  pane(parent: THREE.Matrix4, x: number, y: number, z: number, w: number, h: number, lit: number, tint: RGB): void {
    this.panes.push({ m: parent.clone().multiply(frame(x, y, z, 0, w, h, 1)), lit, tint });
  }

  private bake(list: Rec[], geo: THREE.BufferGeometry, name: string): THREE.InstancedMesh | null {
    if (list.length === 0) return null;
    const im = new THREE.InstancedMesh(geo, this.material, list.length);
    const lit = new Float32Array(list.length);
    const c = new THREE.Color();
    list.forEach((r, i) => {
      im.setMatrixAt(i, r.m);
      im.setColorAt(i, c.setRGB(r.tint[0], r.tint[1], r.tint[2]));
      lit[i] = r.lit;
    });
    im.geometry.setAttribute('aLit', new THREE.InstancedBufferAttribute(lit, 1));
    im.instanceColor!.needsUpdate = true;
    im.receiveShadow = true;
    im.frustumCulled = false;
    im.name = name;
    return im;
  }

  meshes(): THREE.InstancedMesh[] {
    const a = this.bake(this.units, windowUnit(), 'windows');
    const b = this.bake(this.panes, paneUnit(), 'panes');
    return a && b ? [a, b] : a ? [a] : b ? [b] : [];
  }
}
