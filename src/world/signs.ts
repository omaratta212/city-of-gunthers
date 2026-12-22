/**
 * Sign atlases, drawn on <canvas>. Two 2048² atlases (day) with half-size
 * emissive twins (what glows at night), so every café frontage, blade sign,
 * street blade and plaque in the city is two draw calls.
 *
 *   atlas A: 48 fascia boards (512×128, 4 per row) + 48 window letterings
 *            (256×64, 8 per row from y=1536) + a white patch
 *   atlas B: 16 blade signs (128×384) + 7 square tiles (256×256) + street
 *            blades (768×96) + a white patch
 */
import * as THREE from 'three';
import { BLADES, CAFE_NAMES } from './names';

/** [u0, v0, u1, v1] inside an atlas. */
export type Tile = [number, number, number, number];
const S_KEYS = ['reserved', 'plaque', 'news', 'taxi', 'deadEnd', 'menu', 'logo'] as const;
type SKey = (typeof S_KEYS)[number];
export interface Tiles {
  fascia: Tile[];
  lettering: Tile[];
  blade: Tile[];
  whiteA: Tile;
  whiteB: Tile;
  street: Record<string, Tile>;
  s: Record<SKey, Tile>;
}
export interface SignKit {
  tiles: Tiles;
  matA: THREE.MeshLambertMaterial;
  matB: THREE.MeshLambertMaterial;
}

const BOARD = ['#0f2a1e', '#16120e', '#efe4cc', '#17403a'];
const INK = ['#e3b959', '#f3e9d2', '#1d5a3f', '#2fb9b0'];
const GLOW = ['#ffd98a', '#fff3d6', '#2bff9a', '#fffbe6'];
const FONT = [
  '700 $px Georgia, "Times New Roman", serif',
  'italic 700 $px "Snell Roundhand", "Brush Script MT", "Apple Chancery", cursive',
  '800 $px Futura, "Avenir Next", "Century Gothic", "Helvetica Neue", sans-serif',
  '700 $px "Copperplate", "Trajan Pro", Georgia, serif',
];
const SANS = '800 $px Futura, "Avenir Next", "Century Gothic", "Helvetica Neue", sans-serif';
const SERIF = '700 $px Georgia, "Times New Roman", serif';

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (!g) throw new Error('canvas 2d unavailable');
  return [c, g];
}

function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** The swoosh. Thick at the lower left, tapering to a tip at the upper right. */
export function swoosh(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, colour: string, blur = 0): void {
  g.save();
  g.fillStyle = colour;
  if (blur) {
    g.shadowColor = colour;
    g.shadowBlur = blur;
  }
  g.beginPath();
  g.moveTo(x, y + h);
  g.bezierCurveTo(x + w * 0.05, y + h * 0.35, x + w * 0.45, y - h * 0.1, x + w, y + h * 0.05);
  g.bezierCurveTo(x + w * 0.6, y + h * 0.25, x + w * 0.5, y + h * 0.6, x + w * 0.32, y + h);
  g.closePath();
  g.fill();
  g.restore();
}

/** Draws `s` as large as fits in `maxW`. Returns the font size it ended up at. */
function text(g: CanvasRenderingContext2D, s: string, x: number, y: number, font: string, px: number, colour: string, maxW: number, blur = 0): number {
  for (;;) {
    g.font = font.replace('$', String(px));
    if (g.measureText(s).width <= maxW || px <= 9) break;
    px = Math.floor(px * 0.94);
  }
  g.fillStyle = colour;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (blur) {
    g.shadowColor = colour;
    g.shadowBlur = blur;
  }
  g.fillText(s, x, y);
  g.shadowBlur = 0;
  return px;
}

/** Long names go on two lines — the parenthetical drops below. */
function splitName(name: string): string[] {
  if (name.length <= 17) return [name];
  const p = name.indexOf(' (');
  if (p > 0) return [name.slice(0, p), name.slice(p + 1)];
  let best = -1;
  let err = 1e9;
  for (let i = 0; i < name.length; i++) {
    if (name[i] !== ' ') continue;
    const e = Math.abs(i - name.length / 2);
    if (e < err) {
      err = e;
      best = i;
    }
  }
  return best > 0 ? [name.slice(0, best), name.slice(best + 1)] : [name];
}

