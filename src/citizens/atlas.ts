/**
 * Shirt atlas: one canvas, 4x4 cells. Cells 0..10 are seeded LOUD shirts, 11..15 are uniforms.
 * Torso instances pick a cell through an instanced `instUv` attribute (see materials.ts).
 */
import * as THREE from 'three';
import type { Rng } from '../lib/rng';

export const CELL = { COP: 11, HIVIS: 12, STRIPE: 13, WHITE: 14, MAIL: 15 } as const;
export const LOUD_CELLS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const N = 4;
const S = 128;

const PALETTES: [string, string, string][] = [
  ['#e8590c', '#fff3bf', '#2b8a3e'], ['#1c7ed6', '#ffd43b', '#f03e3e'], ['#fcc419', '#c2255c', '#212529'],
  ['#2f9e44', '#ffe066', '#d6336c'], ['#f783ac', '#1864ab', '#ffffff'], ['#7048e8', '#fab005', '#ffffff'],
  ['#099268', '#fff5f5', '#e8590c'], ['#d9480f', '#ffec99', '#087f5b'], ['#e03131', '#ffffff', '#1971c2'],
  ['#15aabf', '#ff922b', '#862e9c'], ['#fab005', '#1864ab', '#e03131'], ['#a61e4d', '#ffe8cc', '#0b7285'],
];

type Draw = (c: CanvasRenderingContext2D, p: [string, string, string], rng: Rng) => void;

const PATTERNS: Draw[] = [
  // hawaiian flowers
  (c, p, rng) => {
    for (let i = 0; i < 9; i++) {
      const x = rng.range(8, S - 8), y = rng.range(8, S - 8), r = rng.range(8, 14);
      c.fillStyle = p[1];
      for (let k = 0; k < 5; k++) { c.beginPath(); c.arc(x + Math.cos(k * 1.26) * r * 0.7, y + Math.sin(k * 1.26) * r * 0.7, r * 0.5, 0, 7); c.fill(); }
      c.fillStyle = p[2]; c.beginPath(); c.arc(x, y, r * 0.35, 0, 7); c.fill();
    }
  },
  // stripes
  (c, p) => { c.fillStyle = p[1]; for (let x = 0; x < S; x += 22) c.fillRect(x, 0, 11, S); c.fillStyle = p[2]; for (let x = 11; x < S; x += 44) c.fillRect(x, 0, 4, S); },
  // polka dots
  (c, p) => { for (let y = 10; y < S; y += 26) for (let x = ((y / 26) % 2) * 13 + 8; x < S; x += 26) { c.fillStyle = p[1]; c.beginPath(); c.arc(x, y, 8, 0, 7); c.fill(); c.fillStyle = p[2]; c.beginPath(); c.arc(x, y, 3, 0, 7); c.fill(); } },
  // plaid
  (c, p) => { c.globalAlpha = 0.7; c.fillStyle = p[1]; for (let i = 0; i < S; i += 32) { c.fillRect(i, 0, 14, S); c.fillRect(0, i, S, 14); } c.globalAlpha = 0.8; c.fillStyle = p[2]; for (let i = 8; i < S; i += 32) { c.fillRect(i, 0, 4, S); c.fillRect(0, i, S, 4); } c.globalAlpha = 1; },
  // zigzag
  (c, p) => { c.lineWidth = 7; for (let y = 8; y < S; y += 24) { c.strokeStyle = y % 48 ? p[1] : p[2]; c.beginPath(); for (let x = 0; x <= S; x += 16) c.lineTo(x, y + ((x / 16) % 2 ? 10 : 0)); c.stroke(); } },
  // checks
  (c, p) => { for (let y = 0; y < S; y += 21) for (let x = 0; x < S; x += 21) if (((x + y) / 21) % 2 === 0) { c.fillStyle = p[1]; c.fillRect(x, y, 21, 21); } c.fillStyle = p[2]; c.fillRect(0, 60, S, 8); },
  // sunset sunburst
  (c, p) => { c.translate(S / 2, S * 0.7); for (let i = 0; i < 14; i++) { c.rotate(Math.PI / 7); c.fillStyle = i % 2 ? p[1] : p[2]; c.beginPath(); c.moveTo(0, 0); c.lineTo(-18, -110); c.lineTo(18, -110); c.fill(); } c.setTransform(1, 0, 0, 1, 0, 0); },
  // diagonal
  (c, p) => { c.lineWidth = 9; c.strokeStyle = p[1]; for (let i = -S; i < S * 2; i += 28) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + S, S); c.stroke(); } c.strokeStyle = p[2]; c.lineWidth = 3; for (let i = -S + 14; i < S * 2; i += 56) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + S, S); c.stroke(); } },
  // coffee cups (it is a coffee city)
  (c, p) => { for (let y = 16; y < S; y += 40) for (let x = ((y / 40) % 2) * 20 + 14; x < S; x += 40) { c.fillStyle = p[1]; c.fillRect(x - 9, y - 7, 16, 14); c.fillRect(x + 6, y - 4, 6, 7); c.fillStyle = p[2]; c.fillRect(x - 7, y - 5, 12, 4); } },
  // confetti
  (c, p, rng) => { for (let i = 0; i < 40; i++) { c.fillStyle = i % 2 ? p[1] : p[2]; c.save(); c.translate(rng.range(0, S), rng.range(0, S)); c.rotate(rng.range(0, 3)); c.fillRect(-5, -2, 10, 4); c.restore(); } },
  // big stars
  (c, p) => { for (let y = 20; y < S; y += 44) for (let x = ((y / 44) % 2) * 22 + 20; x < S; x += 44) { c.fillStyle = p[1]; c.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? 6 : 15; c.lineTo(x + Math.cos(k * 0.628 - 1.57) * r, y + Math.sin(k * 0.628 - 1.57) * r); } c.fill(); } },
];

