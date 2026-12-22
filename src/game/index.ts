/**
 * City of Gunthers — the player and the play.
 *
 * main.ts builds the city and the crowd and hands them to `createGame`. This
 * module adds the one ordinary person in it, the camera over their shoulder,
 * the coffees standing on the pavement, and the chalkboard that says what to
 * do. Everything it knows about the city comes through the contract.
 */
import * as THREE from 'three';
import type { Game, GameContext, CitizenInfo, Poi } from '../contracts';
import { createRng } from '../lib/rng';
import { CityAudio } from './audio';
import { CameraRig } from './camera';
import { ColliderGrid, rayDistance } from './collision';
import { TUNE } from './config';
import { buildCafe, ROOM, type CafeRoom } from './inside';
import { Input } from './input';
import { Mugs } from './mugs';
import { DOOR_OUT } from '../world/plan';
import { Perf } from './perf';
import { Player } from './player';
import { SEAT_HIPS } from './player/animation';
import { placementInput, placeMugs } from './placement';
import { seatAtHand, findSeat, placeAt, type Seat } from './quests';
import { Hud } from './ui/hud';

/** Three streams off the one seed, so a blink can never move a coffee. */
const STREAM = { place: 0x9e3779b9, body: 0x85ebca6b, sound: 0xc2b2ae35 } as const;
/** The first place-name waits for the title card to be well gone. */
const FIRST_TOAST = 1.5;
/** After standing up the chair keeps quiet this long, so one press of E is not read as two. */
const SETTLE = 0.6;
/** A café's "go into" spot sits DOOR_OUT (see world/plan) from its door; walking in asks for less. */
/** metres out from the door, and metres off its centreline, that still count as at the door */
const DOOR_AT = 1;
const DOOR_HALF = 0.9;

/**
 * True when the player is walking into this café's door. Walking in is how you
 * get in, as walking out is how you leave — but it has to be into the door:
 * the "go into" reach runs onto the pavement, and someone passing along it
 * stays outdoors.
 */
function walksInto(cafe: Poi, x: number, z: number, fx: number, fz: number, yaw: number): boolean {
  const ox = cafe.out?.x ?? 0;
  const oz = cafe.out?.z ?? 1;
  // the keys as a direction in the city, worked out the way the player's own step is
  const wx = Math.sin(yaw) * fz + Math.cos(yaw) * fx;
  const wz = Math.cos(yaw) * fz - Math.sin(yaw) * fx;
  if (wx * ox + wz * oz > -0.6) return false; // not headed in: alongside it, or away from it
  const dx = x - (cafe.position.x - ox * DOOR_OUT);
  const dz = z - (cafe.position.z - oz * DOOR_OUT);
  return dx * ox + dz * oz < DOOR_AT && Math.abs(dx * oz - dz * ox) < DOOR_HALF;
}

