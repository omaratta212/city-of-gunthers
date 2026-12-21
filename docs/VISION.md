# City of Gunthers — vision

> "It's like a city of Gunthers." — Phoebe, to Rachel, *The Last One*

What if that were literal. A small, walkable, low-poly city where **every single
citizen is Gunther** — the deadpan coffee-house manager with the bleached
platinum hair, the loud shirt and the tie — and the whole city has quietly
organised itself around the two things he cares about: coffee, and Rachel.

You are the only non-Gunther in town. They have noticed.

## Tone

Deadpan, warm, slightly melancholic. A toy, not a game with a fail state. The
joke is repetition played completely straight: nobody in the city thinks any of
this is odd. Wes Anderson symmetry meets a 90s sitcom set at golden hour.

## Look

- **Stylised low-poly, flat-shaded, chunky.** Readable silhouettes over detail.
  Everything is procedural geometry + canvas-drawn textures. No asset files.
- **Palette:** warm brick, brownstone, cream, forest-green awnings, burnt-orange
  accents (the couch colour), and **platinum yellow-white** — the hair colour —
  as the city's signature highlight. Golden-hour sun, long shadows, warm window
  glow at night.
- **Hair is the logo.** The platinum hair shape must read from 50 m away. It is
  on people, and it leaks into the architecture.

## The city (about 6×6 blocks, ~240 m across, Greenwich-Village scale)

- **Every storefront is a coffee house.** All of them. Names are near-misses of
  each other: *Central Perk*, *Centraal Perk*, *Perk Central*, *Central Park
  Perk*, *Gunther's*, *Gunther's Too*, *Also Gunther's*, *The Other Central
  Perk*, *Perk*, *Perque*, *Central Perk (Original)*, *Central Perk (Also
  Original)*. Green awnings, a hand-lettered window sign, warm light inside.
- **The plaza** at the centre: a fountain, and beside it **the orange couch**,
  out in the open on a rug, with a small "RESERVED" sign on the coffee table.
  Nobody sits on it. It is being kept for someone.
- **The statue:** a giant Gunther, Statue-of-Liberty pose, holding a coffee pot
  aloft instead of a torch and a tray instead of a tablet. Visible from anywhere.
- **The RACHEL billboard:** one huge rooftop billboard that just says
  "RACHEL" in lights with a heart, facing the plaza. The only thing in town that
  is not about coffee. Some buildings' rooftop satellite dishes all point at it.
- **Skyline gags:** water towers topped with a platinum hair swoosh; one
  skyscraper whose crown is the hairdo; chimneys that steam like coffee cups;
  a giant rooftop mug with rising steam; street signs "Gunther St", "Gunther
  Ave", "W Gunther St", "Rachel Pl" (a dead end).
- **Street life props:** hydrants, lampposts, benches (each with one Gunther),
  newspaper boxes (headline: "LOCAL MAN STILL GUNTHER"), a few trees, yellow
  taxis.
- **Day/night cycle** (~4 real minutes per day): golden hour → night with lit
  windows, neon café signs and the glowing billboard → dawn.

## The Gunthers (~150 on foot + a few in taxis)

One body plan — platinum hair, loud patterned shirt, tie, dark trousers — with
archetype dressing on top. Same face on all of them: two dot eyes, flat mouth.

Barista Gunther (apron, tray) · Officer Gunther (cap over the hair, hair still
visible) · Taxi Gunther (drives) · Business Gunther (briefcase) · Jogger Gunther
(headband) · Chef Gunther (toque *shaped like the hair*) · Mail Gunther ·
Construction Gunther (hard hat, hair sticking out) · Tourist Gunther (camera,
photographing other Gunthers) · Mime Gunther · Old Gunther (cane) · Small
Gunther (half height, same tie) · Dog-walker Gunther (the dog has the hair) ·
Pigeons (they have the hair too).

They stroll the sidewalks, wait at crossings, queue outside cafés, sit on
benches. **When you pass close, heads turn and track you.** At the plaza a few
stand and look up at the billboard.

Lines when you talk to one — short, deadpan, original, e.g. "Coffee?", "You're
not from here. You have a different haircut.", "I was an actor once. My
character died in an avalanche.", "Ezel." (they occasionally mutter Dutch),
"The couch is reserved.", "Have you seen Rachel? Asking for everyone."

## What you do

Third-person wander. WASD + mouse, Shift to jog, E to talk / interact.

1. **Find the odd one.** Exactly one Gunther in the city has let the bleach grow
   out — dark roots, mostly brown hair. Find him among 150. Talking to him ends
   the hunt: "Don't tell the others."
2. **Mug run.** 12 oversized coffee mugs are scattered around town (rooftops are
   out — ground level only). Collect them; HUD counter.
3. **Sit on the couch.** Press E at the couch. Every Gunther within sight stops
   and stares at you until you get up.

No timer, no fail state, no score beyond the two counters.

## Tech

Three.js on WebGL2, TypeScript, Vite. Instancing for buildings/props/crowd so
150 citizens hold 60 fps on a laptop. Seeded — `?seed=` gives a different city.
Module contract: `src/contracts.ts`.

## Not in v1

Interiors, multiplayer, mobile touch controls, music/voice, saving, any actor
likeness or show footage/audio/logo. Stylised parody only.
