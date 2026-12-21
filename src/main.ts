/**
 * Bootstrap. Owned by the integration card — module cards do not edit this.
 * `?seed=123` picks the city.
 */
import * as THREE from 'three';
import { createWorld } from './world';
import { createCrowd } from './gunthers';
import { createGame } from './game';

const app = document.getElementById('app')!;
const ui = document.getElementById('ui')!;
const seed = Number(new URLSearchParams(location.search).get('seed') ?? 1994);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 800);

const world = createWorld(seed);
scene.add(world.group);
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

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;
  world.update(dt, elapsed);
  crowd.update(dt, elapsed, game.playerPosition);
  game.update(dt, elapsed);
  renderer.render(scene, camera);
});
