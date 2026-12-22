/**
 * Every sound in the module, synthesised on the spot. Nothing is loaded, and
 * nothing is heard before the first click — browsers do not allow it.
 */
import type { Rng } from '../lib/rng';

/** how loud the whole module is when not muted */
const VOLUME = 0.7;
/** the mug run plays a pentatonic scale: five notes, then the octave up */
const PENTA = [0, 2, 4, 7, 9];
const MIDDLE = 392;

export class CityAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private cursor = 0;
  private muted = false;

  constructor(private readonly rng: Rng) {}

  get isMuted(): boolean {
    return this.muted;
  }

  /** Call this from a click. Until then every sound is a no-op. */
  wake(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    let ctx: AudioContext;
    try {
      ctx = new AudioContext();
    } catch {
      return; // no WebAudio here: the game is simply quiet
    }
    void ctx.resume();
    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : VOLUME;
    master.connect(ctx.destination);
    // most of a second of white noise, sliced differently every time it is used
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.9), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = this.rng.next() * 2 - 1;
    this.ctx = ctx;
    this.master = master;
    this.noise = buffer;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(muted ? 0 : VOLUME, this.ctx.currentTime, 0.02);
  }

  /** The `n`-th coffee of the run: the scale climbs as the card fills. */
  mug(n: number): void {
    const steps = PENTA[n % PENTA.length] + 12 * Math.floor(n / PENTA.length);
    const f = MIDDLE * Math.pow(2, steps / 12);
    this.tone(f, f * 1.5, 0.16, 0, 0.2);
    this.tone(f * 2, f * 2, 0.26, 0.06, 0.07, 'sine');
    this.hiss(0.3, 0.02, 0.05, 3200, 6800);
  }

  /** Both quests end on this. Four notes up, a chord to sit on, a tick of cymbal. */
  fanfare(): void {
    const notes = [261.63, 329.63, 392, 523.25];
    notes.forEach((f, i) => this.tone(f, f, 0.22, i * 0.09, 0.16));
    for (const f of [523.25, 659.25, 783.99]) this.tone(f, f, 0.9, 0.36, 0.07, 'sine');
    this.hiss(0.6, 0.36, 0.04, 5200, 9000);
  }

  /** `foot` alternates 0 and 1 so two steps never sound identical. */
  step(jog: number, foot: number): void {
    const f = 96 + 14 * foot - 10 * jog;
    this.tone(f, f * 0.55, 0.07, 0, 0.05 + 0.06 * jog, 'sine');
    this.hiss(0.05, 0, 0.018 + 0.02 * jog, 1000 + 200 * foot, 480);
  }

  /** a door and its bell, either way through */
  door(): void {
    this.tone(1320, 1320, 0.18, 0, 0.05, 'sine');
    this.tone(1760, 1760, 0.22, 0.09, 0.04, 'sine');
    this.hiss(0.08, 0, 0.02, 700, 300);
  }

  hop(): void {
    this.tone(150, 330, 0.11, 0, 0.07, 'sine');
  }

  land(): void {
    this.tone(120, 70, 0.09, 0, 0.08, 'sine');
    this.hiss(0.05, 0, 0.03, 900, 400);
  }

  sit(): void {
    this.tone(190, 82, 0.24, 0, 0.13, 'sine');
    this.hiss(0.16, 0.01, 0.05, 650, 260);
  }

  stand(): void {
    this.tone(104, 210, 0.16, 0, 0.07, 'sine');
    this.hiss(0.1, 0, 0.025, 500, 1400);
  }

  /** A speech bubble opening, and a line turning over. */
  pop(next: boolean): void {
    this.tone(next ? 740 : 520, next ? 1180 : 880, 0.06, 0, 0.05, 'sine');
  }

  /** A swiped note on a chalkboard, more or less. */
  toast(): void {
    this.hiss(0.12, 0, 0.03, 2400, 1500);
  }

  /** One pitched sound: starts at `from`, glides to `to`, `seconds` long. */
  private tone(from: number, to: number, seconds: number, delay: number, gain: number, type: OscillatorType = 'triangle'): void {
    const { ctx, master } = this;
    if (!ctx || !master) return;
    const at = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + seconds);
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(gain, at + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    osc.connect(env).connect(master);
    osc.start(at);
    osc.stop(at + seconds + 0.03);
  }

  /** One burst of band-passed noise: steam, a foot on pavement, a cymbal. */
  private hiss(seconds: number, delay: number, gain: number, from: number, to: number): void {
    const { ctx, master, noise } = this;
    if (!ctx || !master || !noise) return;
    const at = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 0.8;
    band.frequency.setValueAtTime(from, at);
    band.frequency.exponentialRampToValueAtTime(to, at + seconds);
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, at);
    env.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    src.connect(band).connect(env).connect(master);
    src.start(at, (this.cursor++ * 0.37) % 0.5);
    src.stop(at + seconds + 0.03);
  }
}
