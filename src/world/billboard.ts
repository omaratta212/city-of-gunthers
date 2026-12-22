/**
 * The DECAF? billboard. A rooftop board on the north side of the plaza, facing
 * south: cream board, teal frame, "DECAF?" in bulb-outlined Didot, a mug
 * with bulbs, a signature nobody will read from the street. At night
 * the bulbs and the mug come on.
 */
import * as THREE from 'three';
import { WALK_Y } from './layout';
import { IRON } from './palette';
import { F_SIDES, Geo, limb, pose, rgb, sub } from './geom';
import type { Ctx } from './ctx';

const W = 22;
const H = 9.5;
const TILT = -0.07;
const FONT = '900 $px Didot, "Bodoni 72", "Bodoni 72 Poster", "Playfair Display", Georgia, serif';

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (!g) throw new Error('canvas 2d unavailable');
  return [c, g];
}

/** A mug in outline: a body, a block handle, and the steam is left to the particles. */
function mug(g: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  g.beginPath();
  g.moveTo(cx - s * 0.9, cy - s * 0.7);
  g.lineTo(cx + s * 0.7, cy - s * 0.7);
  g.lineTo(cx + s * 0.7, cy - s * 0.35);
  g.lineTo(cx + s * 1.3, cy - s * 0.35);
  g.lineTo(cx + s * 1.3, cy + s * 0.3);
  g.lineTo(cx + s * 0.7, cy + s * 0.3);
  g.lineTo(cx + s * 0.55, cy + s * 0.9);
  g.lineTo(cx - s * 0.75, cy + s * 0.9);
  g.closePath();
}

/** A layer of bulbs everywhere, cut down to the band mask (the letter outlines). */
function bulbs(mask: HTMLCanvasElement, glow: boolean): HTMLCanvasElement {
  const [c, g] = canvas(2048, 1024);
  g.fillStyle = glow ? '#fff6d0' : '#ffe9a6';
  g.strokeStyle = '#7a5a1a';
  g.lineWidth = 2;
  if (glow) {
    g.shadowColor = '#ffcc66';
    g.shadowBlur = 16;
  }
  for (let y = 8, row = 0; y < 1024; y += 27, row++) {
    for (let x = 8 + (row % 2) * 13; x < 2048; x += 27) {
      g.beginPath();
      g.arc(x, y, 8.5, 0, 7);
      g.fill();
      if (!glow) g.stroke();
    }
  }
  g.shadowBlur = 0;
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(mask, 0, 0);
  return c;
}

function billboardArt(): { map: THREE.CanvasTexture; glow: THREE.CanvasTexture } {
  const [mc, mg] = canvas(2048, 1024); // band mask
  const [dc, dg] = canvas(2048, 1024); // day
  const [nc, ng] = canvas(2048, 1024); // night
  for (const g of [mg, dg, ng]) {
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
  }
  let px = 700;
  for (;;) {
    mg.font = FONT.replace('$', String(px));
    if (mg.measureText('DECAF?').width <= 1380 || px < 60) break;
    px = Math.floor(px * 0.95);
  }
  const font = FONT.replace('$', String(px));

  // mask: a band along the outline of the letters and of the heart
  mg.fillStyle = mg.strokeStyle = '#fff';
  mg.lineWidth = 28;
  mg.font = font;
  mg.fillText('DECAF?', 760, 540);
  mg.strokeText('DECAF?', 760, 540);
  mug(mg, 1725, 520, 225);
  mg.fill();
  mg.stroke();

  const perimeter = (g: CanvasRenderingContext2D): void => {
    for (let x = 62; x <= 1986; x += 36) {
      for (const y of [62, 962]) {
        g.beginPath();
        g.arc(x, y, 9, 0, 7);
        g.fill();
        if (!g.shadowBlur) g.stroke();
      }
    }
    for (let y = 98; y <= 926; y += 36) {
      for (const x of [62, 1986]) {
        g.beginPath();
        g.arc(x, y, 9, 0, 7);
        g.fill();
        if (!g.shadowBlur) g.stroke();
      }
    }
  };

  // day: cream board, red frame, red letters, bulbs everywhere
  dg.fillStyle = '#f4e8cf';
  dg.fillRect(0, 0, 2048, 1024);
  dg.strokeStyle = '#17757a';
  dg.lineWidth = 20;
  dg.strokeRect(104, 104, 1840, 816);
  dg.fillStyle = '#17757a';
  dg.font = font;
  dg.fillText('DECAF?', 760, 540);
  mug(dg, 1725, 520, 225);
  dg.fill();
  dg.fillStyle = '#ffe9a6';
  dg.strokeStyle = '#7a5a1a';
  dg.lineWidth = 2;
  perimeter(dg);
  dg.drawImage(bulbs(mc, false), 0, 0);
  dg.fillStyle = '#6b5a44';
  dg.font = 'italic 700 54px "Snell Roundhand", "Brush Script MT", cursive';
  dg.fillText('— O.', 1880, 900);

  // night: only what glows
  ng.fillStyle = '#000';
  ng.fillRect(0, 0, 2048, 1024);
  ng.shadowColor = '#4be0d6';
  ng.shadowBlur = 40;
  ng.fillStyle = 'rgba(75,224,214,0.34)';
  ng.font = font;
  ng.fillText('DECAF?', 760, 540);
  mug(ng, 1725, 520, 225);
  ng.fill();
  ng.shadowBlur = 0;
  ng.drawImage(bulbs(mc, true), 0, 0);
  ng.save();
  ng.shadowColor = '#ffcc66';
  ng.shadowBlur = 16;
  ng.fillStyle = '#fff6d0';
  perimeter(ng);
  ng.restore();

  const tex = (c: HTMLCanvasElement): THREE.CanvasTexture => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  return { map: tex(dc), glow: tex(nc) };
}

