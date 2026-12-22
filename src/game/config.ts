/**
 * Every number this module tunes, in one place. Metres, seconds, radians.
 * Derived where possible rather than guessed: a 1.73 m figure with 0.86 m legs
 * walks at 2.2 m/s and jogs at 5 m/s (the card's numbers), so its stride is
 * 1.52 m walking and 2.4 m jogging — see STRIDE in player/animation.ts.
 */
export const TUNE = {
  /** The player's collision disk. */
  radius: 0.4,
  walk: 2.2,
  jog: 5,
  /** Seconds — how long velocity takes to settle on a new target (exponential). */
  speedUp: 0.12,
  speedDown: 0.16,
  course: 0.08,
  /** Seconds — body turn settle time (1 / 13 rad·s⁻¹). */
  turn: 0.077,
  /** Metres — one side of a collider-grid cell. */
  cell: 8,
  look: { lock: 0.0022, drag: 0.0055 },
  dist: { min: 3, max: 12, start: 6.5, intro: 5.4, seated: 3.8, cushion: 0.3, closest: 0.5 },
  pitch: { min: -0.1, max: 1.25, start: 0.38, intro: 0.3, seated: 0.14 },
  /** Metres of camera distance per wheel notch. */
  zoom: 1.25,
  /** 1/s — camera follow lag. */
  follow: 9,
  /**
   * The auto-follow: after `delay` seconds without the mouse, while the player
   * walks on, the view comes round behind the way the feet go. It blends in and
   * out over `blend` seconds, eases the last of the gap with `tau`, and never
   * turns faster than the feet could walk a circle of `radius` metres.
   */
  auto: { delay: 0.5, blend: 0.3, tau: 0.9, radius: 4.5 },
  /** Radians/s — the camera's drift while the title card is up. */
  orbit: 0.12,
  talk: { reach: 2.5, leave: 4, headroom: 2.25 },
  mugs: { count: 12, spacing: 15, clearance: 1.0, pickup: 2.2, nearCafe: 4, avoidSpawn: 5 },
  /** Jump: metres/s up, m/s² down, seconds of grace after leaving a ledge / before landing, metres of kerb that is stepped rather than fallen. */
  jump: { v: 5.2, g: 15, coyote: 0.12, buffer: 0.12, step: 0.3 },
  chair: { seatHeight: 0.68, standOff: 0.95, sitTime: 0.55, standTime: 0.45, reach: 3.2, inset: 0.32 },
  /** Seconds one place-name stays up, and the least time between two of them. */
  toast: 3,
} as const;
