/**
 * The third-person camera: an orbit the mouse drives, a distance the wheel
 * sets, and a spot the city is allowed to veto. Nothing here allocates per
 * frame — the numbers live in fields and only meet a Vector3 at the end.
 */
import * as THREE from 'three';
import { TUNE } from './config';
import { rayDistance, type ColliderGrid } from './collision';
import type { Frame } from './input';
import { clamp, damp, dampAngle, smooth } from './math';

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

  /** Put the lens where it belongs for this frame. `jog` runs 0 → 1. */
  update(f: Frame, dt: number, x: number, y: number, z: number, jog: number): void {
    const cam = this.camera;
    cam.up.set(0, 1, 0);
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
    }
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
