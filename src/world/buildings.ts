/**
 * Buildings: walls, roof deck, parapet ring, then each face (facade.ts) and
 * each roof (rooftop.ts). Walls are one box per building with the roof line at
 * `h − PARAPET`; the parapet is a real ring so roofs read from above.
 */
import { BLOCK, PARAPET } from './layout';
import { BRICKS, CREAM, LIMESTONE, ROOF } from './palette';
import { F_PY, F_SIDES, rgb } from './geom';
import { buildFacade } from './facade';
import { buildRoofs } from './rooftop';
import type { Ctx } from './ctx';

export function buildBuildings(c: Ctx): void {
  const g = c.g.plain;
  const brick = c.g.brick;
  const roofC = rgb(ROOF);
  const coping = rgb(CREAM);
  for (const b of c.city.buildings) {
    const r = b.rect;
    const roof = b.y0 + b.h - PARAPET;
    const top = b.y0 + b.h;
    const stone = b.stone;
    const wall = stone ? g : brick;
    const tint = stone ? rgb(LIMESTONE) : rgb(BRICKS[b.brick]);
    const uv = stone ? 0 : 2;
    const t = 0.3;
    wall.box(r.x0, b.y0, r.z0, r.x1, roof, r.z1, tint, { faces: F_SIDES, uv });
    g.box(r.x0, roof - 0.06, r.z0, r.x1, roof, r.z1, roofC, { faces: F_PY });
    wall.box(r.x0, roof, r.z0, r.x1, top, r.z0 + t, tint, { faces: F_SIDES, uv });
    wall.box(r.x0, roof, r.z1 - t, r.x1, top, r.z1, tint, { faces: F_SIDES, uv });
    wall.box(r.x0, roof, r.z0 + t, r.x0 + t, top, r.z1 - t, tint, { faces: F_SIDES, uv });
    wall.box(r.x1 - t, roof, r.z0 + t, r.x1, top, r.z1 - t, tint, { faces: F_SIDES, uv });
    g.box(r.x0 - 0.04, top, r.z0 - 0.04, r.x1 + 0.04, top + 0.1, r.z1 + 0.04, coping, { faces: F_SIDES | F_PY });
    // A tower shaft stands inside its own base, which already has a collider.
    const whole = r.x1 - r.x0 === BLOCK && r.z1 - r.z0 === BLOCK;
    if (b.y0 === 0 || whole) c.solid.push({ minX: r.x0, maxX: r.x1, minZ: r.z0, maxZ: r.z1 });
    for (const f of b.faces) buildFacade(c, b, f);
  }
  buildRoofs(c);
}