export interface Atlas { texture: THREE.CanvasTexture; main: THREE.Color[] }

export function makeAtlas(rng: Rng): Atlas {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S * N;
  const c = canvas.getContext('2d')!;
  const main: THREE.Color[] = [];
  const cell = (i: number, f: (cx: CanvasRenderingContext2D) => void, m: string) => {
    c.save();
    c.translate((i % N) * S, Math.floor(i / N) * S);
    c.beginPath(); c.rect(0, 0, S, S); c.clip();
    f(c);
    c.restore();
    main[i] = new THREE.Color(m);
  };
  const pal = [...PALETTES].sort(() => rng.next() - 0.5);
  LOUD_CELLS.forEach((i) => {
    const p = pal[i % pal.length];
    cell(i, (cx) => { cx.fillStyle = p[0]; cx.fillRect(0, 0, S, S); PATTERNS[i % PATTERNS.length](cx, p, rng); }, p[0]);
  });
  cell(CELL.COP, (cx) => { cx.fillStyle = '#233a6b'; cx.fillRect(0, 0, S, S); cx.fillStyle = '#2e4a86'; for (let y = 0; y < S; y += 16) cx.fillRect(0, y, S, 3); }, '#233a6b');
  cell(CELL.HIVIS, (cx) => { cx.fillStyle = '#ff7a00'; cx.fillRect(0, 0, S, S); cx.fillStyle = '#f1f3f5'; cx.fillRect(0, 34, S, 14); cx.fillRect(0, 84, S, 14); cx.fillStyle = '#ffd43b'; cx.fillRect(0, 48, S, 4); cx.fillRect(0, 98, S, 4); }, '#ff7a00');
  cell(CELL.STRIPE, (cx) => { cx.fillStyle = '#f8f9fa'; cx.fillRect(0, 0, S, S); cx.fillStyle = '#16161a'; for (let y = 0; y < S; y += 24) cx.fillRect(0, y, S, 12); }, '#e9ecef');
  cell(CELL.WHITE, (cx) => { cx.fillStyle = '#f4f1ea'; cx.fillRect(0, 0, S, S); cx.fillStyle = '#d8d3c8'; cx.fillRect(S / 2 - 2, 0, 4, S); for (let y = 22; y < S; y += 30) { cx.fillRect(S / 2 - 12, y, 6, 6); cx.fillRect(S / 2 + 6, y, 6, 6); } }, '#f4f1ea');
  cell(CELL.MAIL, (cx) => { cx.fillStyle = '#5c7cae'; cx.fillRect(0, 0, S, S); cx.fillStyle = '#f1c40f'; cx.fillRect(0, 56, S, 6); }, '#5c7cae');

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  return { texture, main };
}

/** UV scale/offset helper: a cell is [cx/4 + pad, cy/4 + pad] with a 0.23 span. */
export function cellOffset(i: number): [number, number] {
  return [(i % N) / N + 0.01, 1 - (Math.floor(i / N) + 1) / N + 0.01];
}
export const CELL_SPAN = 0.23;
