/** Deadpan, original, ≤ 90 chars. Shared pool + per-archetype (see archetypes.ts) + the odd one. */
import type { Rng } from '../lib/rng';
import { byId } from './archetypes';

export const SHARED_LINES: readonly string[] = [
  'Coffee?',
  "You're not from here. You have a different haircut.",
  'I was an actor once. My character died in an avalanche.',
  'Ezel.',
  'The couch is reserved.',
  'Have you seen Rachel? Asking for everyone.',
  'I am Gunther. So is he. So is she. It is a small town.',
  'Is that your natural colour? Mine is a secret.',
  'We are all very happy. Do not check.',
  'Rachel said she would be right back. That was nineteen ninety-four.',
  'I run a coffee house. I also am the coffee house.',
  'Hello. I will now stand here, quietly, near you.',
  'Please do not touch the hair. It is municipal.',
  'There is a sale on bleach. There is always a sale on bleach.',
  'Sorry, did you say Gunther? Yes. That is me. And the others.',
  'The couch is orange. Nobody asked you.',
  'I like it when it rains. The hair becomes a sad flag.',
  'Where is everybody? Oh. Everybody is here. Everybody is me.',
  'Excuse me, you are a stranger. Delightful.',
  'My tie is not a choice. It is a lifestyle.',
  'Do you know a girl named Rachel? She has a famous haircut. Not as good as mine.',
  'It is a small city. It is the same size as my feelings.',
  'I have loved a total of one person, and also this coffee machine.',
  'Walk with me. No. I will walk beside you, silently, forever.',
  'There are many of us. Not enough of her.',
  'Our mayor is also Gunther. We did not vote. It was obvious.',
  'Have a nice day. Or a nice Gunther. Either.',
  'Just a second. I am looking at my reflection and admiring the crowd.',
];

export const ODD_LINES: readonly string[] = [
  "Don't tell the others.",
  'It grew out. I have been brown for a week. Nobody noticed.',
  'Shh. If they see my roots, they will call it a meeting.',
  'I am only blond at the tips. It is a lot of pressure.',
  'Do not say it out loud: I like my natural colour.',
  'I tried to bleach it. The bleach said no.',
  'You noticed. That is... that is the nicest thing anyone has said.',
  'Take me to the couch. Quietly. The hair knows.',
];

const lastLine = new Map<number, string>();

function avoidRepeat(id: number, pool: readonly string[], rng: Rng): string {
  const prev = lastLine.get(id);
  let line = rng.pick(pool);
  for (let i = 0; i < 8 && line === prev; i++) line = rng.pick(pool);
  lastLine.set(id, line);
  return line;
}

export interface LineState {
  lineRng: Rng;
  oddSpoken: number;
}

/** Odd one: the first line is always "Don't tell the others." then the odd set. Others: archetype-weighted. */
export function pickLine(state: LineState, id: number, variant: string, isOdd: boolean): string {
  if (isOdd) {
    const first = state.oddSpoken++ === 0;
    if (first) { lastLine.set(id, ODD_LINES[0]); return ODD_LINES[0]; }
    return avoidRepeat(id, ODD_LINES.slice(1), state.lineRng);
  }
  const own = byId(variant)?.lines ?? [];
  const useOwn = own.length > 0 && state.lineRng.chance(0.6);
  return avoidRepeat(id, useOwn ? own : SHARED_LINES, state.lineRng);
}
