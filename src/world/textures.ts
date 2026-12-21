/**
 * Procedural textures — drawn on a <canvas>, no image files. The tiling maps
 * are near-white on purpose: the mesh's vertex colour is the tint.
 */
import * as THREE from 'three';
import { createRng } from '../lib/rng';

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (!g) throw new Error('canvas 2d unavailable');
  return [c, g];
}

function finish(c: HTMLCanvasElement, repeat: boolean): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.anisotropy = 8;
  return t;
}

/** 2 m × 2 m of running-bond brick. */
export function brickTexture(): THREE.CanvasTexture {
  const S = 512;
  const [c, g] = canvas(S, S);
  const rnd = createRng(1994);
  g.fillStyle = '#b9b1a8';
  g.fillRect(0, 0, S, S);
  const rows = 20;
  const rh = S / rows;
  const bw = S / 8;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * bw * 0.5;
    for (let i = -1; i < 8; i++) {
      const k = 236 + Math.floor(rnd.next() * 19);
      g.fillStyle = `rgb(${k},${Math.round(k * 0.985)},${Math.round(k * 0.96)})`;
      g.fillRect(i * bw + off + 1.2, r * rh + 1.2, bw - 2.4, rh - 2.4);
    }
  }
  return finish(c, true);
}

/** 4 m × 4 m of asphalt. */
export function asphaltTexture(): THREE.CanvasTexture {
  const S = 256;
  const [c, g] = canvas(S, S);
  const rnd = createRng(7);
  g.fillStyle = '#3d3e43';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600; i++) {
    const k = 44 + Math.floor(rnd.next() * 30);
    g.fillStyle = `rgb(${k},${k},${k + 4})`;
    g.fillRect(rnd.next() * S, rnd.next() * S, 1.5, 1.5);
  }
  return finish(c, true);
}

/** 3 m × 3 m: four paving slabs. */
export function pavingTexture(): THREE.CanvasTexture {
  const S = 256;
  const [c, g] = canvas(S, S);
  const rnd = createRng(42);
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < 2; i++) {
      const k = 226 + Math.floor(rnd.next() * 14);
      g.fillStyle = `rgb(${k},${k - 3},${k - 9})`;
      g.fillRect(i * 128, j * 128, 128, 128);
    }
  }
  for (let i = 0; i < 1500; i++) {
    g.fillStyle = rnd.next() < 0.5 ? 'rgba(90,80,70,0.10)' : 'rgba(255,255,255,0.10)';
    g.fillRect(rnd.next() * S, rnd.next() * S, 2, 2);
  }
  g.fillStyle = '#a9a399';
  for (const p of [0, 128]) {
    g.fillRect(p, 0, 2, S);
    g.fillRect(0, p, S, 2);
  }
  return finish(c, true);
}

/** Soft white disc, for light pools and lamp halos. */
export function softDiscTexture(): THREE.CanvasTexture {
  const S = 128;
  const [c, g] = canvas(S, S);
  const grad = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  return finish(c, false);
}

/** Soft puff, for steam. */
export function puffTexture(): THREE.CanvasTexture {
  const S = 128;
  const [c, g] = canvas(S, S);
  const rnd = createRng(7);
  for (let i = 0; i < 7; i++) {
    const x = S / 2 + (rnd.next() - 0.5) * 34;
    const y = S / 2 + (rnd.next() - 0.5) * 34;
    const r = 26 + rnd.next() * 22;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(255,255,255,0.42)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, S, S);
  }
  return finish(c, false);
}

/** Light bands that scroll across the fountain. */
export function rippleTexture(): THREE.CanvasTexture {
  const S = 128;
  const [c, g] = canvas(S, S);
  g.fillStyle = '#dfe9ec';
  g.fillRect(0, 0, S, S);
  g.fillStyle = 'rgba(255,255,255,0.75)';
  for (let k = 0; k < 4; k++) {
    g.beginPath();
    const y0 = k * 32 + 6;
    for (let x = 0; x <= S; x += 4) g.lineTo(x, y0 + Math.sin((x / S) * Math.PI * 4 + k) * 4);
    for (let x = S; x >= 0; x -= 4) g.lineTo(x, y0 + 7 + Math.sin((x / S) * Math.PI * 4 + k) * 4);
    g.closePath();
    g.fill();
  }
  return finish(c, true);
}
