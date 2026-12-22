/**
 * Every ground floor is a coffee house, and every coffee house is Gunther's, in
 * one form or another. [name, sign style] — style 0 green+gold serif, 1
 * chalkboard script, 2 cream+green sans, 3 green + teal caps for the ones
 * that are plainly just called Gunther's.
 *
 * The last entry is not a riff: FLAGSHIP is Central Perk, the coffee house on
 * the plaza by the reserved chair, and no other door may carry its name.
 */
export const CAFE_NAMES: [string, number][] = [
  ['Gunther’s', 3],
  ['Also Gunther’s', 3],
  ['Gunther’s, Probably', 0],
  ['Not That Gunther’s', 0],
  ['Gunther’s Again', 3],
  ['Gunther’s Too', 3],
  ['Just Gunther’s', 3],
  ['Gunther’s Other One', 3],
  ['The Other Gunther’s', 0],
  ['Gunther’s on Gunther', 3],
  ['Gunther’s (Original)', 0],
  ['Gunther’s (Also Original)', 0],
  ['Gunther’s (No Relation)', 0],
  ['Gunther’s (Same Gunther)', 0],
  ['Gunther’s (Under Gunther)', 0],
  ['Gunthers', 1],
  ['Gunther', 1],
  ['G.U.N.T.H.E.R.', 1],
  ['Gunther’s?', 1],
  ['Gunther’s.', 1],
  ['Gunther’s!', 1],
  ['Cafe Gunther', 2],
  ['Gunther Café', 2],
  ['Café Günther', 2],
  ['Guntherccino', 1],
  ['Guntherspresso', 1],
  ['Brewed by Gunther', 2],
  ['Gunther & Gunther', 0],
  ['Gunther & Sons (Gunther)', 0],
  ['Gunther’s West', 2],
  ['Gunther’s East', 2],
  ['Gunther’s North', 2],
  ['Gunther’s Downtown', 2],
  ['Gunther’s Annex', 2],
  ['Gunther’s Express', 2],
  ['Gunther’s Slow', 2],
  ['Coffee.', 1],
  ['Coffee?', 1],
  ['Coffee!', 1],
  ['Yes, Coffee', 2],
  ['Still Open', 1],
  ['Gunther’s Is Open', 3],
  ['Gunther’s Is Closed (Open)', 0],
  ['Gunther’s Beans', 3],
  ['Mostly Gunther’s', 0],
  ['Whose Gunther’s?', 0],
  ['Gunther’s, Again, Sorry', 0],
  ['Central Perk', 0],
];

/** Index into CAFE_NAMES of the one Central Perk. Regular cafés draw from the riffs before it. */
export const FLAGSHIP = CAFE_NAMES.length - 1;

/** Words for the hanging blade signs. */
export const BLADES = [
  'COFFEE', 'OPEN', 'GUNTHER', 'GUNTHER’S', 'CAFE', 'ESPRESSO', 'OPEN LATE', 'FRESH POT',
  'YES, COFFEE', 'STILL OPEN', 'GUNTHER?', 'DECAF: NO', 'REFILLS?', 'SIT. STAY.', 'MUGS', 'TO GO',
];
