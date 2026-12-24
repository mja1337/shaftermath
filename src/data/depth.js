// How deep it goes. Floors 1 to 4 are the slums under the Lid, 5 to 8 the flooded waterworks below them, and 9 to 12 Head Office. Each zone ends in a room with a boss.
// Below the last boss is Overtime: floors without end, each harder than the last.
export const FLOORS = 12;
/**
 * The zones from the top down. boss: who waits on the last floor, and the name that goes by in saves. who: the same for people.
 * done: the banner when it is dead. news: what the town calls that, see talk.js. below: what its death opens.
 */
export const ZONES = [
  { name: 'The Undercity', from: 1, to: 4, boss: 'foreman', who: 'The Foreman', done: 'Shift Over', news: 'boss', below: 'The shaft is open. Below it is the Waterworks, and it is flooded' },
  { name: 'The Waterworks', from: 5, to: 8, boss: 'officer', who: 'The Safety Officer', done: 'Accident Reported', news: 'officer', below: 'The shaft is open. There is an office at the bottom of it, and the lights are on' },
  { name: 'Head Office', from: 9, to: 12, boss: 'board', who: 'The Board', done: 'Meeting Adjourned', news: 'board', below: 'The deep shaft is open. Overtime starts at the bottom of it' },
];
/** The first floor of Overtime, and as far down as the numbers go. */
export const FIRST = FLOORS + 1, DEEPEST = 900;
/** The dueling arena's floor number. It is not part of the mine. */
export const ARENA = 999;
export const FLOOR_NAMES = { 0: 'Cinder Point', 1: 'Lantern Row', 2: 'The Scrap Market', 3: 'The Old Railyard', 4: "The Foreman's Pit", 5: 'The Waterline', 6: 'Pump Station Nine', 7: 'The Drowned Quarter', 8: 'The Settling Tank', 9: 'Reception', 10: 'The Open Plan', 11: 'Records', 12: 'The Boardroom' };

/** Which floor of Overtime this is, counting from 1. 0 for anywhere else. */
export const nth = (floor) => (floor > FLOORS && floor <= DEEPEST ? floor - FLOORS : 0);
/** Overtime borrows the shape of the floors above. Every fifth one ends in a boss room, and the stand-ins of the three bosses take turns in it. */
const SHAPES = [12, 3, 6, 10, 2, 4, 7, 9, 1, 11, 8, 5, 10, 3, 11];
export const likeness = (floor) => (nth(floor) ? SHAPES[nth(floor) % SHAPES.length] : floor);
/** Which zone a floor belongs to or borrows its shape from, counting from 0. -1 for town and the arena. */
export const zoneOf = (floor) => ZONES.findIndex((z) => likeness(floor) >= z.from && likeness(floor) <= z.to);
/** The boss of a floor, or null if it has none. */
export const bossOf = (floor) => ZONES.find((z) => z.to === likeness(floor))?.boss || null;
/** Whether a floor is under the Lid: floors 1 to 4 themselves. The floors of Overtime shaped like them are the old mine, which is also what zone 4 will look like. */
export const inSlums = (floor) => floor >= 1 && floor <= ZONES[0].to;
export const floorName = (floor) => (nth(floor) ? `Overtime ${nth(floor)}` : FLOOR_NAMES[floor] || '');
export const floorLabel = (floor) => (nth(floor) ? `Overtime ${nth(floor)}` : `Floor ${floor}`);
