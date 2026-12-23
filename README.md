# City of Gunthers

![City of Gunthers title card](docs/screenshots/title.png)

> "It's like a city of Gunthers."

That line sat in my notes for seven years with one question under it: what
would that actually look like? This is the answer.

A small, walkable city in the browser where every single citizen is Gunther: the
same deadpan barista, tall bleached quiff, mustard apron, round glasses. He runs
every coffee house. He is also every customer. Walk around for five minutes,
go into a café, sit in the reserved armchair and watch the whole plaza turn to
stare at you, and find the one Gunther who stopped bleaching.

The coffee house on the plaza, the one by the armchair and the statue, is
**Central Perk**. Every other café in town is a Gunther riff.

A personal toy project. Three.js, no assets, no audio files: every mesh, texture
and sound is made in code, and the same `?seed=` always makes the same city.

## Screenshots

| | |
|---|---|
| ![The plaza](docs/screenshots/street.png) The plaza. Everyone is Gunther. | ![A street of coffee houses](docs/screenshots/cafes.png) Every café is his. |
| ![Inside a café](docs/screenshots/cafe-inside.png) Inside. The barista is also Gunther. | ![The reserved armchair](docs/screenshots/armchair.png) The reserved armchair. |

![Plan view of the city](docs/screenshots/plan.png)

The whole city from above (`?top`), seed 1994.

## Run it

Built and tested on Node 22.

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
| Jump | `Space` (hop onto a bench, a hydrant, a planter edge) |
| Look | mouse — and the view settles in behind you as you walk (click the title card first; drag if the pointer is not locked) |
| Zoom | scroll |
| Talk to a Gunther, sit in the armchair | `E` |
| Go into a café | walk into the door, or `E` at it |
| Leave a café | walk out of the doorway, or `E` at the door |
| Sound | `M` |
| Hide the HUD | `H` |

## Things to do

- **Coffee run.** 12 mugs are lying around town. Eight are on the street; four
  are kept inside cafés (which four depends on the seed). Collect them all.
- **Find the Gunther who stopped bleaching.** His hair is dark all the way up. Do not tell the others.
- **Sit in the armchair** in the plaza, behind the velvet rope. Everyone within
  40 m stops and stares.
- Go into a café. The barista is Gunther. Talk to him. He has a view on decaf.
  Central Perk is the one on the plaza, by the armchair.
- Read the café names (Central Perk, and 47 Gunther riffs; they are all fine).
- Wait for dusk. The windows, the street lamps and the DECAF? billboard come on.

A day lasts about eight minutes, and the night goes by faster than the day.

## URL flags

| Flag | What it does |
|---|---|
| `?seed=7` | A different city. The same seed always gives the same city. Default `1994`. |
| `?debug` | Dev tools: `[` `]` warp to the next street mug, `K` to a café that still keeps a coffee, `C` to the armchair, `O` to the odd one; the perf box; and a self-check on load that every mug is clear of colliders and walkable from the spawn (`window.__mugCheck`). Nothing reveals the odd one without it. |
| `?perf` | Just the perf readout (frame time, draw calls, triangles). |
| `?top` | Plan view of the whole city. |
| `?top&nav` | Plan view with the sidewalk graph (cyan) and the road lanes (magenta) drawn on top. |

## How it is put together

Three modules that only talk through `src/contracts.ts`; `src/main.ts` is the
only place that knows all three.

| Module | Owns |
|---|---|
| `src/world/` | The seeded city: grid layout, brownstones and coffee-house fronts, the plaza, the armchair, the giant Gunther statue, the DECAF? billboard, lights, sky and day/night; the collider, street-furniture, sidewalk and road graphs; `groundAt` (roads sit 12 cm below the pavement). |
| `src/citizens/` | Every citizen: the quiff, shirt atlas, archetypes, the instanced body rig; crowd simulation on the sidewalk graph, taxis, dogs, pigeons; the deadpan lines; `stare()` for the armchair; `bump()` so nobody walks through anybody. |
| `src/game/` | The player (walk, jog, jump), camera, collision, mugs and quests, café interiors (`inside.ts`), HUD, audio, and the `?debug` tools. |
| `src/main.ts` | One renderer, one scene, one clock. Tone mapping, colour space and shadow type are set here, once. |
| `docs/VISION.md` | What the city is supposed to feel like. |

## Performance

150 citizens and 8 taxis are instanced: a frame is about 70 draw calls and
about 900k triangles (the shadow pass counts too). `?perf` shows the live
numbers on your machine.

## Disclaimer

An unofficial fan project, made for fun. It is not affiliated with or endorsed
by the makers of *Friends*. Every model, texture and sound is original and
generated in code; nothing from the show is used.

## License

[MIT](LICENSE)
