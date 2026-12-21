/**
 * The handful of number helpers the whole module shares. None of them
 * allocate: every one is called per frame.
 */
export const TAU = Math.PI * 2;

export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** 0 below a, 1 above b, with a soft knee at both ends */
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * Exponential approach: `tau` seconds to cover 63% of the gap, so the feel is
 * the same at 30 fps and at 144.
 */
export const damp = (v: number, target: number, tau: number, dt: number): number =>
  target + (v - target) * Math.exp(-dt / tau);

/** move `v` toward `target` by at most `step` */
export const approach = (v: number, target: number, step: number): number =>
  v < target ? Math.min(target, v + step) : Math.max(target, v - step);

/** shortest signed angle from a to b, in (−π, π] */
export const angleTo = (a: number, b: number): number => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export const dampAngle = (v: number, target: number, tau: number, dt: number): number =>
  v + angleTo(v, target) * (1 - Math.exp(-dt / tau));
