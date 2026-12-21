/**
 * STUB — replaced by the Game card. No player: the camera slowly orbits the
 * plaza so the world and crowd cards can see what they build.
 * (Append ?top to the URL for a top-down view.)
 */
import * as THREE from 'three';
import type { Game, GameContext } from '../contracts';

export function createGame(ctx: GameContext): Game {
  const playerPosition = ctx.world.spawn.clone();
  const top = new URLSearchParams(location.search).has('top');
  return {
    playerPosition,
    update(_dt, elapsed) {
      if (top) {
        ctx.camera.position.set(0, ctx.world.halfSize * 1.6, 0.01);
      } else {
        const a = elapsed * 0.1;
        ctx.camera.position.set(Math.cos(a) * 34, 16, Math.sin(a) * 34);
      }
      ctx.camera.lookAt(0, 1.5, 0);
    },
  };
}
