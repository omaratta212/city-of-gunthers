/**
 * Keyboard and mouse, with the edge cases a browser hands you: held keys that
 * repeat, keys released while the window is unfocused, a pointer lock the
 * browser drops on its own, a wheel that fires in bursts.
 *
 * `read()` is called once per frame and hands back the same `Frame`, filled in
 * afresh. Key edges (E, Esc, M, H) are consumed by the first reader — press
 * once, act once.
 */
import { TUNE } from './config';

export interface Frame {
  /** −1..1 on each axis, already normalised for diagonals. +x is right, +z is back. */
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
  jump: boolean;
  cancel: boolean;
  mute: boolean;
  hud: boolean;
}

const MOVE = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const EDGE: Readonly<Record<string, 'interact' | 'jump' | 'mute' | 'hud'>> = {
  KeyE: 'interact',
  Space: 'jump',
  KeyM: 'mute',
  KeyH: 'hud',
};
/**
 * The largest look step taken at face value, in raw pointer pixels. A bigger
 * event is taken for a glitch — a warped cursor, a machine waking up — and is
 * dropped whole rather than trimmed. Trimmed to 250, as before, a glitch still
 * turned the view by 31° in one frame, and a flick whose steps ran past 250
 * lost the top of its swing on every step (both measured, injected events).
 */
const LOOK_MAX = 600;
/** `?debug` warps: [ and ] step through the coffees, C is the chair, O the one Gunther, K the next café that keeps a coffee. Never movement. */
const WARP = new Set(['BracketLeft', 'BracketRight', 'KeyC', 'KeyO', 'KeyK']);

export class Input {
  /** false until the first click or key: nothing but "begin" is listened to. */
  started = false;
  locked = false;

  private readonly el: HTMLCanvasElement;
  private readonly down = new Set<string>();
  private readonly edges = new Set<string>();
  /** the one warp key waiting to be read, and whether warp keys are listened for at all */
  private warpKey: string | null = null;
  private warps = false;
  private readonly frame: Frame = {
    x: 0,
    z: 0,
    jog: false,
    lookX: 0,
    lookY: 0,
    wheel: 0,
    interact: false,
    jump: false,
    cancel: false,
    mute: false,
    hud: false,
  };
  private lookX = 0;
  private lookY = 0;
  private wheel = 0;
  private dragging = false;
  private readonly onStart: () => void;

  constructor(canvas: HTMLCanvasElement, onStart: () => void) {
    this.el = canvas;
    this.onStart = onStart;
    const el = canvas;

    document.addEventListener('keydown', (e: KeyboardEvent) => this.key(e, false));
    document.addEventListener('keyup', (e: KeyboardEvent) => this.key(e, true));
    window.addEventListener('blur', () => this.release());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.release();
    });

    el.addEventListener('mousedown', (e: MouseEvent) => {
      if (e.button !== 0) return;
      if (!this.started) {
        this.onStart();
        return;
      }
      if (!this.locked) {
        this.dragging = true;
        this.lock();
      }
    });
    document.addEventListener('mouseup', () => {
      this.dragging = false;
    });
    document.addEventListener('mousemove', (e: MouseEvent) => {
      if (!this.locked && !this.dragging) return;
      const mx = e.movementX;
      const my = e.movementY;
      // a glitch is not a big flick: it is no part of the look at all
      if (!Number.isFinite(mx) || !Number.isFinite(my) || Math.max(Math.abs(mx), Math.abs(my)) > LOOK_MAX) return;
      this.lookX += mx;
      this.lookY += my;
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === el;
    });
    // the browser reports a refused lock here and in the promise; both are expected
    document.addEventListener('pointerlockerror', () => undefined);
    window.addEventListener(
      'wheel',
      (e: WheelEvent) => {
        if (e.ctrlKey || e.metaKey) return; // pinch-zoom and the browser's own zoom stay the browser's
        e.preventDefault();
        if (this.started) this.wheel += Math.max(-1, Math.min(1, e.deltaY / 100));
      },
      { passive: false },
    );
  }

  /** Catch the mouse. Only worth calling from inside a click or a key press. */
  lock(): void {
    try {
      const ask = this.el.requestPointerLock as unknown as (() => Promise<void> | undefined) | undefined;
      const waiting = ask?.call(this.el);
      if (waiting && typeof waiting.catch === 'function') waiting.catch(() => undefined);
    } catch {
      // a browser that refuses the lock still gets drag-to-orbit
    }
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
    if (this.warps && WARP.has(e.code)) {
      if (!up && !e.repeat) this.warpKey = e.code;
      e.preventDefault();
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

  private take(edge: string): boolean {
    if (!this.edges.has(edge)) return false;
    this.edges.delete(edge);
    return true;
  }

  /** `?debug` turns the warp keys on. Without it they are four ordinary letters. */
  set warpKeys(on: boolean) {
    this.warps = on;
  }

  /** The warp key that went down since last frame, once. */
  takeWarp(): string | null {
    const key = this.warpKey;
    this.warpKey = null;
    return key;
  }

  /** Only the readout asks: what the keyboard and the mouse look like right now. */
  debug(): string {
    const keys = [...this.down].join(',') || '—';
    return `keys ${keys} · pend ${Math.round(this.lookX)} · ${this.dragging ? 'drag' : this.locked ? 'lock' : 'free'}`;
  }

  read(): Frame {
    const d = this.down;
    const f = this.frame;
    const x = (d.has('KeyD') || d.has('ArrowRight') ? 1 : 0) - (d.has('KeyA') || d.has('ArrowLeft') ? 1 : 0);
    const z = (d.has('KeyS') || d.has('ArrowDown') ? 1 : 0) - (d.has('KeyW') || d.has('ArrowUp') ? 1 : 0);
    const len = Math.hypot(x, z);
    const k = this.locked ? TUNE.look.lock : TUNE.look.drag;
    f.x = len > 1 ? x / len : x;
    f.z = len > 1 ? z / len : z;
    f.jog = d.has('ShiftLeft') || d.has('ShiftRight');
    f.lookX = this.lookX * k;
    f.lookY = this.lookY * k;
    f.wheel = this.wheel;
    f.interact = this.take('interact');
    f.jump = this.take('jump');
    f.cancel = this.take('cancel');
    f.mute = this.take('mute');
    f.hud = this.take('hud');
    this.lookX = 0;
    this.lookY = 0;
    this.wheel = 0;
    return f;
  }
}
