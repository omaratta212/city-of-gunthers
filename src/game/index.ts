/**
 * City of Gunthers — the player and the play.
 *
 * main.ts builds the city and the crowd and hands them to `createGame`. This
 * module adds the one ordinary person in it, the camera over their shoulder,
 * the coffees standing on the pavement, and the chalkboard that says what to
 * do. Everything it knows about the city comes through the contract.
 */
import * as THREE from 'three';
import type { Game, GameContext, GuntherInfo, Poi } from '../contracts';
import { createRng } from '../lib/rng';
import { CityAudio } from './audio';
import { CameraRig } from './camera';
import { ColliderGrid, rayDistance } from './collision';
import { TUNE } from './config';
import { Input } from './input';
import { Mugs } from './mugs';
import { Perf } from './perf';
import { Player } from './player';
import { SEAT_HIPS } from './player/animation';
import { placementInput, placeMugs } from './placement';
import { couchAtHand, findSeat, placeAt, type Seat } from './quests';
import { Hud } from './ui/hud';

/** Three streams off the one seed, so a blink can never move a coffee. */
const STREAM = { place: 0x9e3779b9, body: 0x85ebca6b, sound: 0xc2b2ae35 } as const;
/** The first place-name waits for the title card to be well gone. */
const FIRST_TOAST = 1.5;
/** After standing up the couch keeps quiet this long, so one press of E is not read as two. */
const SETTLE = 0.6;