function fascia(g: CanvasRenderingContext2D, x: number, y: number, i: number, glow: boolean): void {
  const [name, st] = CAFE_NAMES[i];
  const ink = glow ? GLOW[st] : INK[st];
  if (glow) {
    g.fillStyle = '#000';
    g.fillRect(x, y, 512, 128);
  } else {
    rr(g, x + 2, y + 2, 508, 124, 8);
    g.fillStyle = BOARD[st];
    g.fill();
    g.strokeStyle = ink;
    g.lineWidth = 2;
    rr(g, x + 10, y + 10, 492, 108, 5);
    g.stroke();
  }
  swoosh(g, x + 22, y + 40, 34, 48, glow ? '#fffbe6' : '#f7ecc4', glow ? 14 : 0);
  const lines = splitName(name);
  if (lines.length === 1) text(g, name, x + 292, y + 66, FONT[st], 70, ink, 400, glow ? 16 : 0);
  else {
    text(g, lines[0], x + 292, y + 42, FONT[st], 60, ink, 400, glow ? 14 : 0);
    text(g, lines[1], x + 292, y + 95, FONT[st], 44, ink, 400, glow ? 12 : 0);
  }
}

function lettering(g: CanvasRenderingContext2D, x: number, y: number, i: number, glow: boolean): void {
  const short = CAFE_NAMES[i][0].replace(/\s*\(.*\)$/, '');
  g.save();
  if (!glow) {
    g.shadowColor = 'rgba(20,30,20,0.9)';
    g.shadowOffsetX = 1;
    g.shadowOffsetY = 1;
  }
  text(g, short, x + 128, y + 33, FONT[1], 40, glow ? '#ffe9a8' : '#d9a93f', 236, glow ? 8 : 0);
  g.restore();
}

function blade(g: CanvasRenderingContext2D, x: number, y: number, i: number, glow: boolean): void {
  const ink = glow ? '#fff6d8' : '#2fb9b0';
  const blur = glow ? 14 : 0;
  if (glow) {
    g.fillStyle = '#000';
    g.fillRect(x, y, 128, 384);
  } else {
    g.fillStyle = '#10281d';
    g.fillRect(x, y, 128, 384);
    g.strokeStyle = ink;
    g.lineWidth = 4;
    rr(g, x + 8, y + 8, 112, 368, 6);
    g.stroke();
  }
  const cx = x + 64;
  const cy = y + 78;
  g.save();
  g.strokeStyle = ink;
  g.lineWidth = 4;
  g.lineCap = 'round';
  g.shadowColor = ink;
  g.shadowBlur = blur;
  for (const dx of [-13, 0, 13]) {
    g.beginPath();
    g.moveTo(cx + dx, cy - 20);
    g.bezierCurveTo(cx + dx + 7, cy - 30, cx + dx - 7, cy - 40, cx + dx, cy - 50);
    g.stroke();
  }
  g.fillStyle = ink;
  rr(g, cx - 25, cy - 12, 44, 32, 6);
  g.fill();
  g.lineWidth = 6;
  g.beginPath();
  g.arc(cx + 23, cy + 2, 11, -1.2, 1.2);
  g.stroke();
  g.fillRect(cx - 33, cy + 24, 64, 5);
  g.restore();
  g.save();
  g.translate(cx, y + 238);
  g.rotate(-Math.PI / 2);
  text(g, BLADES[i], 0, 0, SANS, 62, ink, 230, blur);
  g.restore();
}

function street(g: CanvasRenderingContext2D, x: number, y: number, name: string, glow: boolean): void {
  g.fillStyle = glow ? '#000' : '#1a6b3c';
  rr(g, x, y, 768, 96, 6);
  g.fill();
  if (!glow) {
    g.strokeStyle = '#fff';
    g.lineWidth = 3;
    rr(g, x + 5, y + 5, 758, 86, 4);
    g.stroke();
  }
  text(g, name.toUpperCase(), x + 384, y + 50, SANS, 58, '#fff', 720);
}

