/**
 * A paper map of the city, top right. The buildings are drawn once; after that
 * only the little arrow moves. It shows the player and nothing else — a dot for
 * every Gunther would give away which one is worth talking to.
 */
import type { AABB2 } from '../../contracts';

/** CSS pixels, matching the stylesheet */
const SIZE = 168;
const PAD = 10;
const PAPER = '#f8f1e0';
const INK = '#2f5d46';

export class Minimap {
  readonly canvas: HTMLCanvasElement;
  private readonly sheet = document.createElement('canvas');
  private readonly g: CanvasRenderingContext2D | null;
  /** device pixels per metre */
  private readonly scale: number;
  private readonly ratio: number;
  private readonly last = { x: NaN, z: NaN, a: NaN };

  constructor(colliders: ReadonlyArray<AABB2>, halfSize: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'cog-map';
    this.ratio = Math.min(window.devicePixelRatio || 1, 2);
    const side = Math.round(SIZE * this.ratio);
    this.canvas.width = side;
    this.canvas.height = side;
    this.sheet.width = side;
    this.sheet.height = side;
    this.scale = ((SIZE - PAD * 2) / (halfSize * 2)) * this.ratio;
    this.g = this.canvas.getContext('2d');
    this.paint(colliders, halfSize);
    // the city goes up at once: the arrow only lands on it once there is a player to place
    this.draw(0, 0, 0);
  }

  /** Draw the arrow. Returns at once if it has not moved since the last time. */
  draw(x: number, z: number, heading: number): void {
    const g = this.g;
    if (!g) return;
    const px = x * this.scale;
    const pz = z * this.scale;
    // the arrow is drawn pointing up; the player's forward is (sin h, cos h) on (x, z)
    const a = Math.PI - heading;
    if (px === this.last.x && pz === this.last.z && a === this.last.a) return;
    this.last.x = px;
    this.last.z = pz;
    this.last.a = a;
    const side = this.canvas.width;
    const c = side / 2;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, side, side);
    g.drawImage(this.sheet, 0, 0);
    g.translate(c + px, c + pz);
    g.rotate(a);
    const r = this.ratio;
    g.beginPath();
    g.moveTo(0, -8 * r);
    g.lineTo(6 * r, 7 * r);
    g.lineTo(0, 4 * r);
    g.lineTo(-6 * r, 7 * r);
    g.closePath();
    g.fillStyle = '#d9772f';
    g.fill();
    g.lineWidth = 1.5 * r;
    g.lineJoin = 'round';
    g.strokeStyle = '#fff7e6';
    g.stroke();
  }

  /** Paper, the city's edge, and every solid footprint on it. Done once. */
  private paint(colliders: ReadonlyArray<AABB2>, halfSize: number): void {
    const g = this.sheet.getContext('2d');
    if (!g) return;
    const r = this.ratio;
    const side = this.sheet.width;
    const c = side / 2;
    g.fillStyle = PAPER;
    g.fillRect(0, 0, side, side);
    g.translate(c, c);
    g.scale(this.scale, this.scale);
    // a faint half-block grain, so the empty streets still read as a city plan
    g.strokeStyle = 'rgba(47, 93, 70, 0.13)';
    g.lineWidth = 0.5 / this.scale;
    const grid = 20;
    for (let k = -halfSize; k <= halfSize; k += grid) {
      g.beginPath();
      g.moveTo(k, -halfSize);
      g.lineTo(k, halfSize);
      g.moveTo(-halfSize, k);
      g.lineTo(halfSize, k);
      g.stroke();
    }
    g.fillStyle = INK;
    for (const box of colliders) {
      const w = box.maxX - box.minX;
      const d = box.maxZ - box.minZ;
      const cut = Math.min(1.2, w / 3, d / 3);
      const x = box.minX;
      const y = box.minZ;
      g.beginPath();
      g.moveTo(x + cut, y);
      g.lineTo(x + w - cut, y);
      g.quadraticCurveTo(x + w, y, x + w, y + cut);
      g.lineTo(x + w, y + d - cut);
      g.quadraticCurveTo(x + w, y + d, x + w - cut, y + d);
      g.lineTo(x + cut, y + d);
      g.quadraticCurveTo(x, y + d, x, y + d - cut);
      g.lineTo(x, y + cut);
      g.quadraticCurveTo(x, y, x + cut, y);
      g.fill();
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.strokeStyle = INK;
    g.lineWidth = 1.5 * r;
    g.setLineDash([5 * r, 4 * r]);
    g.strokeRect(PAD * r, PAD * r, side - PAD * 2 * r, side - PAD * 2 * r);
    g.setLineDash([]);
    // north
    g.fillStyle = INK;
    g.font = `700 ${11 * r}px system-ui, sans-serif`;
    g.textAlign = 'center';
    g.fillText('N', side - PAD * r, PAD * r + 12 * r);
  }
}
