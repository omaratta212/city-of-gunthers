/**
 * Poses, as numbers rather than objects: each pose is a flat array of euler
 * angles per bone (x, y, z) plus two scalars, so two poses blend with one loop
 * and nothing here allocates per frame.
 *
 * Rotation signs, as three.js applies them (checked against the rig, not
 * assumed): on a bone that points down — a limb — positive x swings the tip
 * backward; on the spine and head, which point up, positive x tips forward.
 *
 * The walk is solved, not keyframed. Each leg is two angles and a shoe pitch;
 * from those the height of the hip over that shoe's lowest corner follows, and
 * the hips are then placed exactly as high as the longer leg asks. That is why
 * a shoe never sinks and the standing foot never floats.
 */
import { BONE, BONE_COUNT, LEG, type PlayerModel } from './model';

/** metres per full stride cycle (two steps), walking → jogging */
const STRIDE: readonly [number, number] = [1.54, 2.6];
/** radians per second the stride turns over, per m/s — 2π / stride */
const TAU = Math.PI * 2;
const HALF_PI = Math.PI / 2;
/**
 * The sole of a standing figure floats this far above the floor. It is the
 * whole gait's safety margin: a 256-phase sweep of every walk/jog mix puts
 * the deepest dip 0.4 mm below this, and the seated pose 5 mm.
 */
export const SHOE_CLEARANCE = 0.012;
/** standing hip height over the floor, measured on the leg */
export const STAND = LEG.thigh + LEG.shin + LEG.sole + SHOE_CLEARANCE;
/** how high the hip joints sit on the chair: a 0.45 m seat, and the pelvis hangs below them */
export const SEAT_HIPS = 0.54;

const SIZE = BONE_COUNT * 3 + 2;
const HIP_Y = BONE_COUNT * 3;
const SQUASH = HIP_Y + 1;

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const rise = (v: number): number => {
  const t = Math.max(0, Math.min(1, v));
  return t * t * (3 - 2 * t);
};
/** the larger of the two, without the crease where they cross */
function softMax(a: number, b: number, ease: number): number {
  const gap = Math.abs(a - b);
  return gap >= ease ? Math.max(a, b) : Math.max(a, b) + ((ease - gap) * (ease - gap)) / (4 * ease);
}

function rot(p: Float32Array, bone: number, x: number, y = 0, z = 0): void {
  const i = bone * 3;
  p[i] = x;
  p[i + 1] = y;
  p[i + 2] = z;
}

export class Pose {
  readonly walk = new Float32Array(SIZE);
  readonly seat = new Float32Array(SIZE);
  readonly out = new Float32Array(SIZE);
}

// ---- the gait -----------------------------------------------------------------------------------

/** one leg, in the leg's own terms: `a` forward swing, `k` knee flexion, `p` shoe pitch (toe down +) */
interface Leg {
  a: number;
  k: number;
  p: number;
  /** hip height at which this shoe's lowest corner touches the floor */
  reach: number;
}

interface Gait {
  /** thigh swing, forward and back */
  amp: number;
  /** knee flexion at heel-strike and toe-off */
  knee: number;
  /** knee flexion when the leg is under the body */
  kneeMid: number;
  /** how far the knee folds at the tightest point of the swing */
  kneeSwing: number;
  /** where in the swing that is, as a fraction of π */
  fold: number;
  /** shoe pitch at heel-strike (toe up) and at toe-off (toe down) */
  heel: number;
  toe: number;
  /** lift at the moment both feet change over — a jog has a flight phase */
  hop: number;
}

const WALK: Gait = { amp: 0.5, knee: 0.2, kneeMid: 0.06, kneeSwing: 1.0, fold: 0.72, heel: 0.16, toe: 0.5, hop: 0 };
const JOG: Gait = { amp: 0.8, knee: 0.35, kneeMid: 0.3, kneeSwing: 1.2, fold: 0.62, heel: 0.2, toe: 0.7, hop: 0.07 };
const gait: Gait = { ...WALK };
function mixGait(jog: number): Gait {
  (Object.keys(WALK) as Array<keyof Gait>).forEach((key) => {
    gait[key] = lerp(WALK[key], JOG[key], jog);
  });
  return gait;
}

/** the shoe hangs this far toe-down in mid-swing */
const SHOE_HANG = 0.12;
/** the shoe hangs level by this point of the swing, and rolls to its heel after this one */
const SWING_SETTLE = 1.0;
const SWING_LIFT = 1.6;
/** the heel starts to leave the floor this late in stance */
const STANCE_PUSH = 2.1;

