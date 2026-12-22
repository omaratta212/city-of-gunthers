/**
 * City of Gunthers — bootstrap. Owned by the integration card; module cards
 * do not edit this. `?seed=123` picks the city.
 *
 * One renderer, one scene, one clock. The world owns the lights, fog and
 * sky; the crowd owns every citizen; the game owns the player, camera and
 * HUD. All renderer-global settings live HERE and nowhere else.
 */
import * as THREE from 'three';
import { createWorld } from './world';
import { createCrowd } from './citizens';
import { createGame } from './game';

const app = document.getElementById('app')!;
const ui = document.getElementById('ui')!;
const seed = Number(new URLSearchParams(location.search).get('seed') ?? 1994);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // PCFSoft is deprecated in r188 — PCF is the soft one now
// The city's palette was authored against NoToneMapping + sRGB output; set once, here.
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 800);

const world = createWorld(seed);
scene.add(world.group); // fog: the world adopts scene.fog on its first update — leave it alone here
const crowd = createCrowd(world, seed);
scene.add(crowd.group);
const game = createGame({ scene, camera, renderer, ui, world, crowd, seed });

function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const timer = new THREE.Timer();
timer.connect(document); // no giant dt after a hidden tab
renderer.setAnimationLoop(() => {
  timer.update();
  const dt = Math.min(timer.getDelta(), 0.05);
  const elapsed = timer.getElapsed();
  world.update(game.started ? dt : 0, elapsed); // the day holds still behind the title card
  crowd.update(dt, elapsed, game.playerPosition);
  game.update(dt, elapsed);
  renderer.render(scene, camera);
});

// dev-only handle for the QA probes (?debug, ?perf, console inspection)
if (import.meta.env.DEV) {
  (window as unknown as { __cog: unknown }).__cog = { world, crowd, game, scene, camera, renderer, seed };
}
