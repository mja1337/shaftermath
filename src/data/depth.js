// How deep it goes. Floors 1 to 4 are the slums under the Lid, 5 to 8 the flooded waterworks below them, 9 to 12 Head Office, 13 to 16 the real mine, and 17 to 20 the machine it was all dug for. Each zone ends in a room with a boss.
// Below the last boss is Overtime: floors without end, each harder than the last.
export const FLOORS = 20;
/** The Threat Levels, and the last and hardest of them. It was the third until there was one more in between. */
export const THREATS = [1, 2, 3, 4], MIDNIGHT = THREATS.length;
/**
 * The zones from the top down. boss: who waits on the last floor, and the name that goes by in saves. who: the same for people.
 * done: the banner when it is dead. news: what the town calls that, see talk.js. below: what its death opens.
 */
export const ZONES = [
  { name: 'The Undercity', from: 1, to: 4, boss: 'foreman', who: 'The Foreman', done: 'Shift Over', news: 'boss', below: 'The shaft is open. Below it is the Waterworks, and it is flooded' },
  { name: 'The Waterworks', from: 5, to: 8, boss: 'officer', who: 'The Safety Officer', done: 'Accident Reported', news: 'officer', below: 'The shaft is open. There is an office at the bottom of it, and the lights are on' },
  { name: 'Head Office', from: 9, to: 12, boss: 'board', who: 'The Board', done: 'Meeting Adjourned', news: 'board', below: 'The deep shaft is open. There is a mine down there, and somebody is still working it' },
  { name: 'The Deep Seam', from: 13, to: 16, boss: 'contractor', who: 'The Contractor', done: 'Tools Down', news: 'contractor', below: 'There is a hole where the drill was going. It is warm down there, and somebody has mopped the floor' },
  { name: 'The Kettle', from: 17, to: 20, boss: 'regulator', who: 'The Regulator', done: 'Off the Boil', news: 'regulator', below: 'It has stopped whistling. Under the Kettle the shaft goes on, and Overtime is at the bottom of it' },
];
/** The first floor of Overtime, and as far down as the numbers go. */
export const FIRST = FLOORS + 1, DEEPEST = 900;
/** The dueling arena's floor number. It is not part of the mine. */
export const ARENA = 999;
export const FLOOR_NAMES = { 0: 'Cinder Point', 1: 'Lantern Row', 2: 'The Scrapyard', 3: 'The Old Railyard', 4: "The Foreman's Pit", 5: 'The Waterline', 6: 'Pump Station Nine', 7: 'The Drowned Quarter', 8: 'The Settling Tank', 9: 'Reception', 10: 'The Open Plan', 11: 'Records', 12: 'The Boardroom', 13: 'Pit Bottom', 14: 'The Stables', 15: 'Bad Ground', 16: 'The Breakthrough', 17: 'Warm Air', 18: 'The Turbine Hall', 19: 'The Training Wing', 20: 'The Kettle' };

/** Which floor of Overtime this is, counting from 1. 0 for anywhere else. */
export const nth = (floor) => (floor > FLOORS && floor <= DEEPEST ? floor - FLOORS : 0);
/** Overtime borrows the shape of the floors above. Every fifth one ends in a boss room, and the stand-ins of the five bosses take turns in it. */
const SHAPES = [20, 3, 6, 10, 14, 4, 17, 7, 9, 1, 8, 11, 15, 18, 2, 12, 13, 5, 19, 10, 16, 6, 17, 3, 18];
export const likeness = (floor) => (nth(floor) ? SHAPES[nth(floor) % SHAPES.length] : floor);
/** Which zone a floor belongs to or borrows its shape from, counting from 0. -1 for town and the arena. */
export const zoneOf = (floor) => ZONES.findIndex((z) => likeness(floor) >= z.from && likeness(floor) <= z.to);
/** The boss of a floor, or null if it has none. */
export const bossOf = (floor) => ZONES.find((z) => z.to === likeness(floor))?.boss || null;
/** Whether a floor is under the Lid: floors 1 to 4, and those of Overtime shaped like them. */
export const inSlums = (floor) => zoneOf(floor) === 0;
export const floorName = (floor) => (nth(floor) ? `Overtime ${nth(floor)}` : FLOOR_NAMES[floor] || '');
export const floorLabel = (floor) => (nth(floor) ? `Overtime ${nth(floor)}` : `Floor ${floor}`);
/** Whether a lift has been switched on, on this shift. The one in town always is. */
export const liftOn = (run, o) => !o.floor || run.lifts.includes(o.floor);
