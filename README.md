# City of Gunthers

> On the last one, Phebe said to Rachel, "It's like a city of Gunthers."
> I asked myself: how would that look like?

So here it is. A small, walkable New York in the browser where everyone is a
Gunther: platinum-haired, deadpan, and somehow always at a coffee shop. Walk
around for five minutes. Sit on the couch and watch the whole plaza turn to
stare at you. Find the one Gunther who stopped bleaching.

A personal toy project. Three.js, no assets, no audio files, no actor likenesses
and no show logos: every mesh, texture and sound is made in code.

## Run it

```sh
npm install
npm run dev      # http://localhost:5173
npm run build    # typecheck + production bundle in dist/
```

## Controls

| | |
|---|---|
| Walk | `W` `A` `S` `D` |
| Jog | `Shift` |
| Look | mouse (click the title card first; drag if the pointer is not locked) |
| Zoom | scroll |
| Talk to a Gunther, sit on the couch | `E` |
| Sound | `M` |
| Hide the HUD | `H` |

## Things to do

- **Coffee run.** 12 mugs are lying around the city. Collect them all.
- **Find the Gunther who stopped bleaching.** He has brown hair. Do not tell the others.
- **Sit on the couch** in the plaza. Everyone within 40 m stops and stares.
- Read the café names (there are 47 of them per city, and they are all fine).
- Wait for dusk. The windows, the street lamps and the RACHEL billboard come on.

## URL flags

| Flag | What it does |
|---|---|
| `?seed=7` | A different city. The same seed always gives the same city. Default `1994`. |
| `?debug` | Dev tools: `[` `]` warp to the next mug, `C` to the couch, `O` to the odd one; the perf box; and a self-check on load that every mug is clear of colliders and walkable from the spawn (`window.__mugCheck`). Nothing reveals the odd one without it. |
| `?perf` | Just the perf readout (frame time, draw calls, triangles). |
| `?top` | Plan view of the whole city. |
| `?top&nav` | Plan view with the sidewalk graph (cyan) and the road lanes (magenta) drawn on top. |

## How it is put together

Three modules that only talk through `src/contracts.ts`; `src/main.ts` is the
only place that knows all three.

| Module | Owns |
|---|---|
| `src/world/` | The seeded city: grid layout, brownstones and coffee-house fronts, the plaza, couch, giant statue, RACHEL billboard, lights, sky and day/night; the collider, sidewalk and road graphs; `groundAt` (roads sit 12 cm below the pavement). |
| `src/gunthers/` | Every citizen: the haircut, shirt atlas, archetypes, the instanced body rig; crowd simulation on the sidewalk graph, taxis, dogs, pigeons; the deadpan lines; `stare()` for the couch. |
| `src/game/` | The player, camera, collision, mugs and quests, HUD, audio, and the `?debug` tools. |
| `src/main.ts` | One renderer, one scene, one clock. Tone mapping, colour space and shadow type are set here, once. |
| `docs/VISION.md` | What the city is supposed to feel like. |

## Performance

On an Apple M1 Pro at 1440x900 with all 150 citizens and 8 taxis, a full frame
(world, crowd and game update, render and GPU sync) averages about 4 ms: 70 draw
calls and about 880k triangles per frame (the shadow pass counts too).
