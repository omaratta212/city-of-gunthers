# Ottoville — vision

What if every single citizen of a city were the same person. A small, walkable,
low-poly city where **every citizen is Otto** — the deadpan barista with the
tall teal quiff, round glasses and mustard apron. The city has organised itself
around the two things he cares about: coffee, and not being asked about decaf.

You are the only ordinary person in town. They have noticed.

## Tone

Deadpan. Symmetrical. Everyone is calm and slightly too close. Nothing is ever
explained, and nobody is in a hurry. Wes Anderson symmetry meets a small town
at golden hour: the joke is repetition, not noise.

- **Palette:** warm brownstone brick and honey light, teal (the quiff, the
  signs, the café trim), mustard (the apron, the accents) and a deep green (the
  reserved armchair).
- **Streets** are all named after him: Otto Blvd, Otto Ave, N Otto Ave, Otto Ter,
  Otto Pkwy. One is a dead end.

## The city (about 6×6 blocks, ~240 m across, Greenwich-Village scale)

- **47 coffee houses**, each with its own name and each a little too like the
  others: *Otto's*, *Also Otto's*, *Otto's, Probably*, *Not That Otto's*,
  *Otto's (No Relation)*, *Otto's on Otto*, *Ottospresso*, *Ottoccino*…
- **The plaza** at the centre: a fountain, and beside it **one green wingback
  armchair behind a velvet rope**. It is reserved. Nobody sits in it. You can.
  When you do, every Otto within sight stops and stares.
- **The statue:** a giant Otto holding a pour-over kettle.
- **The DECAF? billboard:** one huge rooftop billboard that just says "DECAF?"
  in bulb-lit letters, facing the plaza. The only thing in town that asks.
- **Street life props:** hydrants, lampposts, benches (each with one Otto),
  newspaper boxes (*The Daily Otto*: "LOCAL MAN STILL OTTO"), a few trees, yellow taxis.
  You bump into all of them; some of them you can hop onto.
- **Inside every café:** one small room (counter, barista, a few tables, a menu
  with one item and a half), dressed differently from café to café by its seed.
  Otto is behind the counter. Some of them are keeping a coffee for you.
- **Day/night cycle** (about eight real minutes per day): morning → golden hour
  → a night that goes by quicker than the day, with lit windows, lamps and the
  billboard, bright enough to read the street.

## The Ottos (~150 on foot + a few in taxis)

Same face, same quiff, one archetype each:

Otto · Barista Otto · Officer Otto (cap over the quiff, quiff still visible) ·
Executive Otto · Jogger Otto · Chef Otto (toque *shaped like the quiff*) · Mail
Otto · Builder Otto · Tourist Otto (photographing other Ottos) · Mime Otto ·
Old Otto (cane) · Little Otto (half height) · Dog-walker Otto (the dog has the
quiff) · Cabbie Otto (drives). Pigeons have the quiff too.

They stroll the sidewalks, wait at crossings, queue outside cafés, sit on
benches. **When you pass close, heads turn and track you.** Walk into one and
they ease you aside; walk into a taxi and it stops, or you are nudged.

Lines when you talk to one — short, deadpan, original, e.g. "Coffee?", "You're not
from here. You are not Otto.", "The chair is reserved. The rope is not a
suggestion.", "Is it decaf? I will not say."

## What you do

Third-person wander. WASD + mouse, Shift to jog, Space to jump, E to talk, go in
or out of a café door, and sit.

1. **Find the odd one.** Exactly one Otto in the city has changed his hair —
   brown roots, only the tips still teal. Find him among 150. Talking to him ends the hunt: "Do not
   tell the others."
2. **Coffee run.** 12 mugs are lying around: on the pavement, and inside cafés
   (ground level only — rooftops are out). Collect them; HUD counter, a chime
   and a tick on the board.
3. **Sit in the armchair.** Press E at the rope. Every Otto within sight stops
   and stares at you until you get up.

No timer, no fail state, no score beyond the two counters.

## Tech

Three.js on WebGL2, TypeScript, Vite. Instancing for buildings/props/crowd so
150 citizens hold 60 fps on a laptop. Seeded — `?seed=` gives a different city.
Module contract: `src/contracts.ts`.

## Not in v1

Multiplayer, mobile touch controls, music/voice, saving, more than one kind of
café interior, anything that is not Otto.