export function createGame(ctx: GameContext): Game {
  const { scene, camera, renderer, ui, world, crowd } = ctx;
  const flags = new URLSearchParams(location.search);
  /** `?top` — the stub game's plan view, kept so a build can be photographed without the player camera */
  const plan = flags.has('top');
  /** `?debug` — keys that put the player beside a coffee, the couch, or the one Gunther nobody can find */
  const debug = flags.has('debug');
  const grid = new ColliderGrid(world.colliders);
  const player = new Player(scene, grid, world.halfSize, world.groundAt, world.spawn, 0, createRng(ctx.seed ^ STREAM.body));
  const rig = new CameraRig(camera, grid);
  const placeIn = placementInput(world, grid);
  const placed = placeMugs(createRng(ctx.seed ^ STREAM.place), placeIn);
  const mugs = new Mugs(placed, world.groundAt);
  if (debug) {
    // dev-only, loaded only under ?debug: every mug clear of colliders and walkable-to from the spawn
    void import('./selfcheck').then(({ checkMugs }) => {
      const rep = checkMugs(placeIn, grid, placed, world.spawn);
      (window as unknown as { __mugCheck: unknown }).__mugCheck = { ...rep, spots: placed.map((p) => ({ x: p.x, z: p.z })) };
      const ok = rep.faults.length === 0 && rep.unreachable.length === 0;
      console[ok ? 'info' : 'error'](`[debug] mugs: ${rep.total} placed, ${rep.faults.length} faults, ${rep.unreachable.length} unreachable (${rep.cells} walkable cells)`, rep);
    });
  }
  const audio = new CityAudio(createRng(ctx.seed ^ STREAM.sound));
  const hud = new Hud(ui, world.colliders, world.halfSize, mugs.total);
  const perf =
    flags.has('perf') || debug
      ? new Perf(renderer, ui, [player.group, mugs.group], debug ? 'debug: [ ] coffees · C couch · O the odd one' : '')
      : null;
  scene.add(mugs.group);

  // --- the day so far ---
  let begun = false;
  /** the Gunther with the note over their head */
  let speaker: GuntherInfo | null = null;
  /** the couch the player is on */
  let couch: Poi | null = null;
  let foundOdd = false;
  let cardFull = false;
  /** the last place whose name went up, so it does not go up twice on one visit */
  let announced: Poi | null = null;
  let toastAt = -Infinity;
  let stoodAt = -Infinity;
  /** seconds of play: it stands still while the title card is up */
  let play = 0;
  let steps = 0;
  let muted = false;
  let hidden = false;
  /** `?debug`: the coffee the [ and ] keys last landed on */
  let warpMug = 0;
  const seat: Seat = { x: 0, y: 0, z: 0, yaw: 0 };
  const scratch = new THREE.Vector3();
  const input = new Input(renderer.domElement, () => hud.begin());
  input.warpKeys = debug;
  if (plan) {
    // the plan view wants nothing on the board and no day running behind it
    hud.setBlank(true);
  }

  // The day waits with the player: main.ts holds the world's dt at 0 until
  // `started`, so the sun and the fountain hold, and the clock on the board
  // does not jump the moment the title card comes down.

  function begin(): void {
    if (begun) return;
    begun = true;
    input.started = true;
    audio.wake();
    rig.begin();
    if (!plan) input.lock();
  }

  function endTalk(): void {
    speaker = null;
    crowd.setTalking(null);
    player.lookTarget = null;
    hud.setBubble(null);
  }

  function startTalk(g: GuntherInfo): void {
    speaker = g;
    crowd.setTalking(g.id, player.position);
    player.lookTarget = g.position;
    hud.setBubble(crowd.lineFor(g.id), g.isOddOne);
    audio.pop(false);
    if (g.isOddOne && !foundOdd) {
      foundOdd = true;
      hud.setQuest('odd', true);
      hud.banner('You found him', 'The Gunther who stopped bleaching. Do not tell the others.');
      audio.fanfare();
      allDone();
    }
  }

  function sitDown(poi: Poi): void {
    if (speaker) endTalk();
    findSeat(world.colliders, poi, player.position.x, player.position.z, seat);
    player.sitDown(seat.x, seat.z, seat.yaw, seat.y - SEAT_HIPS); // hips land on the cushions
    rig.sit(seat.x, seat.y, seat.z, seat.yaw);
    document.body.dataset.sitting = '1';
    crowd.stare(player.position); // every on-foot Gunther within 40 m stops and faces you
    couch = poi;
    audio.sit();
  }

  function standUp(): void {
    player.standUp();
    rig.stand();
    delete document.body.dataset.sitting;
    crowd.stare(null);
    couch = null;
    stoodAt = play;
    audio.stand();
  }

  /** Both lines on the board are ticked. */
  function allDone(): void {
    if (!(foundOdd && cardFull)) return;
    window.setTimeout(() => hud.toast('Nothing left to do. <b>Have a sit.</b>'), 5600);
  }

  /** Keep the note over the speaker's head, and take it down when a wall is in the way. */
  function hangNote(): void {
    const who = speaker;
    if (!who) return;
    scratch.set(who.position.x, who.position.y + who.height + 0.25, who.position.z);
    const cx = camera.position.x;
    const cz = camera.position.z;
    const dx = scratch.x - cx;
    const dz = scratch.z - cz;
    const reach = Math.hypot(dx, dz);
    const clear = reach > 0.01 && rayDistance(grid, cx, cz, dx / reach, dz / reach, reach, 0) >= reach - 0.05;
    scratch.project(camera);
    const view = hud.viewport;
    hud.pointBubble((scratch.x * 0.5 + 0.5) * view.width, (-scratch.y * 0.5 + 0.5) * view.height, clear && scratch.z < 1);
  }

  /**
   * `?debug` only: stand somewhere the game is about to be checked from. The mug
   * warps stay outside the pickup radius — collecting still needs the walk.
   */
  function warp(key: string | null): void {
    if (!key || !begun || couch) return;
    if (speaker) endTalk();
    const stand = (x: number, z: number): boolean => {
      // a step from the thing, in whichever direction has pavement
      for (const [ox, oz] of [[1.8, 0], [-1.8, 0], [0, 1.8], [0, -1.8]] as const) {
        if (player.canStand(x + ox, z + oz)) {
          player.warpTo(x + ox, z + oz);
          rig.jumpNow();
          return true;
        }
      }
      return false;
    };
    if (key === 'KeyC') {
      const sofa = world.pois.find((poi) => poi.kind === 'couch');
      if (sofa && stand(sofa.position.x, sofa.position.z)) hud.toast(`debug &rarr; ${sofa.name}`);
    } else if (key === 'KeyO') {
      const odd = crowd.gunthers.find((g) => g.isOddOne);
      if (odd && stand(odd.position.x, odd.position.z)) hud.toast('debug &rarr; the odd one. Do not tell the others.');
    } else {
      // [ and ] step through the coffees in spawn order
      const step = key === 'BracketRight' ? 1 : -1;
      let i = warpMug;
      do {
        i = (i + step + mugs.total) % mugs.total;
      } while (!mugs.standing(i) && i !== warpMug);
      if (mugs.standing(i)) {
        warpMug = i;
        const at = mugs.spots[i];
        if (stand(at.x, at.z)) hud.toast(`debug &rarr; coffee ${i + 1} / ${mugs.total}`);
      }
    }
  }

  function update(dt: number, elapsed: number): void {
    perf?.start();
    const f = input.read();
    const dbg = perf ? input.debug() : '';
    const p = player.position;

    if (plan) {
      // the plan view the stub game had: straight down over the middle of town
      camera.position.set(0, world.halfSize * 1.6, 0.01);
      camera.lookAt(0, 1.5, 0);
      camera.fov = 60;
      camera.updateProjectionMatrix();
    }

    if (!begun) {
      // the title card is up: the clock stands still and the city turns slowly behind it
      player.tick(f, dt, elapsed, rig.behind);
      mugs.update(dt, elapsed, Infinity, Infinity);
      if (!plan) rig.update(f, dt, p.x, p.y, p.z, 0);
      perf?.end();
      return;
    }
    play += dt;
    warp(debug ? input.takeWarp() : null);

    if (f.mute) {
      muted = !muted;
      audio.setMuted(muted);
      hud.setMuted(muted);
      hud.toast(muted ? 'Sound <b>off</b>' : 'Sound <b>on</b>');
    }
    if (f.hud) {
      hidden = !hidden;
      hud.setHidden(hidden);
    }

    // --- on the couch: E, or any step, gets the player off it ---
    let ask: string | null = null;
    if (couch) {
      if (f.interact || f.x !== 0 || f.z !== 0) standUp();
      else ask = 'stand up';
    }

    player.tick(f, dt, play, rig.behind);
    if (player.steps !== steps) {
      steps = player.steps;
      audio.step(player.jog, steps & 1);
    }

    // --- coffees ---
    if (mugs.update(dt, elapsed, p.x, p.z) >= 0) {
      audio.mug(mugs.collected - 1);
      hud.setMugs(mugs.collected);
      if (mugs.collected === mugs.total && !cardFull) {
        cardFull = true;
        hud.setQuest('mugs', true);
        hud.banner('The card is full', `${mugs.total} coffees, no spills. You are officially a regular.`);
        audio.fanfare();
        allDone();
      }
    }

    // --- people ---
    if (!couch) {
      if (speaker) {
        const dx = p.x - speaker.position.x;
        const dz = p.z - speaker.position.z;
        if (f.cancel || dx * dx + dz * dz > TUNE.talk.leave * TUNE.talk.leave) endTalk();
        else if (f.interact) {
          hud.setBubble(crowd.lineFor(speaker.id), speaker.isOddOne);
          audio.pop(true);
        }
      } else {
        const sofa = play - stoodAt > SETTLE ? couchAtHand(world.pois, p.x, p.z) : null;
        const near = sofa ? null : crowd.nearest(player.position, TUNE.talk.reach);
        if (sofa) {
          ask = 'sit on the couch';
          if (f.interact) sitDown(sofa);
        } else if (near) {
          ask = `talk to ${near.title}`;
          if (f.interact) startTalk(near);
        }
      }
    }

    // --- places ---
    const here = placeAt(world.pois, p.x, p.z);
    if (!here) announced = null;
    else if (here !== announced && play > FIRST_TOAST && play - toastAt > TUNE.toast) {
      announced = here;
      toastAt = play;
      hud.arrive(here.name);
      audio.toast();
    }

    rig.update(f, dt, p.x, p.y, p.z, player.jog);
    hangNote();
    if (plan) {
      // plan view: the camera stays overhead whatever the rig just did
      camera.position.set(0, world.halfSize * 1.6, 0.01);
      camera.lookAt(0, 1.5, 0);
    }
    if (perf) {
      const near = crowd.nearest(player.position, Infinity);
      const mug = mugs.nearestTo(p.x, p.z);
      perf.at(
        p.x,
        p.z,
        player.heading,
        rig.behind,
        dbg,
        near
          ? `citizen ${(p.distanceTo(near.position) * 10 | 0) / 10} m (${near.position.x.toFixed(1)}, ${near.position.z.toFixed(1)})`
          : 'citizen —',
        mug ? `mug ${(Math.hypot(mug.x - p.x, mug.z - p.z) * 10 | 0) / 10} m (${mug.x.toFixed(1)}, ${mug.z.toFixed(1)})` : 'mug —',
      );
    }
    hud.setPrompt(ask);
    hud.setClock(world.timeOfDay() * 24);
    hud.drawMap(p.x, p.z, player.heading);
    perf?.end();
  }

  hud.onBegin(begin);
  // the time at load, and no later until the card goes down: the clock waits with the player
  hud.setClock(world.timeOfDay() * 24);
  return {
    playerPosition: player.position,
    get started() { return begun; },
    update,
  };
}