/** A very small Gunther: two dots, a flat mouth, the swoosh. */
function tinyGunther(g: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  g.fillStyle = '#e9c9a0';
  rr(g, x, y, s, s * 1.15, s * 0.3);
  g.fill();
  g.fillStyle = '#2a2420';
  g.beginPath();
  g.arc(x + s * 0.34, y + s * 0.62, s * 0.055, 0, 7);
  g.arc(x + s * 0.66, y + s * 0.62, s * 0.055, 0, 7);
  g.fill();
  g.fillRect(x + s * 0.38, y + s * 0.86, s * 0.24, s * 0.045);
  swoosh(g, x + s * 0.1, y - s * 0.02, s * 0.8, s * 0.3, '#f7ecc4');
}

function square(g: CanvasRenderingContext2D, x: number, y: number, k: SKey, glow: boolean): void {
  if (glow) {
    g.fillStyle = '#000';
    g.fillRect(x, y, 256, 256);
  }
  switch (k) {
    case 'reserved':
      if (glow) break;
      g.fillStyle = '#efe4cc';
      g.fillRect(x, y, 256, 256);
      g.strokeStyle = '#1d5a3f';
      g.lineWidth = 3;
      g.strokeRect(x + 12, y + 12, 232, 232);
      text(g, 'RESERVED', x + 128, y + 118, SERIF, 52, '#1d5a3f', 210);
      swoosh(g, x + 108, y + 160, 40, 40, '#c9a24a');
      break;
    case 'plaque':
      if (glow) break;
      g.fillStyle = '#3b2f1e';
      g.fillRect(x, y, 256, 256);
      g.strokeStyle = '#d9a93f';
      g.lineWidth = 4;
      g.strokeRect(x + 14, y + 14, 228, 228);
      text(g, 'GUNTHER', x + 128, y + 84, FONT[3], 56, '#e3b959', 210);
      text(g, 'BARISTA · MAYOR', x + 128, y + 136, FONT[3], 24, '#e3b959', 210);
      text(g, 'HE KEPT THE KETTLE ON', x + 128, y + 176, FONT[3], 24, '#e3b959', 210);
      break;
    case 'news':
      if (glow) break;
      g.fillStyle = '#f4f0e6';
      g.fillRect(x, y, 256, 256);
      text(g, 'THE DAILY GUNTHER', x + 128, y + 26, SERIF, 30, '#1a1714', 236);
      g.fillStyle = '#1a1714';
      g.fillRect(x + 14, y + 46, 228, 3);
      text(g, 'LOCAL MAN', x + 128, y + 82, SANS, 48, '#1a1714', 236);
      text(g, 'STILL GUNTHER', x + 128, y + 128, SANS, 48, '#1a1714', 236);
      g.fillStyle = '#9a948a';
      g.fillRect(x + 14, y + 158, 104, 84);
      tinyGunther(g, x + 40, y + 170, 52);
      g.fillStyle = '#5a554e';
      for (let i = 0; i < 5; i++) g.fillRect(x + 130, y + 166 + i * 15, 106 - (i % 3) * 22, 5);
      text(g, 'Coffee still popular · Decaf still rumoured · Page 4', x + 128, y + 247, SANS, 13, '#5a554e', 236);
      break;
    case 'taxi':
      g.fillStyle = glow ? '#000' : '#f2c21b';
      g.fillRect(x, y, 256, 256);
      if (!glow) {
        g.strokeStyle = '#1a1714';
        g.lineWidth = 8;
        g.strokeRect(x + 8, y + 8, 240, 240);
      }
      text(g, 'TAXI', x + 128, y + 104, SANS, 128, glow ? '#fff3a8' : '#1a1714', 216, glow ? 18 : 0);
      text(g, 'STAND', x + 128, y + 192, SANS, 52, glow ? '#fff3a8' : '#1a1714', 200, glow ? 12 : 0);
      swoosh(g, x + 182, y + 206, 44, 34, glow ? '#fff3a8' : '#1a1714');
      break;
    case 'deadEnd':
      if (glow) break;
      g.fillStyle = '#f2c21b';
      g.fillRect(x, y, 256, 256);
      g.fillStyle = '#1a1714';
      g.fillRect(x + 6, y + 6, 244, 244);
      g.fillStyle = '#f2c21b';
      g.fillRect(x + 14, y + 14, 228, 228);
      text(g, 'DEAD', x + 128, y + 104, SANS, 84, '#1a1714', 200);
      text(g, 'END', x + 128, y + 176, SANS, 84, '#1a1714', 200);
      swoosh(g, x + 104, y + 196, 48, 34, '#1a1714');
      break;
    case 'menu':
      if (!glow) {
        g.fillStyle = '#16120e';
        g.fillRect(x, y, 256, 256);
      }
      text(g, 'MENU', x + 128, y + 46, FONT[1], 64, glow ? '#fff3d6' : '#f3e9d2', 200, glow ? 10 : 0);
      for (const [i, l] of ['Coffee ........ 3', 'Big coffee .... 4', 'Decaf ........ no'].entries()) {
        text(g, l, x + 128, y + 112 + i * 44, '400 $px Futura, "Avenir Next", "Helvetica Neue", sans-serif', 28, glow ? '#ffe9c8' : '#e9dcc0', 228, glow ? 8 : 0);
      }
      break;
    case 'logo':
      if (glow) break;
      swoosh(g, x + 40, y + 48, 176, 150, '#f7ecc4');
      break;
  }
}

