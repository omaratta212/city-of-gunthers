/**
 * A readout for the person building the game, and only when the URL asks for
 * it: `?perf`. It says what this module costs on the CPU, what it submits to
 * the GPU, and how long the whole frame takes — without touching the console,
 * which stays clean for real errors.
 */
import type * as THREE from 'three';
import type { WebGLRenderer } from 'three';

/** the readout settles over this many frames before it says anything */
const SETTLE = 120;
/** a frame that took this long dropped one somewhere */
const LATE = 20;

export class Perf {
  private readonly box: HTMLElement;
  private readonly calls: number;
  private readonly shadowCalls: number;
  private readonly triangles: number;
  private readonly renderer: WebGLRenderer;
  private readonly hint: string;
  private started = 0;
  private spent = 0;
  private gaps = 0;
  private worst = 0;
  private frames = 0;
  private late = 0;
  private prev = 0;
  private since = 0;
  private where = 'x … z …';
  private around = '';
  private scene = 'scene … calls · … tris';

  constructor(renderer: WebGLRenderer, ui: HTMLElement, roots: ReadonlyArray<THREE.Object3D>, hint = '') {
    const counted = count(roots);
    this.calls = counted.calls;
    this.shadowCalls = counted.shadows;
    this.triangles = counted.triangles;
    this.renderer = renderer;
    this.hint = hint;
    this.box = document.createElement('p');
    this.box.className = 'cog-perf';
    this.box.style.cssText =
      'position:absolute;left:12px;bottom:12px;margin:0;padding:4px 8px;font:12px/1.4 ui-monospace,Menlo,monospace;' +
      'color:#f4ecdc;background:rgba(20,30,25,0.78);border-radius:6px;white-space:pre;pointer-events:none';
    this.box.textContent = `game … ms\ndraws ${this.calls} · tris ${this.triangles.toLocaleString('en-US')}`;
    ui.append(this.box);
  }

  start(): void {
    this.started = performance.now();
  }

  /** Where things stand this frame: the player, the camera behind them, and what is nearest. */
  at(px: number, pz: number, heading: number, cam: number, dbg: string, near: string, mug: string): void {
    this.where = `x ${px.toFixed(1)} z ${pz.toFixed(1)} → ${heading.toFixed(2)} · cam ${cam.toFixed(2)}`;
    this.around = `${dbg}\n${near} · ${mug}`;
  }

  end(): void {
    const now = performance.now();
    const ms = now - this.started;
    this.spent += ms;
    if (ms > this.worst) this.worst = ms;
    if (this.frames > 0) {
      const gap = now - this.prev;
      this.gaps += gap;
      if (gap > LATE) this.late++;
    }
    this.prev = now;
    this.frames++;
    // four times a second, and only once there is a fair sample
    if (this.frames >= SETTLE && now - this.since > 250) {
      const gap = this.gaps / (this.frames - 1);
      // main.ts draws after update(), so the renderer is still holding last frame's numbers
      const drawn = this.renderer.info.render;
      this.scene = `scene ${drawn.calls} calls · ${drawn.triangles.toLocaleString('en-US')} tris`;
      this.box.textContent =
        `game ${(this.spent / this.frames).toFixed(2)} ms · worst ${this.worst.toFixed(2)}\n` +
        `frame ${gap.toFixed(1)} ms · late ${this.late}\n` +
        `game draws ${this.calls} + ${this.shadowCalls} shadow · tris ${this.triangles.toLocaleString('en-US')}\n` +
        `${this.scene}\n` +
        `${this.where}\n${this.around}${this.hint ? `\n${this.hint}` : ''}`;
      this.since = now;
    }
  }
}

interface Tally {
  calls: number;
  shadows: number;
  triangles: number;
}

/** What the roots submit for one frame of everything visible: a mesh is a draw, its shadow another. */
function count(roots: ReadonlyArray<THREE.Object3D>): Tally {
  const out: Tally = { calls: 0, shadows: 0, triangles: 0 };
  const seen = new Set<THREE.BufferGeometry>();
  for (const root of roots) {
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!(mesh as { isMesh?: boolean }).isMesh) return;
      out.calls += 1;
      if (mesh.castShadow) out.shadows += 1;
      const g = mesh.geometry;
      if (seen.has(g)) return;
      seen.add(g);
      const n = g.index ? g.index.count : (g.getAttribute('position')?.count ?? 0);
      const copies = (mesh as unknown as { isInstancedMesh?: boolean; count?: number }).isInstancedMesh ? (mesh as unknown as { count: number }).count : 1;
      out.triangles += ((n / 3) * copies) | 0;
    });
  }
  return out;
}
