/** The citizens' job titles. Every one of them is still Gunther. */
import { CELL, LOUD_CELLS } from './atlas';

export interface Archetype {
  id: string;
  title: string;
  weight: number;
  speed: [number, number];
  scale?: number;
  cells: readonly number[];
  /** sleeve colour: 'shirt' = main shirt colour, 'skin' = tank top, or a hex */
  sleeve?: 'shirt' | 'skin' | number;
  trousers: readonly number[];
  accessories: readonly string[];
  hats?: readonly number[];
  accents?: readonly number[];
  noTie?: boolean;
  noHair?: boolean;
  hand?: number;
  skin?: number;
  lean?: number;
  swing?: number;
  pet?: boolean;
  lines: readonly string[];
}

const DARK = [0x2b2d33, 0x23262e, 0x3a3340, 0x2a3140];
const ACC = [0xf03e3e, 0x1c7ed6, 0xfab005, 0x7048e8, 0x12b886, 0xe64980];

export const ARCHETYPES: readonly Archetype[] = [
  {
    id: 'gunther', title: 'Gunther', weight: 30, speed: [1.15, 1.6], cells: LOUD_CELLS, trousers: DARK, accessories: [],
    lines: ['I am Gunther.', 'Nice hair, you. Oh, it is mine.', 'Have you tried the coffee? It is coffee.', 'Everyone here is called Gunther. It saves time.'],
  },
  {
    id: 'barista', title: 'Barista Gunther', weight: 7, speed: [1.1, 1.5], cells: LOUD_CELLS, trousers: DARK, accessories: ['apron', 'mug'],
    accents: [0x2b6e4f, 0x7a3b1d, 0x1c4e80],
    lines: ['Skinny, tall, or Gunther?', 'Your name is Gunther. I did not even ask.', 'I make four hundred coffees a day. Twelve are for me.', 'We have run out of cups. We have not run out of Gunthers.'],
  },
  {
    id: 'cop', title: 'Officer Gunther', weight: 6, speed: [1.2, 1.5], cells: [CELL.COP], trousers: [0x1b2540], hats: [0x1b2540], accessories: ['cap', 'badge', 'shades'],
    lines: ['Move along. Or do not. I am also Gunther.', 'I have lost a suspect. He had the same hair as me.', 'Sir, this is a coffee house. Please stop looking suspicious.', 'We are looking for one Gunther. It is going badly.'],
  },
  {
    id: 'business', title: 'Executive Gunther', weight: 6, speed: [1.7, 2.1], cells: LOUD_CELLS, trousers: [0x1d1f26, 0x23262e], accessories: ['briefcase', 'glasses'],
    hats: [0x4a2f1d, 0x16161a],
    lines: ['I am between two meetings. Both are with Gunther.', 'Do not touch the hair. It is in the quarterly plan.', 'Circle back. Do not circle the chair.', 'Synergy is just Gunthers standing near other Gunthers.'],
  },
  {
    id: 'jogger', title: 'Jogger Gunther', weight: 5, speed: [2.7, 3.4], cells: LOUD_CELLS, sleeve: 'skin', trousers: [0xe64980, 0x15aabf, 0xfab005], accessories: ['headband'],
    hats: [0xf03e3e, 0xffffff, 0x1c7ed6], swing: 1.35, lean: 0.1,
    lines: ['Cannot stop. If I stop I notice things.', 'Eleven laps. The hair does not move. Science.', 'Is this the same block? It is always the same block.', 'Running from my past. Also from a Gunther.'],
  },
  {
    id: 'chef', title: 'Chef Gunther', weight: 5, speed: [1.0, 1.4], cells: [CELL.WHITE], trousers: [0x3b3f4a], accessories: ['toque', 'apron', 'mustache'],
    accents: [0xf1efe8], noHair: true, noTie: true,
    lines: ['My hat is a hat. It is also my hair. Do not ask.', 'Tonight: coffee, with a side of coffee.', 'A chef never reveals his recipe. It is also coffee.', 'The soufflé fell. I blame the hair.'],
  },
  {
    id: 'mail', title: 'Mail Gunther', weight: 5, speed: [1.5, 1.9], cells: [CELL.MAIL], trousers: [0x39465c], accessories: ['cap', 'satchel'],
    hats: [0x2a4d8f], accents: [0xe8590c],
    lines: ['Every letter here is addressed to Gunther.', 'Return to sender: Gunther. Sender: Gunther.', 'I deliver. Neither rain nor sleet nor a fountain of pigeons.', 'There is a parcel for you. It is more hair.'],
  },
  {
    id: 'construction', title: 'Builder Gunther', weight: 5, speed: [1.1, 1.5], cells: [CELL.HIVIS], trousers: [0x5e4f36, 0x3c3c44], accessories: ['hardhat', 'cone'],
    hats: [0xffc107, 0xff8f00], accents: [0xff7a00],
    lines: ['Safety first. Hair second. Tie third.', 'We are building another coffee house. Obviously.', 'This cone is not mine. I keep it anyway.', 'Hard hat on. Hair still out. Regulations.'],
  },
  {
    id: 'tourist', title: 'Tourist Gunther', weight: 6, speed: [0.85, 1.15], cells: LOUD_CELLS, trousers: [0xd8c79a, 0xbfae84], accessories: ['strawhat', 'camera', 'shades'],
    hats: [0xe9c46a, 0xf4e285], accents: [0x2b8a3e, 0xd6336c],
    lines: ['Where is the famous chair? I want a photo with the chair.', 'Is it always this many Gunthers? Wonderful.', 'I came for the coffee and stayed for the hair.', 'Everyone looks exactly like me. Is this Lisbon?'],
  },
  {
    id: 'mime', title: 'Mime Gunther', weight: 4, speed: [0.9, 1.25], cells: [CELL.STRIPE], trousers: [0x111115], accessories: ['beret'],
    hats: [0x1b1b1f], hand: 0xffffff, skin: 0xf6f4ef,
    lines: ['...', '(pretends to be trapped in a coffee house)', '(gestures at your hair with sorrow)', '...Gunther.'],
  },
  {
    id: 'old', title: 'Old Gunther', weight: 5, speed: [0.55, 0.85], cells: LOUD_CELLS, trousers: [0x6b6256, 0x4d4a55], accessories: ['glasses', 'cane', 'mustache'],
    hats: [0x4a2f1d], lean: 0.3, swing: 0.45,
    lines: ['In my day the hair was the same. And so was the day.', 'I remember when there were two Gunthers. Peaceful times.', 'Do you have a moment? I have several. They are all Gunther.', 'Back in my day, coffee was two shots and one Gunther.'],
  },
  {
    id: 'small', title: 'Little Gunther', weight: 5, speed: [1.5, 2.0], scale: 0.52, cells: LOUD_CELLS, trousers: [0x3a5a8c, 0x6a3a2a], accessories: ['balloon'],
    accents: [0xf03e3e, 0xfab005, 0x4dabf7, 0xe64980], swing: 1.2,
    lines: ['I am smaller. I am still Gunther.', 'Are you a grown-up Gunther or a normal one?', 'My hair is taller than me. Mum says it is a phase.', 'My balloon is also Gunther. Shh.'],
  },
  {
    id: 'dogwalker', title: 'Dog-walker Gunther', weight: 6, speed: [1.0, 1.35], cells: LOUD_CELLS, trousers: [0x394a5a, 0x4a4a52], accessories: ['bag'],
    accents: [0x2f9e44, 0x1c7ed6], pet: true,
    lines: ['His name is Gunther. He is also the dog.', 'The dog has the hair, too. It is a whole thing.', 'Do not pet him. He is on a very strict Gunther schedule.', 'I walk the dog. The dog walks me. We both walk Gunther.'],
  },
  {
    id: 'taxi-driver', title: 'Cabbie Gunther', weight: 0, speed: [1, 1], cells: LOUD_CELLS, trousers: DARK, accessories: ['beret'],
    hats: [0x6b4a2b, 0x2d3a2e],
    lines: ['Where to? I know, I know. A coffee house.', 'Meter is running. So is my hair.', 'I took a left. Every left is the same street.', 'Fare is four coffees, plus tip, plus one Gunther.'],
  },
];

export const ACCENTS = ACC;
export const byId = (id: string) => ARCHETYPES.find((a) => a.id === id)!;