/**
 * 0 → 1 → 0 across the swing: toe-off → the knee's tightest fold at `peak`
 * → heel-strike. It eases out of all three, so the lower leg never starts or
 * stops with a jolt. `peak` is in radians of swing.
 */
function swingFold(u: number, peak: number): number {
  const x = u < peak ? u / peak : (Math.PI - u) / (Math.PI - peak);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

const legL: Leg = { a: 0, k: 0, p: 0, reach: 0 };
const legR: Leg = { a: 0, k: 0, p: 0, reach: 0 };

/**
 * Angles for one leg at `phase` (0 = both thighs level, left leg swinging
 * forward; contact at π/2, toe-off at 3π/2). Everything scales with `move`, so
 * the legs straighten as the figure comes to rest, wherever it stopped.
 */
function solveLeg(leg: Leg, phase: number, g: Gait, move: number): void {
  const swinging = Math.cos(phase) > 0;
  // 0 at toe-off while swinging, at heel-strike while standing; π at the other end
  const u = swinging ? (phase + HALF_PI) % TAU : phase - HALF_PI;
  let knee: number;
  let pitch: number;
  if (swinging) {
    // the knee folds and carries the shoe up and forward, then opens into the heel-strike
    knee = g.knee + g.kneeSwing * swingFold(u, g.fold * Math.PI);
    pitch = lerp(g.toe, SHOE_HANG, rise(u / SWING_SETTLE)) + lerp(0, -g.heel - SHOE_HANG, rise((u - SWING_LIFT) / (Math.PI - SWING_LIFT)));
  } else {
    knee = lerp(g.kneeMid, g.knee, Math.cos(u) * Math.cos(u));
    // heel-strike rolls flat, then the heel leaves and the body pushes off the toe
    const roll = Math.max(0, Math.cos(1.5 * u));
    pitch = -g.heel * roll * roll + g.toe * rise((u - STANCE_PUSH) / (Math.PI - STANCE_PUSH));
  }
  leg.a = g.amp * move * Math.sin(phase);
  leg.k = knee * move;
  leg.p = pitch * move;
  const shin = leg.a - leg.k;
  leg.reach =
    LEG.thigh * Math.cos(leg.a) +
    LEG.shin * Math.cos(shin) +
    - (LEG.ankleFwd * Math.sin(shin)) +
    LEG.sole * Math.cos(leg.p) +
    LEG.shoe * Math.abs(Math.sin(leg.p));
}

/** thigh, shin and shoe are consecutive bones; the shoe is counter-rotated to its world pitch */
function writeLeg(p: Float32Array, thigh: number, leg: Leg): void {
  rot(p, thigh, -leg.a);
  rot(p, thigh + 1, leg.k);
  rot(p, thigh + 2, leg.p + leg.a - leg.k);
}

// ---- poses --------------------------------------------------------------------------------------

/** New stride phase after `dt` at `speed` m/s. */
export function advance(phase: number, speed: number, jog: number, dt: number): number {
  return (phase + (TAU * speed * dt) / lerp(STRIDE[0], STRIDE[1], jog)) % TAU;
}

/**
 * Standing and moving, in one formula so the two cannot disagree at the seam:
 * every travel term scales with `move` (0 standing, 1 walking) and `jog`
 * (0 walking, 1 jogging), every idle term with what is left of standing.
 * `glance` turns the head (radians) while the feet are still.
 */
export function locomotion(p: Float32Array, phase: number, move: number, jog: number, t: number, glance: number): void {
  p.fill(0);
  const s = Math.sin(phase);
  const c = Math.cos(phase);
  const rest = 1 - move;
  const breathe = Math.sin(t * 1.9);
  const g = mixGait(jog);

  solveLeg(legL, phase, g, move);
  solveLeg(legR, (phase + Math.PI) % TAU, g, move);
  writeLeg(p, BONE.thighL, legL);
  writeLeg(p, BONE.thighR, legR);
  // as high as the longer leg asks: the shoe that reaches furthest is the one on the floor
  const lift = Math.max(0, -Math.cos(2 * phase));
  p[HIP_Y] = softMax(legL.reach, legR.reach, 0.02 * move) + g.hop * move * lift * lift + 0.004 * breathe * rest;
  // the body gives a little each time a foot takes it
  p[SQUASH] = 1 - 0.03 * move * (0.5 - 0.5 * Math.cos(2 * phase));

  // pelvis and shoulders twist against each other, arms against legs
  rot(p, BONE.hips, 0, -0.07 * move * s, 0);
  rot(p, BONE.spine, (0.04 + 0.13 * jog) * move + (-0.015 + 0.012 * breathe) * rest, 0.09 * move * s, 0);
  rot(p, BONE.head, (-0.03 - 0.09 * jog) * move + (0.01 - 0.012 * breathe) * rest, -0.04 * move * s + glance * rest, 0.03 * move * c);
  const arm = lerp(0.4, 0.8, jog) * move;
  const bend = 0.22 + move * (0.3 + 0.8 * jog);
  rot(p, BONE.armL, arm * s - 0.05 * rest + 0.02 * breathe * rest, 0, 0.1 * rest + 0.05 * move);
  rot(p, BONE.armR, -arm * s - 0.05 * rest + 0.02 * breathe * rest, 0, -0.1 * rest - 0.05 * move);
  rot(p, BONE.foreL, -bend - 0.3 * arm * Math.max(0, -s));
  rot(p, BONE.foreR, -bend - 0.3 * arm * Math.max(0, s));
}

/** On the chair: thighs level, shins down, shoes flat, hands falling toward the knees. */
export function seated(p: Float32Array, t: number): void {
  p.fill(0);
  rot(p, BONE.thighL, -1.33, 0, 0.14);
  rot(p, BONE.shinL, 1.33, 0, -0.14);
  rot(p, BONE.thighR, -1.33, 0, -0.14);
  rot(p, BONE.shinR, 1.33, 0, 0.14);
  rot(p, BONE.spine, -0.08 + 0.01 * Math.sin(t * 1.9));
  rot(p, BONE.head, 0.02, 0.5 * Math.sin(t * 0.45), 0.03);
  rot(p, BONE.armL, -0.45, 0, 0.06);
  rot(p, BONE.armR, -0.45, 0, -0.06);
  rot(p, BONE.foreL, -0.7);
  rot(p, BONE.foreR, -0.7);
  p[HIP_Y] = SEAT_HIPS - SHOE_CLEARANCE;
  p[SQUASH] = 1;
}

/** leg slots in a pose: the part that must fold before the hips can drop */
const FOLD: Uint8Array = (() => {
  const f = new Uint8Array(SIZE);
  for (const bone of [BONE.thighL, BONE.thighR]) {
    for (let i = 0; i < 9; i++) f[bone * 3 + i] = 1;
  }
  return f;
})();

/**
 * out = a → b by `t` (0 = a, 1 = b). Not a straight mix: the legs move on
 * √t and the hips on t², so sitting down folds the legs before the body
 * drops onto the seat and standing up straightens them before it rises —
 * the shoes clear the floor either way.
 */
export function blend(out: Float32Array, a: Float32Array, b: Float32Array, t: number): void {
  const fold = Math.sqrt(t);
  const drop = t * t;
  for (let i = 0; i < SIZE - 2; i++) out[i] = a[i] + (b[i] - a[i]) * (FOLD[i] ? fold : t);
  out[HIP_Y] = a[HIP_Y] + (b[HIP_Y] - a[HIP_Y]) * drop;
  out[SQUASH] = a[SQUASH] + (b[SQUASH] - a[SQUASH]) * t;
}

/**
 * Put a pose on the rig. (x, y, z) is where the feet stand in the world,
 * `heading` the body's facing (radians, 0 = toward +Z), `blink` how open the
 * eyes are (1 open, 0 shut).
 */
export function apply(model: PlayerModel, p: Float32Array, x: number, y: number, z: number, heading: number, blink: number): void {
  const bones = model.bones;
  for (let i = BONE.hips; i < BONE_COUNT; i++) {
    const k = i * 3;
    bones[i].rotation.set(p[k], p[k + 1], p[k + 2]);
  }
  bones[BONE.hips].position.y = SHOE_CLEARANCE + p[HIP_Y];
  const open = Math.max(0.1, Math.min(1, blink));
  bones[BONE.eyeL].scale.y = open;
  bones[BONE.eyeR].scale.y = open;
  const root = bones[BONE.root];
  root.position.set(x, y, z);
  root.rotation.set(0, heading, 0);
  root.scale.set(1, p[SQUASH], 1);
}