export function createGame(ctx: GameContext): Game {
  const { scene, camera, renderer, ui, world, crowd } = ctx;
  const flags = new URLSearchParams(location.search);
  /** `?top` — the stub game's plan view, kept so a build can be photographed without the player camera */
  const plan = flags.has('top');
  /** `?debug` — keys that put the player beside a coffee, the chair, or the one Gunther nobody can find */
  const debug = flags.has('debug');
  const grid = new ColliderGrid([...world.colliders, ...world.props]);
  const player = new Player(scene, grid, world.halfSize, world.groundAt, world.spawn, 0, createRng(ctx.seed ^ STREAM.body));
  // The lens only ever meets walls: a bench or a lamp at foot height never pulls it in
  const lensGrid = new ColliderGrid(world.colliders);
  const rig = new CameraRig(camera, lensGrid);
  const placeIn = placementInput(world, grid);
  const placed = placeMugs(createRng(ctx.seed ^ STREAM.place), placeIn);
  // The town's coffees: most stand on the street, a few are kept inside cafés (picked by seed)
  const TOTAL = placed.length;
  const KEPT = Math.min(4, TOTAL >> 1);
  const mugs = new Mugs(placed.slice(0, TOTAL - KEPT), world.groundAt);
  const cafes = world.pois.filter((poi) => poi.kind === 'cafe');
  const keepsOne = new Set<number>();
  {
    const r = createRng(ctx.seed ^ 0xca5e);
    while (keepsOne.size < Math.min(KEPT, cafes.length)) keepsOne.add(Math.floor(r.next() * cafes.length));
  }
  /** coffees already taken from inside cafés */
  const emptied = new Set<number>();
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
  const hud = new Hud(ui, world.colliders, world.halfSize, TOTAL);
  const perf =
    flags.has('perf') || debug
      ? new Perf(renderer, ui, [player.group, mugs.group], debug ? 'debug: [ ] coffees · K café coffee · C chair · O the odd one' : '')
      : null;
  scene.add(mugs.group);

  // --- the day so far ---
  let begun = false;
  /** the Gunther with the note over their head */
  let speaker: CitizenInfo | null = null;
  /** lines heard from this speaker: the third E says goodbye */
  let heard = 0;
  /** scratch: the shove from the crowd this frame */
  const shove = { x: 0, z: 0 };
  /** the chair the player is on */
  let chair: Poi | null = null;
  let foundOdd = false;
  let cardFull = false;
  /** the café the player is in, if any */
  /** a door was just used: snap the camera once the feet have moved */
  let jumpNext = false;
  let room: CafeRoom | null = null;
  let roomIdx = -1;
  /** the door just used: walking in there again waits until the player has stepped clear of it */
  let doorLatch = -1;
  const outside = { background: null as THREE.Scene['background'] };
  /** coffees in hand: the street's and the cafés' */
  const have = (): number => mugs.collected + emptied.size;
  /** the last place whose name went up, so it does not go up twice on one visit */
  let announced: Poi | null = null;
  let toastAt = -Infinity;
  let stoodAt = -Infinity;
  /** seconds of play: it stands still while the title card is up */
  let play = 0;
  let steps = 0;
  let hops = 0;
  let lands = 0;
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

  function startTalk(g: CitizenInfo, line?: string): void {
    speaker = g;
    heard = 1;
    if (!room) crowd.setTalking(g.id, player.position);
    player.lookTarget = g.position;
    hud.setBubble(line ?? crowd.lineFor(g.id), g.isOddOne);
    audio.pop(false);
    if (g.isOddOne && !foundOdd) {
      foundOdd = true;
      hud.setQuest('odd', true);
      hud.banner('You found him', 'The Gunther who stopped bleaching. Do not tell the others.');
      audio.fanfare();
      allDone();
    }
  }

  function enterCafe(idx: number): void {
    const poi = cafes[idx];
    if (speaker) endTalk();
    room = buildCafe((ctx.seed * 2654435761 + idx * 40503) >>> 0, poi.name, keepsOne.has(idx) && !emptied.has(idx));
    roomIdx = idx;
    doorLatch = idx;
    scene.add(room.group);
    world.group.visible = false;
    ctx.crowd.group.visible = false;
    mugs.group.visible = false;
    outside.background = scene.background;
    scene.background = new THREE.Color(0x2b1f18);
    grid.swap(room.solids);
    lensGrid.swap(room.solids.filter((b) => b.top === undefined));
    player.setGround(() => 0);
    player.warpTo(room.entry.x, room.entry.z);
    player.face(Math.PI); // into the room: the door is on the +z wall
    rig.face(0, TUNE.pitch.start); // and the view comes with you: in the doorway, looking down the room
    jumpNext = true; // the body reaches `position` on the next tick: the lens follows then
    audio.door();
    hud.arrive(poi.name);
  }

  function leaveCafe(): void {
    if (!room) return;
    if (speaker) endTalk();
    const poi = cafes[roomIdx];
    scene.remove(room.group);
    room.dispose();
    room = null;
    doorLatch = roomIdx;
    grid.swap([...world.colliders, ...world.props]);
    lensGrid.swap(world.colliders);
    player.setGround(world.groundAt);
    world.group.visible = true;
    ctx.crowd.group.visible = true;
    mugs.group.visible = true;
    scene.background = outside.background;
    const out = poi.out ?? { x: 0, z: 1 };
    player.warpTo(poi.position.x + out.x * 0.4, poi.position.z + out.z * 0.4);
    player.face(Math.atan2(out.x, out.z));
    rig.face(Math.atan2(out.x, out.z) + Math.PI, TUNE.pitch.start); // over the doorstep, looking out
    jumpNext = true; // the body reaches `position` on the next tick: the lens follows then
    audio.door();
  }

  /** one more coffee in hand, from wherever it came */
  function gotOne(): void {
    audio.mug(have() - 1);
    hud.setMugs(have());
    if (have() === TOTAL && !cardFull) {
      cardFull = true;
      hud.setQuest('mugs', true);
      hud.banner('The card is full', `${TOTAL} coffees, no spills. You are officially a regular.`);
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
    chair = poi;
    audio.sit();
  }

  function standUp(): void {
    player.standUp();
    rig.stand();
    delete document.body.dataset.sitting;
    crowd.stare(null);
    chair = null;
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
    const clear = reach > 0.01 && rayDistance(lensGrid, cx, cz, dx / reach, dz / reach, reach, 0) >= reach - 0.05;
    scratch.project(camera);
    const view = hud.viewport;
    hud.pointBubble((scratch.x * 0.5 + 0.5) * view.width, (-scratch.y * 0.5 + 0.5) * view.height, clear && scratch.z < 1);
  }

  /**
   * `?debug` only: stand somewhere the game is about to be checked from. The mug
   * warps stay outside the pickup radius — collecting still needs the walk.
   */
  function warp(key: string | null): void {
    if (!key || !begun || chair) return;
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
    if (key === 'KeyK') {
      // the next café door (in town order) whose coffee is still inside
      const at = [...keepsOne].filter((i) => !emptied.has(i));
      const i = at[0];
      if (i !== undefined) {
        // on the doorstep itself: two doors can be a few metres apart, and E takes the nearest
        player.warpTo(cafes[i].position.x, cafes[i].position.z);
        rig.jumpNow();
        hud.toast(`debug &rarr; ${cafes[i].name}`);
      }
    } else if (key === 'KeyC') {
      const chairPoi = world.pois.find((poi) => poi.kind === 'seat');
      if (chairPoi && stand(chairPoi.position.x, chairPoi.position.z)) hud.toast(`debug &rarr; ${chairPoi.name}`);
    } else if (key === 'KeyO') {
      const odd = crowd.citizens.find((g) => g.isOddOne);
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

    // --- on the chair: E, or any step, gets the player off it ---
    let ask: string | null = null;
    if (chair) {
      if (f.interact || f.x !== 0 || f.z !== 0) standUp();
      else ask = 'stand up';
    }

    player.tick(f, dt, play, rig.behind);
    if (jumpNext) {
      jumpNext = false;
      rig.jumpNow();
    }
    // citizens and cabs ease the player aside; walls still get the last word
    if (!speaker && !room) {
      shove.x = 0;
      shove.z = 0;
      crowd.bump(player.position.x, player.position.z, TUNE.radius, shove);
      if (shove.x || shove.z) player.nudge(shove.x, shove.z);
    }
    if (player.steps !== steps) {
      steps = player.steps;
      audio.step(player.jog, steps & 1);
    }
    if (player.hops !== hops) {
      hops = player.hops;
      audio.hop();
    }
    if (player.lands !== lands) {
      lands = player.lands;
      audio.land();
    }

    // --- coffees ---
    if (!room && mugs.update(dt, elapsed, p.x, p.z) >= 0) gotOne();
    if (room) {
      room.update(dt, elapsed);
      if (room.mug && room.mug.update(dt, elapsed, p.x, p.z) >= 0) {
        emptied.add(roomIdx);
        gotOne();
      }
    }

    // --- people ---
    if (!chair) {
      if (speaker) {
        const dx = p.x - speaker.position.x;
        const dz = p.z - speaker.position.z;
        if (f.cancel || dx * dx + dz * dz > TUNE.talk.leave * TUNE.talk.leave) endTalk();
        else if (f.interact) {
          if (heard >= 3) endTalk();
          else {
            heard++;
            hud.setBubble(room ? room.say(heard) : crowd.lineFor(speaker.id), speaker.isOddOne);
            audio.pop(true);
          }
        } else ask = heard >= 3 ? 'say goodbye' : 'ask again';
      } else {
        if (room) {
          // inside: the barista, and the door
          const b = room.barista.position;
          const toDoor = Math.hypot(p.x - room.doorX, p.z - ROOM.d / 2);
          if (p.z > ROOM.d / 2 + 0.25) leaveCafe();
          else if (Math.hypot(p.x - b.x, p.z - b.z) < TUNE.talk.reach + 0.4) {
            ask = 'talk to Gunther';
            if (f.interact) startTalk(room.barista, room.say(0));
          } else if (toDoor < 1.8) {
            ask = 'go out';
            if (f.interact) leaveCafe();
          }
        } else {
          const chairPoi = play - stoodAt > SETTLE ? seatAtHand(world.pois, p.x, p.z) : null;
          const near = chairPoi ? null : crowd.nearest(player.position, TUNE.talk.reach);
          let door = -1;
          let doorD = Infinity;
          for (let i = 0; i < cafes.length; i++) {
            const d = Math.hypot(cafes[i].position.x - p.x, cafes[i].position.z - p.z);
            if (d < 2.4 && d < doorD) {
              door = i;
              doorD = d;
            }
          }
          if (doorLatch >= 0 && Math.hypot(cafes[doorLatch].position.x - p.x, cafes[doorLatch].position.z - p.z) > 2.4) doorLatch = -1;
          if (chairPoi) {
            ask = 'sit in the armchair';
            if (f.interact) sitDown(chairPoi);
          } else if (door >= 0 && door !== doorLatch && walksInto(cafes[door], p.x, p.z, f.x, f.z, rig.behind)) {
            enterCafe(door);
          } else if (door >= 0 && (!near || doorD < p.distanceTo(near.position))) {
            ask = `go into ${cafes[door].name}`;
            if (f.interact) enterCafe(door);
          } else if (near) {
            ask = `talk to ${near.title}`;
            if (f.interact) startTalk(near);
          }
        }
      }
    }

    // --- places ---
    const here = room ? null : placeAt(world.pois, p.x, p.z);
    if (!here) announced = null;
    else if (here !== announced && play > FIRST_TOAST && play - toastAt > TUNE.toast) {
      announced = here;
      toastAt = play;
      hud.arrive(here.name);
      audio.toast();
    }

    if (speaker) rig.hold(); // a conversation has the floor: the view is not going to swing away mid-sentence
    rig.update(f, dt, p.x, p.y, p.z, player.jog);
    hangNote();
    if (plan) {
      // plan view: the camera stays overhead whatever the rig just did
      camera.position.set(0, world.halfSize * 1.6, 0.01);
      camera.lookAt(0, 1.5, 0);
    }
    if (perf) {
      const near = room ? null : crowd.nearest(player.position, Infinity);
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
    // the map is of the city, and indoors the player is not on it: the arrow waits by the door they are behind
    if (!room) hud.drawMap(p.x, p.z, player.heading);
    perf?.end();
  }

  hud.onBegin(begin);
  // the time at load, and no later until the card goes down: the clock waits with the player
  hud.setClock(world.timeOfDay() * 24);
  return {
    playerPosition: player.position,
    /** the body itself — for the debug console and the self-checks */
    player,
    get started() { return begun; },
    update,
  };
}