/** Builds the structure into `plain`; returns the lit panel (its own material). */
export function buildBillboard(c: Ctx): THREE.Mesh {
  const { x, z, base } = c.city.bill;
  const g = c.g.plain;
  const iron = rgb(IRON);
  const dark = rgb(0x17181b);
  const y0 = base + 4.4;
  for (const px of [-8.6, -3.2, 3.2, 8.6]) g.box(x + px - 0.22, base, z - 0.28, x + px + 0.22, y0 + H * 0.6, z + 0.28, iron);
  for (const px of [-8.6, 8.6]) limb(g, x + px, base + 0.3, z - 4.5, x + px, y0 + H * 0.82, z - 0.5, 0.17, 0.15, iron, 6);

  const panel = new Geo();
  sub(g, pose(x, y0 + H / 2, z, TILT), () => {
    g.box(-W / 2, -H / 2, -0.45, W / 2, H / 2, 0, dark, { faces: F_SIDES & ~1 });
    g.box(-W / 2 - 0.2, -H / 2 - 0.2, -0.5, W / 2 + 0.2, -H / 2, 0.14, dark);
    g.box(-W / 2 - 0.2, H / 2, -0.5, W / 2 + 0.2, H / 2 + 0.2, 0.14, dark);
    g.box(-W / 2 - 0.2, -H / 2, -0.5, -W / 2, H / 2, 0.14, dark);
    g.box(W / 2, -H / 2, -0.5, W / 2 + 0.2, H / 2, 0.14, dark);
    // catwalk and rail
    g.box(-W / 2, -H / 2 - 0.55, 0, W / 2, -H / 2 - 0.42, 1, iron);
    g.box(-W / 2, -H / 2, 0.95, W / 2, -H / 2 + 0.06, 1, iron);
    for (let i = 0; i <= 8; i++) {
      const px = -W / 2 + (W * i) / 8;
      g.box(px - 0.03, -H / 2 - 0.42, 0.95, px + 0.03, -H / 2 + 0.06, 1, iron);
    }
    // floodlights along the bottom edge
    for (const px of [-8, -2.7, 2.7, 8]) sub(g, pose(px, -H / 2 - 0.22, 0.8, 0.9), () => g.addGeometry(new THREE.CylinderGeometry(0.34, 0.2, 0.45, 8), dark));
  });
  sub(panel, pose(x, y0 + H / 2, z, TILT), () => panel.plate(-W / 2, -H / 2, W / 2, H / 2, 0.002, [0, 0, 1, 1]));
  const art = billboardArt();
  const mat = new THREE.MeshLambertMaterial({ map: art.map, emissiveMap: art.glow, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0 });
  const mesh = new THREE.Mesh(panel.build(), mat);
  mesh.castShadow = true;
  mesh.name = 'billboard';
  c.pois.push({ id: 'billboard', kind: 'billboard', name: 'The DECAF? Billboard', position: new THREE.Vector3(x, WALK_Y, z + 5.4), radius: 18 });
  return mesh;
}
