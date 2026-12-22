/**
 * The player: the only non-Gunther in the city. Where the feet are, how fast
 * they really move, which way the body faces, and whether it is on the chair.
 */
import * as THREE from 'three';
import type { Rng } from '../../lib/rng';
import { TUNE } from '../config';
import { clampToCity, moveWithSliding, overlaps, pushOut, standingOn, type ColliderGrid, type Disk } from '../collision';
import type { Frame } from '../input';
import { angleTo, approach, clamp, damp, dampAngle, smooth } from '../math';
import { blobShadow } from '../textures';
import { Pose, advance, apply, blend, locomotion, seated } from './animation';
import { buildPlayer, type PlayerModel } from './model';

export class Player {
  readonly group = new THREE.Group();
  /** the feet, on the ground. This is the vector the contract hands to the crowd. */
  readonly position = new THREE.Vector3();
  readonly model: PlayerModel;
  /** true from sitting down until standing up */
  seated = false;
  /** 0 → 1 while sitting down, back to 0 while standing up */
  sit = 0;
  /** metres/s the feet actually cover — a wall slows the gait with the body */
  speed = 0;
  /** radians, 0 = toward +Z */
  heading = 0;
  /** how many footfalls so far: the sound plays when it changes */
  steps = 0;
  /** something the head turns toward while the feet are still */
  lookTarget: { x: number; z: number } | null = null;

  private readonly grid: ColliderGrid;
  private readonly halfSize: number;
  /** how high the walkable surface is under a point — the city's curbs, not a flat 0 */
  private groundAt: (x: number, z: number) => number;
  /** the smoothed height under the feet: a curb is stepped down, not teleported */
  private groundY = 0;
  /** metres/s, up positive: non-zero only in the air */
  private vy = 0;
  /** true from take-off until the feet meet a surface */
  private air = false;
  /** seconds since the feet last had ground; a jump is still allowed while it is small */
  private since = 0;
  /** seconds a jump press stays valid while the feet are still falling */
  private queued = 0;
  /** true for the frame a jump leaves the ground, or a landing hits it: the sound plays on change */
  hops = 0;
  lands = 0;
  /** the baseline the chair puts the feet at (hips at cushion height) */
  private seatY = 0;
  private readonly rng: Rng;
  private readonly disk: Disk = { x: 0, z: 0, r: TUNE.radius };
  /** the step the city allows, handed back without a new object each frame */
  private readonly slid = { x: 0, z: 0 };
  /** the dark pool under the feet: a shadow that does not depend on the city's sun */
  private readonly pool: THREE.Mesh;
  /** where the feet stand when they are not on the chair */
  private readonly pos = { x: 0, z: 0 };
  private readonly seat = { x: 0, z: 0 };
  private readonly seatYaw = { v: 0 };
  private readonly standFrom = { x: 0, z: 0 };
  private course = 0;
  private phase = 0;
  private move = 0;
  /** 0 → 1 as the walk becomes a jog: the camera widens with it */
  jog = 0;
  private glance = 0;
  private beat = 0;
  private blinkIn = 3;
  private blinkT = -1;
  private readonly pose = new Pose();