function atlas(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = 8;
  return t;
}

/** `streets` = every street name a blade will carry. */
export function buildSigns(streets: string[]): SignKit {
  const N = CAFE_NAMES.length;
  const [ca, ga] = canvas(2048, 2048);
  const [cb, gb] = canvas(2048, 2048);
  const [ea, ha] = canvas(1024, 1024);
  const [eb, hb] = canvas(1024, 1024);
  for (const h of [ha, hb]) {
    h.scale(0.5, 0.5);
    h.fillStyle = '#000';
    h.fillRect(0, 0, 2048, 2048);
  }
  const tiles: Tiles = { fascia: [], lettering: [], blade: [], whiteA: [0, 0, 0, 0], whiteB: [0, 0, 0, 0], street: {}, s: {} as Record<SKey, Tile> };
  const uvA = (x: number, y: number, w: number, h: number): Tile => [x / 2048, 1 - (y + h) / 2048, (x + w) / 2048, 1 - y / 2048];
  const uvB = uvA;

  for (let i = 0; i < N; i++) {
    const fx = (i % 4) * 512;
    const fy = Math.floor(i / 4) * 128;
    fascia(ga, fx, fy, i, false);
    fascia(ha, fx, fy, i, true);
    tiles.fascia.push(uvA(fx + 2, fy + 2, 508, 124));
    const lx = (i % 8) * 256;
    const ly = 1536 + Math.floor(i / 8) * 64;
    lettering(ga, lx, ly, i, false);
    lettering(ha, lx, ly, i, true);
    tiles.lettering.push(uvA(lx, ly, 256, 64));
  }
  ga.fillStyle = '#fff';
  ga.fillRect(0, 1920, 32, 32);
  tiles.whiteA = uvA(2, 1922, 28, 28);

  BLADES.forEach((_, i) => {
    const x = i * 128;
    blade(gb, x, 0, i, false);
    blade(hb, x, 0, i, true);
    tiles.blade.push(uvB(x + 2, 2, 124, 380));
  });
  S_KEYS.forEach((k, i) => {
    const x = (i % 8) * 256;
    const y = 384 + Math.floor(i / 8) * 256;
    square(gb, x, y, k, false);
    square(hb, x, y, k, true);
    tiles.s[k] = uvB(x + 1, y + 1, 254, 254);
  });
  [...new Set(streets)].slice(0, 24).forEach((name, i) => {
    const x = (i % 2) * 1024;
    const y = 896 + Math.floor(i / 2) * 96;
    street(gb, x, y, name, false);
    street(hb, x, y, name, true);
    tiles.street[name] = uvB(x + 1, y + 1, 766, 94);
  });
  gb.fillStyle = '#fff';
  gb.fillRect(2000, 2000, 32, 32);
  tiles.whiteB = uvB(2002, 2002, 28, 28);

  const mk = (map: THREE.Texture, emissiveMap: THREE.Texture): THREE.MeshLambertMaterial =>
    new THREE.MeshLambertMaterial({
      map,
      emissiveMap,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0,
      vertexColors: true,
      flatShading: true,
      alphaTest: 0.5,
    });
  return { tiles, matA: mk(atlas(ca), atlas(ea)), matB: mk(atlas(cb), atlas(eb)) };
}
