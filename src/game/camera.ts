/**
 * The third-person camera: an orbit the mouse drives, a distance the wheel
 * sets, and a spot the city is allowed to veto. Left alone while the player
 * walks, it comes round behind them on its own. Nothing here allocates per
 * frame — the numbers live in fields and only meet a Vector3 at the end.
 */
import * as THREE from 'three';
import { TUNE } from './config';
import { rayDistance, type ColliderGrid } from './collision';
import type { Frame } from './input';
import { angleTo, approach, clamp, damp, dampAngle, smooth } from './math';

/** the camera looks at the chest, so the head clears the top of the frame */
const FOCUS_HEIGHT = 1.25;
/** and on the chair, at the chest of someone sitting: a little above the cushion */
const SEATED_FOCUS = 0.62;
/** padding around the lens, so a wall never fills the frame edge to edge */
const LENS_PAD = 0.28;
/** how many degrees of field of view a jog adds */
const JOG_FOV = 6;
/** seconds to swing most of the way round when the view is asked to face a seat */
const SWING = 0.35;
/**
 * Radians of look in a frame that still count as the mouse at rest: two pixels
 * at the locked speed. A finger resting on a trackpad stirs that much, and it
 * is not the mouse taking the view back.
 */
const QUIET = 0.0044;
/** seconds — how quickly the measured pace of the feet settles */
const PACE = 0.1;