  constructor(
    scene: THREE.Scene,
    grid: ColliderGrid,
    halfSize: number,
    groundAt: (x: number, z: number) => number,
    spawn: THREE.Vector3,
    heading: number,
    rng: Rng,
  ) {
    this.grid = grid;
    this.halfSize = halfSize;
    this.groundAt = groundAt;
    this.rng = rng;
    this.model = buildPlayer();
    this.group.add(this.model.group);
    this.pool = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 1.15).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: blobShadow(), transparent: true, opacity: 0.85, depthWrite: false }),
    );
    this.groundY = groundAt(spawn.x, spawn.z);
    this.pool.position.y = this.groundY + 0.03;
    this.pool.renderOrder = 1;
    this.group.add(this.pool);
    scene.add(this.group);
    this.pos.x = spawn.x;
    this.pos.z = spawn.z;
    clampToCity(this.pos, TUNE.radius, halfSize);
    // the city promises a clear spawn; this is for the day it is wrong
    this.disk.x = this.pos.x;
    this.disk.z = this.pos.z;
    pushOut(this.grid, this.disk);
    this.pos.x = this.disk.x;
    this.pos.z = this.disk.z;
    this.position.set(this.pos.x, this.groundY, this.pos.z);
    this.heading = this.course = heading;
    this.standFrom.x = this.pos.x;
    this.standFrom.z = this.pos.z;
    this.tick({ x: 0, z: 0, jog: false } as Frame, 0, 0, heading);
  }

  /**
   * The up-and-down of the feet: gravity, a jump with a little grace on both
   * sides of a ledge, kerbs stepped, benches stood on. `under` is the street.
   */
  private vertical(f: Frame, dt: number, under: number): void {
    const J = TUNE.jump;
    const floor = Math.max(under, standingOn(this.grid, this.pos.x, this.pos.z, this.groundY + J.step));
    this.queued = f.jump ? J.buffer : Math.max(0, this.queued - dt);
    if (!this.air) {
      this.since = 0;
      if (floor < this.groundY - J.step) {
        // walked off a ledge the feet cannot step down: fall, but a jump is still allowed for a moment
        this.air = true;
        this.vy = 0;
      } else {
        this.groundY = damp(this.groundY, floor, 16, dt);
        if (Math.abs(this.groundY - floor) < 0.004) this.groundY = floor;
      }
    }
    if (this.air) this.since += dt;
    if (this.queued > 0 && this.since <= J.coyote && !(this.air && this.vy > 0)) {
      this.air = true;
      this.vy = J.v;
      this.since = J.coyote + 1;
      this.queued = 0;
      this.hops++;
    }
    if (this.air) {
      const vy = this.vy - J.g * dt;
      const next = this.groundY + vy * dt;
      this.vy = vy;
      if (vy <= 0 && next <= floor) {
        this.groundY = floor;
        this.vy = 0;
        this.air = false;
        this.lands++;
      } else {
        this.groundY = next;
      }
    }
  }

  /**
   * A shove from other people or a cab: it moves the feet, but never through
   * a wall — the same sliding the walk gets.
   */
  nudge(dx: number, dz: number): void {
    if (this.seated || (!dx && !dz)) return;
    const len = Math.hypot(dx, dz);
    const k = len > 0.35 ? 0.35 / len : 1;
    this.disk.x = this.pos.x;
    this.disk.z = this.pos.z;
    this.grid.feet = this.groundY;
    const to = moveWithSliding(this.grid, this.disk, dx * k, dz * k, this.slid);
    this.grid.feet = -Infinity;
    this.pos.x = to.x;
    this.pos.z = to.z;
  }

  /** metres above the street: 0 on the ground. The camera and the shadow read it. */
  get lift(): number {
    return Math.max(0, this.groundY - this.groundAt(this.pos.x, this.pos.z));
  }

  /**
   * One step. `camYaw` is the camera's orbit angle, which is what "forward"
   * means to the person at the keyboard.
   */
  tick(f: Frame, dt: number, t: number, camYaw: number): void {
    this.sit = approach(this.sit, this.seated ? 1 : 0, dt / (this.seated ? TUNE.chair.sitTime : TUNE.chair.standTime));

    // --- what the input asks for ---
    const len = Math.hypot(f.x, f.z);
    const held = !this.seated && len > 1e-3;
    const want = held ? len * (f.jog ? TUNE.jog : TUNE.walk) : 0;
    this.speed = damp(this.speed, want, want > this.speed ? TUNE.speedUp : TUNE.speedDown, dt);
    if (held) {
      // input x is screen-right and z screen-backward; both are re-said in the world's terms
      const wx = Math.sin(camYaw) * f.z + Math.cos(camYaw) * f.x;
      const wz = Math.cos(camYaw) * f.z - Math.sin(camYaw) * f.x;
      this.course = dampAngle(this.course, Math.atan2(wx, wz), TUNE.course, dt);
    }
    this.heading = dampAngle(this.heading, this.seated ? this.seatYaw.v : this.course, TUNE.turn, dt);

    // --- what the city allows ---
    const ox = this.pos.x;
    const oz = this.pos.z;
    let step = 0;
    // the low props under the feet stop being walls: a bench is cleared by a body that is above it
    this.grid.feet = this.groundY;
    if (this.speed > 1e-3 && !this.seated) {
      // on a big change of direction the feet wait for the hips: pivot first, then go
      const go = 0.2 + 0.8 * Math.max(0, Math.cos(this.course - this.heading));
      step = this.speed * go * dt;
      this.disk.x = this.pos.x;
      this.disk.z = this.pos.z;
      const step2d = moveWithSliding(this.grid, this.disk, Math.sin(this.course) * step, Math.cos(this.course) * step, this.slid);
      this.pos.x = step2d.x;
      this.pos.z = step2d.z;
    }
    this.grid.feet = -Infinity;
    clampToCity(this.pos, TUNE.radius, this.halfSize);
    const travelled = Math.hypot(this.pos.x - ox, this.pos.z - oz);
    // a wall that ate most of the step slows the gait with the body
    if (step > 0 && travelled < step * 0.5) this.speed = damp(this.speed, dt > 0 ? travelled / dt : 0, 0.05, dt);

    // --- gait follows the ground, not the keys ---
    this.phase = advance(this.phase, this.air ? 0 : this.speed, this.jog, dt);
    // two footfalls to every cycle: each time the phase crosses a half-turn, a shoe lands
    const beat = Math.floor(this.phase / Math.PI);
    if (beat !== this.beat && this.speed > 0.6) this.steps++;
    this.beat = beat;
    this.move = damp(this.move, clamp(this.speed / TUNE.walk, 0, 1), 0.13, dt);
    this.jog = damp(this.jog, clamp((this.speed - TUNE.walk) / (TUNE.jog - TUNE.walk), 0, 1), 0.25, dt);

    // --- where the body is: the feet, or part-way to the chair ---
    const sx = smooth(0.15, 0.45, this.sit);
    const bx = this.pos.x + (this.seat.x - this.pos.x) * sx;
    const bz = this.pos.z + (this.seat.z - this.pos.z) * sx;
    // the ground follows: curbs step, and the chair lifts the baseline to the cushions
    const under = this.groundAt(bx, bz);
    if (this.seated || this.sit > 0) {
      this.air = false;
      this.vy = 0;
      this.groundY = damp(this.groundY, under + (this.seatY - under) * sx, 12, dt);
    } else {
      this.vertical(f, dt, under);
    }
    this.position.set(bx, this.groundY, bz);

    // --- the small things that make it a person ---
    const idle = 1 - this.move * 0.6;
    const wander = 0.35 * Math.sin(t * 0.37) * Math.sin(t * 0.23) * idle;
    const look = this.lookTarget
      ? clamp(angleTo(this.heading, Math.atan2(this.lookTarget.x - this.position.x, this.lookTarget.z - this.position.z)), -0.9, 0.9)
      : wander;
    this.glance = damp(this.glance, this.seated ? 0 : look, 0.25, dt);

    this.blinkIn -= dt;
    if (this.blinkIn <= 0) {
      this.blinkT = 0;
      this.blinkIn = this.rng.range(2.4, 5.5);
    }
    let blink = 1;
    if (this.blinkT >= 0) {
      this.blinkT += dt;
      const u = Math.min(1, this.blinkT / 0.14);
      blink = 1 - 0.88 * Math.sin(Math.PI * u);
      if (u >= 1) this.blinkT = -1;
    }

    // --- pose ---
    const pose = this.pose;
    locomotion(pose.walk, this.phase, this.move, this.jog, t, this.glance);
    const { x, y, z } = this.position;
    // on the chair only the shoes reach the floor, so the pool shrinks and slides out to them
    const px = x + Math.sin(this.heading) * 0.5 * sx;
    const pz = z + Math.cos(this.heading) * 0.5 * sx;
    // the shadow stays on whatever is below: the bench while standing on it, the street while above it
    const lift = this.air ? this.groundY - this.groundAt(px, pz) : 0;
    this.pool.position.set(px, (this.air ? this.groundAt(px, pz) : this.groundY) + 0.03, pz);
    this.pool.scale.setScalar((1 - 0.45 * sx) * Math.max(0.5, 1 - 0.4 * lift));
    if (this.sit > 0) {
      seated(pose.seat, t);
      blend(pose.out, pose.walk, pose.seat, this.sit * this.sit * (3 - 2 * this.sit));
      apply(this.model, pose.out, x, y, z, this.heading, blink);
    } else {
      apply(this.model, pose.walk, x, y, z, this.heading, blink);
    }
  }

  /**
   * Sit on the seat at (x, z), facing `yaw`, with the feet's baseline at `y`
   * (the cushion top minus the hip height — the pose puts the hips at
   * `y + SEAT_HIPS`). The feet remember where they came from: `standUp` puts
   * them back there when the front is blocked.
   */
  sitDown(x: number, z: number, yaw: number, y = 0): void {
    this.standFrom.x = this.pos.x;
    this.standFrom.z = this.pos.z;
    this.seat.x = x;
    this.seat.z = z;
    this.seatYaw.v = yaw;
    this.seatY = y;
    this.seated = true;
  }

  /** Leave the chair: step off in front of it, unless something stands there. */
  standUp(): void {
    if (!this.seated) return;
    this.seated = false;
    // still facing the way the chair faces, until the keys say otherwise
    this.course = this.seatYaw.v;
    const { x, z } = this.seat;
    const dx = Math.sin(this.seatYaw.v) * TUNE.chair.standOff;
    const dz = Math.cos(this.seatYaw.v) * TUNE.chair.standOff;
    const spots: ReadonlyArray<readonly [number, number]> = [
      [x + dx, z + dz],
      [x - dx, z - dz],
      [x + dz, z - dx],
      [x - dz, z + dx],
      [this.standFrom.x, this.standFrom.z],
      [x, z],
    ];
    for (const [sx, sz] of spots) {
      if (this.canStand(sx, sz)) {
        this.pos.x = sx;
        this.pos.z = sz;
        break;
      }
    }
  }

  /** Is there pavement to stand on at (x, z)? Inside the city, clear of every box. */
  canStand(x: number, z: number): boolean {
    const r = TUNE.radius;
    return Math.abs(x) <= this.halfSize - r && Math.abs(z) <= this.halfSize - r && !overlaps(this.grid, x, z, r);
  }

  /**
   * `?debug` only: the feet are somewhere else, standing still. Only called
   * where `canStand` already said yes — the edge of the city still counts.
   */
  /** Turn to face a compass bearing at once (the way a heading is measured). */
  face(heading: number): void {
    this.heading = this.course = heading;
  }

  /** The height of the floor from here on: the street's, or a room's. */
  setGround(fn: (x: number, z: number) => number): void {
    this.groundAt = fn;
  }

  warpTo(x: number, z: number): void {
    this.pos.x = x;
    this.pos.z = z;
    clampToCity(this.pos, TUNE.radius, this.halfSize);
    this.groundY = this.groundAt(this.pos.x, this.pos.z);
    this.air = false;
    this.vy = 0;
    this.speed = 0;
    this.move = 0;
    this.jog = 0;
  }
}
