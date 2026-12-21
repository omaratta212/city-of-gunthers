/**
 * The three textures this module uses, each drawn on a <canvas> the first time
 * it is asked for. No image files anywhere.
 */
import * as THREE from 'three';

/** A square sheet with a soft disc on it: solid at `stops` say, gone at the rim. */
function disc(stops: ReadonlyArray<readonly [number, string]>, size = 128): THREE.CanvasTexture {
  const sheet = document.createElement('canvas');
  sheet.width = size;
  sheet.height = size;
  const g = sheet.getContext('2d');
  if (g) {
    const paint = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    for (const [at, colour] of stops) paint.addColorStop(at, colour);
    g.fillStyle = paint;
    g.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(sheet);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let shadowTex: THREE.CanvasTexture | null = null;

/** The player's contact shadow: a dark pool that thins out towards the rim. */
export function blobShadow(): THREE.Texture {
  shadowTex ??= disc([[0, 'rgba(24,16,10,0.6)'], [0.5, 'rgba(24,16,10,0.34)'], [1, 'rgba(24,16,10,0)']]);
  return shadowTex;
}

let glowTex: THREE.CanvasTexture | null = null;

/** Warm light spilling out of a coffee onto the pavement. */
export function groundGlow(): THREE.Texture {
  glowTex ??= disc([[0, 'rgba(255,222,166,0.85)'], [0.4, 'rgba(255,170,84,0.3)'], [1, 'rgba(255,150,60,0)']]);
  return glowTex;
}

let plumeTex: THREE.CanvasTexture | null = null;

/**
 * A column of steam: cream at the bottom, wisps all the way up, nothing at the
 * top or either side. Three wisp periods from bottom to top, so scrolling it
 * by a whole period is seamless.
 */
export function plume(): THREE.Texture {
  if (plumeTex) return plumeTex;
  const w = 32;
  const h = 256;
  const sheet = document.createElement('canvas');
  sheet.width = w;
  sheet.height = h;
  const g = sheet.getContext('2d');
  if (g) {
    const img = g.createImageData(w, h);
    const data = img.data;
    for (let y = 0; y < h; y++) {
      // v runs 1 along the bottom row of the sheet to 0 along the top; three flips
      // canvas textures, so the bottom row ends up at the bottom of the plume
      const v = 1 - (y + 0.5) / h;
      const up = v > 0.93 ? (1 - v) / 0.07 : 1;
      const fade = Math.pow(v, 1.5) * up;
      const wisp = 0.72 + 0.28 * Math.sin(v * Math.PI * 6);
      for (let x = 0; x < w; x++) {
        const u = ((x + 0.5) / w) * 2 - 1;
        const across = (1 - u * u) * (1 - u * u);
        const at = (y * w + x) * 4;
        data[at] = 255;
        data[at + 1] = 244;
        data[at + 2] = 226;
        data[at + 3] = Math.round(255 * 0.5 * fade * wisp * across);
      }
    }
    g.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(sheet);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapT = THREE.RepeatWrapping;
  plumeTex = tex;
  return tex;
}