export class CameraRig {
  private yaw = 0;
  private pitch: number = TUNE.pitch.start;
  /** how far back the person at the keyboard asked for */
  private want: number = TUNE.dist.start;
  /** how far back the city lets it sit just now */
  private range: number = TUNE.dist.start;
  /** the title card is up: the camera circles the player and ignores the mouse */
  private intro = true;
  private swinging = false;
  private first = true;
  /** the view follows a warp at once instead of gliding across town */
  private jump = false;
  /** which way the chair faces, for the swing round to its front */
  private front = 0;
  /** seconds since the mouse last moved, while the view is free to follow */
  private quiet = 0;
  /** 0 → 1: how far in the auto-follow is just now */
  private auto = 0;
  /** where the feet were last frame, and how fast they are going: (x, z) metres per second */
  private lastX = NaN;
  private lastZ = NaN;
  private readonly pace = new THREE.Vector2();
  /** the game asked this frame that the view keep out: a conversation is on */
  private held = false;
  private stir = 0;
  private readonly baseFov: number;
  private readonly focus = new THREE.Vector3();
  private readonly seatAt = new THREE.Vector3();

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly grid: ColliderGrid,
  ) {
    this.baseFov = camera.fov;
  }

  /** Compass bearing of "away from the player", measured the way a heading is. */
  get behind(): number {
    return this.yaw;
  }

  /** The title card went down. The orbit stops where it is. */
  begin(): void {
    this.intro = false;
    // the card's orbit is a long way back: come in to the walking distance even if the mouse never moves
    this.want = TUNE.dist.start;
  }

  /** `?debug` only: the feet moved across town, so the focus and the lens both go now. */
  jumpNow(): void {
    this.first = true;
    this.jump = true;
  }

  /** Seat the view on the chair: look at (x, y, z) from in front of it, the way `face` points. */
  sit(x: number, y: number, z: number, face: number): void {
    this.seatAt.set(x, y + SEATED_FOCUS, z);
    // the lens goes where the seated player is looking, so it sees their face
    this.front = face;
    this.swinging = true;
  }

  /** Off the chair: the orbit is the keyboard's again. */
  stand(): void {
    this.swinging = false;
  }

  /** The game has the floor this frame, so the auto-follow keeps out of it. */
  hold(): void {
    this.held = true;
  }

  /**
   * The view takes a bearing now, with no swing through the wall it would pass
   * on the way: the player has just come through a door into another room.
   */
  face(bearing: number, pitch: number): void {
    this.yaw = bearing;
    this.pitch = pitch;
    this.quiet = 0;
    this.auto = 0;
  }

  /** Put the lens where it belongs for this frame. `jog` runs 0 → 1. */
  update(f: Frame, dt: number, x: number, y: number, z: number, jog: number): void {
    const cam = this.camera;
    cam.up.set(0, 1, 0);
    // exact zero, as it always was: a 1-px drag must still turn the view. The
    // sub-pixel tolerance lives in `stir` below, where it belongs
    const still = f.lookX === 0 && f.lookY === 0 && f.wheel === 0;
    if (this.intro) {
      // the title card is up: a slow circle at a distance that shows the city off
      this.yaw += TUNE.orbit * dt;
      this.pitch = damp(this.pitch, TUNE.pitch.intro, 1, dt);
      this.want = TUNE.dist.intro;
    } else if (this.swinging && still) {
      this.yaw = dampAngle(this.yaw, this.front, SWING, dt);
      this.pitch = damp(this.pitch, TUNE.pitch.seated, SWING, dt);
      this.want = damp(this.want, TUNE.dist.seated, SWING, dt);
    }
    if (!this.intro && !still) {
      // mouse right turns the view right; mouse down looks down
      this.yaw -= f.lookX;
      this.pitch = clamp(this.pitch + f.lookY, TUNE.pitch.min, TUNE.pitch.max);
      this.want = clamp(this.want + f.wheel * TUNE.zoom, TUNE.dist.min, TUNE.dist.max);
    }
    if (this.swinging) {
      // on the chair the view stays a portrait: a little zoom is allowed, no more
      const cushion = TUNE.dist.cushion;
      this.want = clamp(this.want, TUNE.dist.seated - cushion, TUNE.dist.seated + cushion);
    }

    // what it looks at follows the feet with a little lag
    const chest = y + FOCUS_HEIGHT;
    if (this.first) {
      this.focus.set(x, chest, z);
      this.first = false;
      // and the feet start from here too: a warp is not a stride
      this.lastX = x;
      this.lastZ = z;
      this.pace.set(0, 0);
      this.quiet = 0;
    } else if (dt > 0) {
      this.pace.x = damp(this.pace.x, (x - this.lastX) / dt, PACE, dt);
      this.pace.y = damp(this.pace.y, (z - this.lastZ) / dt, PACE, dt);
    }
    // three's Timer hands out dt = 0 while the page is hidden; dividing by it
    // would poison the rig with NaN for good, so a still frame keeps the pace
    // it had and the next live one measures over the whole gap
    this.lastX = x;
    this.lastZ = z;
    // a slow drag sums over a tenth of a second and counts as steering; a
    // stray sub-pixel frame does not. The look itself always lands in full
    this.stir = this.stir * Math.exp(-dt / 0.1) + Math.abs(f.lookX) + Math.abs(f.lookY);
    this.follow(f, dt);
    const follow = TUNE.follow;
    if (this.swinging) {
      this.focus.x = damp(this.focus.x, this.seatAt.x, follow, dt);
      this.focus.y = damp(this.focus.y, this.seatAt.y, follow, dt);
      this.focus.z = damp(this.focus.z, this.seatAt.z, follow, dt);
    } else {
      this.focus.x = damp(this.focus.x, x, follow, dt);
      this.focus.y = damp(this.focus.y, chest, follow * 1.6, dt);
      this.focus.z = damp(this.focus.z, z, follow, dt);
    }
    this.place(dt);
    this.lens(jog);
  }

  /**
   * The auto-follow. Left alone, the view lines up behind the way the feet are
   * going — but only while they go, and in proportion: walking away from the
   * lens counts in full, side-stepping for a little over half, and backing up
   * not at all, so `S` stays a step towards the viewer and never flips the
   * view round. The mouse wins every time: one touch and the follow starts
   * again from its delay.
   */
  private follow(f: Frame, dt: number): void {
    const a = TUNE.auto;
    // the mouse wins outright, not on a fade: any stirring of it stops the
    // follow where it stands and the delay starts again once it rests
    if (this.intro || this.swinging || this.held || this.stir > QUIET || f.wheel !== 0) {
      this.quiet = 0;
      this.auto = 0;
    } else this.quiet += dt;
    this.held = false;
    const speed = this.pace.length();
    // only under the player's own steam: shoved by the crowd, or carried on after letting go, is not a turn
    const steer = f.x !== 0 || f.z !== 0 ? 1 : 0;
    this.auto = approach(this.auto, this.quiet < a.delay ? 0 : steer * smooth(-0.6, 0.5, -f.z) * smooth(0.6, 1.6, speed), dt / a.blend);
    if (this.auto <= 0) return;
    // the lens belongs behind the travel, whose bearing is measured the way a heading is
    const err = angleTo(this.yaw, Math.atan2(this.pace.x, this.pace.y) + Math.PI);
    // a small gap eases shut; a wide one takes no tighter a turn than `radius` at this speed
    const rate = Math.min(Math.abs(err) / a.tau, speed / a.radius) * this.auto;
    this.yaw += Math.sign(err) * Math.min(Math.abs(err), rate * dt);
  }

  /** Walk back from the focus until the wheel's distance or a wall says stop. */
  private place(dt: number): void {
    const cp = Math.cos(this.pitch);
    const hx = Math.sin(this.yaw);
    const hz = Math.cos(this.yaw);
    const room = rayDistance(this.grid, this.focus.x, this.focus.z, hx, hz, this.want * cp, LENS_PAD) / cp;
    const allowed = Math.max(TUNE.dist.closest, room - LENS_PAD);
    const goal = Math.min(this.want, allowed);
    // in fast, so a wall never swallows the player; back out slowly — a jumped focus takes its camera with it
    if (this.jump) {
      this.jump = false;
      this.range = goal;
    } else {
      this.range = damp(this.range, goal, goal < this.range ? 0.04 : 0.7, dt);
    }
    this.camera.position.set(
      this.focus.x + hx * cp * this.range,
      this.focus.y + Math.sin(this.pitch) * this.range,
      this.focus.z + hz * cp * this.range,
    );
    if (this.camera.position.y < 0.35) this.camera.position.y = 0.35;
  }

  private lens(jog: number): void {
    const cam = this.camera;
    // pulled in close, it looks at the head instead of the chest
    const lift = 0.35 * smooth(2.4, TUNE.dist.closest, this.range);
    cam.lookAt(this.focus.x, this.focus.y + lift, this.focus.z);
    const fov = this.baseFov + JOG_FOV * jog;
    if (Math.abs(fov - cam.fov) > 0.02) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  }

}
