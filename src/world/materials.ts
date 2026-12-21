/** Every material in the world. Shared — one per look, never per mesh. */
import * as THREE from 'three';
import type { SignKit } from './signs';
import { asphaltTexture, brickTexture, pavingTexture, rippleTexture, softDiscTexture } from './textures';

export interface Mats {
  /** Untextured, vertex-coloured. */
  plain: THREE.MeshLambertMaterial;
  brick: THREE.MeshLambertMaterial;
  asphalt: THREE.MeshLambertMaterial;
  paving: THREE.MeshLambertMaterial;
  signA: THREE.MeshLambertMaterial;
  signB: THREE.MeshLambertMaterial;
  /** Lamp glass, beacons, pot lids: emits its own vertex colour at night. */
  glow: THREE.MeshLambertMaterial;
  /** Additive light pools on the pavement. */
  pool: THREE.MeshBasicMaterial;
  water: THREE.MeshLambertMaterial;
}

/** `emissive * vColor.rgb`, so one glow material can emit cream, red, green… */
function colourEmissive(mat: THREE.MeshLambertMaterial): void {
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      'vec3 totalEmissiveRadiance = emissive;',
      'vec3 totalEmissiveRadiance = emissive * vColor.rgb;',
    );
  };
  mat.customProgramCacheKey = () => 'gunther-glow';
}

export function createMaterials(kit: SignKit): Mats {
  const lit = { vertexColors: true, flatShading: true } as const;
  const glow = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0 });
  colourEmissive(glow);
  return {
    plain: new THREE.MeshLambertMaterial(lit),
    brick: new THREE.MeshLambertMaterial({ ...lit, map: brickTexture() }),
    asphalt: new THREE.MeshLambertMaterial({ ...lit, map: asphaltTexture() }),
    paving: new THREE.MeshLambertMaterial({ ...lit, map: pavingTexture() }),
    signA: kit.matA,
    signB: kit.matB,
    glow,
    pool: new THREE.MeshBasicMaterial({
      map: softDiscTexture(),
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0,
    }),
    water: new THREE.MeshLambertMaterial({ map: rippleTexture(), color: 0x9fd3e2, emissive: new THREE.Color(0x2f8fa8), emissiveIntensity: 0.2 }),
  };
}
