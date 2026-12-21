/**
 * Keyboard and mouse, with the edge cases a browser hands you: held keys that
 * repeat, keys released while the window is unfocused, a pointer lock the
 * browser drops on its own, a wheel that fires in bursts.
 *
 * `read()` is called once per frame and hands out one `Frame`. Key edges
 * (E, M, H) are consumed by the first reader — press once, act once.
 */
import { TUNE } from './config';

export interface Frame {
  /** −1..1, one on each axis at most, already normalised for diagonals. */
  x: number;
  z: number;
  jog: boolean;
  /** radians of look travel this frame (pointer lock or drag) */
  lookX: number;
  lookY: number;
  /** wheel steps this frame, positive = zoom out */
  wheel: number;
  /** one of these is true for the frame the key went down */
  interact: boolean;
  cancel: boolean;
  mute: boolean;
  hud: boolean;
  /** set on the frame the pointer lock was gained or lost */
  lockChanged: boolean;
}

const MOVE = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const EDGE: Readonly<Record<string, 'interact' | 'mute' | 'hud'>> = {
  KeyE: 'interact',
  KeyM: 'mute',
  KeyH: 'hud',
};
/** the largest look step taken at face value; beyond it the browser glitched */
const LOOK_CAP = 250;

export class Input {
  /** false until the first click or key: nothing but "begin" is listened to. */
  started = false;
  locked = false;

  private readonly el: HTMLCanvasElement;
  private readonly down = new Set<string>();
  private readonly edges = new Set<string>();
  private lookX = 0;
  private lookY = 0;
  private wheel = 0;
  private dragging = false;
  private lockChanged = false;
  private readonly onStart: () => void;
  private readonly off: Array<() => void> = [];

  constructor(canvas: HTMLCanvasElement, onStart: () => void) {
    this.el = canvas;
    this.onStart = onStart;

    const on = <K extends keyof DocumentEventMap>(target: Document | Window | HTMLElement, type: K | string, fn: (e: never) => void, opts?: AddEventListenerOptions): void => {
      target.addEventListener(type, fn as EventListener, opts);
      this.off.push(() => target.removeEventListener(type, fn as EventListener, opts));
    };

    on(document, 'keydown', (e: KeyboardEvent) => this.key(e, false));
    on(document, 'keyup', (e: KeyboardEvent) => this.key(e, true));
    on(window, 'blur', () => this.release());
    on(document, 'visibilitychange', () => {
      if (document.hidden) this.release();
    });
    on(this.el, 'mousedown', (e: MouseEvent) => {
      if (e.button !== 0) return;
      if (!this.started) {
        this.onStart();
        return;
      }
      if (!this.locked) {
        this.dragging = true;
        this.requestLock();
      }
    });
    on(document, 'mouseup', () => {
      this.dragging = false;
    });
    on(document, 'mousemove', (e: MouseEvent) => {
      if (this.locked || this.dragging) {
        this.lookX += Math.max(-LOOK_CAP, Math.min(LOOK_CAP, e.movementX));
        this.lookY += Math.max(-LOOK_CAP, Math.min(LOOK_CAP, e.movementY));
      }
    });
    on(document, 'pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === this.el;
      if (was !== this.locked) this.lockChanged = true;
    });
    // the browser reports a refused lock here and in the promise; both are expected
    on(document, 'pointerlockerror', () => undefined);
    on(window, 'wheel', (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) return; // pinch-zoom and the browser's own zoom stay the browser's
      e.preventDefault();
      if (this.started) this.wheel += Math.max(-1, Math.min(1, e.deltaY / 100));
    }, { passive: false });
  }

  /** Call when the game is torn down (hot reload). */
  dispose(): void {
    for (const f of this.off) f();
    this.off.length = 0;
  }

  private key(e: KeyboardEvent, up: boolean): void {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (!this.started) {
      // any walk key, Enter or Space begins; the key that began it counts as held
      if (up || !(e.code === 'Enter' || e.code === 'Space' || MOVE.has(e.code))) return;
      this.onStart();
      if (!this.started) return;
    }
    // Escape is never intercepted: with the pointer locked, the browser must see it to let go
    if (e.code === 'Escape') {
      if (!up && !e.repeat) this.edges.add('cancel');
      return;
    }
    const edge = EDGE[e.code];
    if (edge) {
      if (!up && !e.repeat) this.edges.add(edge);
      e.preventDefault();
      return;
    }
    if (MOVE.has(e.code) || e.code.startsWith('Shift') || e.code === 'Space') e.preventDefault();
    if (up) this.down.delete(e.code);
    else this.down.add(e.code);
  }

  /** Forget every held key — a blur means the key-up went to another window. */
  private release(): void {
    this.down.clear();
    this.dragging = false;
  }

  private requestLock(): void {
    try {
      const r = (this.el.requestPointerLock as unknown as (() => Promise<void> | undefined) | undefined)?.call(this.el);
      if (r && typeof r.catch === 'function') r.catch(() => undefined);
    } catch {
      // a browser that refuses the lock still gets drag-to-orbit
    }
  }

  private take(edge: string): boolean {
    if (!this.edges.has(edge)) return false;
    this.edges.delete(edge);
    return true;
  }

  read(): Frame {
    const d = this.down;
    const x = (d.has('KeyD') || d.has('ArrowRight') ? 1 : 0) - (d.has('KeyA') || d.has('ArrowLeft') ? 1 : 0);
    const z = (d.has('KeyS') || d.has('ArrowDown') ? 1 : 0) - (d.has('KeyW') || d.has('ArrowUp') ? 1 : 0);
    const len = Math.hypot(x, z);
    const k = this.locked ? TUNE.look.lock : TUNE.look.drag;
    const f: Frame = {
      x: len > 1 ? x / len : x,
      z: len > 1 ? z / len : z,
      jog: d.has('ShiftLeft') || d.has('ShiftRight'),
      lookX: this.lookX * k,
      lookY: this.lookY * k,
      wheel: this.wheel,
      interact: this.take('interact'),
      cancel: this.take('cancel'),
      mute: this.take('mute'),
      hud: this.take('hud'),
      lockChanged: this.lockChanged,
    };
    this.lookX = 0;
    this.lookY = 0;
    this.wheel = 0;
    this.lockChanged = false;
    return f;
  }
}
