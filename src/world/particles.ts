/**
 * Steam and lamp halos: two InstancedBufferGeometry meshes of camera-facing
 * billboards, animated entirely in the vertex shader (the CPU does nothing
 * per frame but advance a clock).
 */
import * as THREE from 'three';
import { puffTexture, softDiscTexture } from './textures';
import type { Emitter } from './ctx';

const VERT = /* glsl */ `
attribute vec3 iPos;
attribute vec4 iA;   // phase, speed, size, seed
attribute vec2 iB;   // extra rise, extra sway
uniform float uTime;
uniform float uFade;   // 1 = steam (fades in and out), 0 = halo (always on)
uniform float uRise;
uniform float uSway;
varying vec2 vUv;
varying float vA;
void main() {
  float life = fract(uTime * iA.y + iA.x);
  float ang = iA.w * 6.2831;
  float rise = uRise + iB.x;
  float sway = uSway + iB.y;
  vec3 c = iPos + vec3(
    cos(ang) * sway * life + sin(life * 5.0 + ang) * 0.12 * rise * life,
    life * rise,
    sin(ang) * sway * life + cos(life * 4.0 + ang) * 0.12 * rise * life);
  float size = iA.z * mix(0.35, 1.0, life);
  vA = mix(1.0, smoothstep(0.0, 0.15, life) * (1.0 - smoothstep(0.5, 1.0, life)), uFade);
  vUv = position.xy + 0.5;
  vec4 mvPosition = modelViewMatrix * vec4(c, 1.0);
  mvPosition.xy += position.xy * size;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uTint;
uniform float uAlpha;
varying vec2 vUv;
varying float vA;
void main() {
  vec4 t = texture2D(uMap, vUv);
  gl_FragColor = vec4(uTint, t.a * vA * uAlpha);
  #include <fog_fragment>
  #include <colorspace_fragment>
}`;

interface Src {
  x: number;
  y: number;
  z: number;
  size: number;
  rise: number;
  sway: number;
}

function billboards(src: Src[], map: THREE.Texture, blending: THREE.Blending, rise: number, sway: number, fade: number): THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> {
  const base = new THREE.PlaneGeometry(1, 1).toNonIndexed();
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', base.attributes.position);
  const n = src.length;
  const pos = new Float32Array(n * 3);
  const ia = new Float32Array(n * 4);
  const ib = new Float32Array(n * 2);
  src.forEach((s, i) => {
    pos.set([s.x, s.y, s.z], i * 3);
    // phase and seed come from the index: deterministic, no RNG needed here
    const ph = (i * 0.61803398875) % 1;
    const seed = (i * 0.7548776662) % 1;
    ia.set([ph, 0.2 + seed * 0.08, s.size, seed], i * 4);
    ib.set([s.rise, s.sway], i * 2);
  });
  geo.setAttribute('iPos', new THREE.InstancedBufferAttribute(pos, 3));
  geo.setAttribute('iA', new THREE.InstancedBufferAttribute(ia, 4));
  geo.setAttribute('iB', new THREE.InstancedBufferAttribute(ib, 2));
  geo.instanceCount = n;
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      uMap: { value: map },
      uTint: { value: new THREE.Color(1, 1, 1) },
      uAlpha: { value: 1 },
      uTime: { value: 0 },
      uFade: { value: fade },
      uRise: { value: rise },
      uSway: { value: sway },
    },
    transparent: true,
    depthWrite: false,
    blending,
    fog: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}

export class Particles {
  readonly group = new THREE.Group();
  private readonly steam: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly halos: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private t = 0;

  constructor(steam: Emitter[], lamps: { x: number; y: number; z: number }[]) {
    const src: Src[] = [];
    for (const e of steam) {
      for (let k = 0; k < e.n; k++) {
        const a = (k / e.n) * 6.2831;
        const r = e.size * 0.25;
        src.push({ x: e.x + Math.cos(a) * r, y: e.y, z: e.z + Math.sin(a) * r, size: e.size, rise: e.rise, sway: e.sway });
      }
    }
    this.steam = billboards(src, puffTexture(), THREE.NormalBlending, 0, 0, 1);
    this.steam.name = 'steam';
    this.halos = billboards(lamps.map((l) => ({ ...l, size: 2.6, rise: 0, sway: 0 })), softDiscTexture(), THREE.AdditiveBlending, 0, 0, 0);
    this.halos.name = 'halos';
    this.group.add(this.steam, this.halos);
  }

  update(dt: number, night: number): void {
    this.t += dt;
    this.steam.material.uniforms.uTime.value = this.t;
    // steam is lit by the sky: bright at noon, a grey ghost at midnight
    this.steam.material.uniforms.uTint.value.setScalar(0.3 + 0.7 * (1 - night)).multiplyScalar(0.97);
    (this.halos.material.uniforms.uTint.value as THREE.Color).setRGB(1.0 * 0.9, 0.78 * 0.9, 0.45 * 0.9);
    this.halos.material.uniforms.uAlpha.value = 0.55 * night;
    this.halos.material.uniforms.uTime.value = 0;
  }
}
