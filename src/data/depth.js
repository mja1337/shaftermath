// How deep the mine goes. Floors 1 to 4 are the mine itself, and 5 to 8 the flooded waterworks under it. Each of those zones ends in a pit with a boss.
// Below the last boss is Overtime: floors without end, each harder than the last.
export const FLOORS = 8;
/** The zones from the top down. boss: who waits on the last floor, see data/monsters.js. */
export const ZONES = [
  { name: 'The Mine', from: 1, to: 4, boss: 'foreman' },
  { name: 'The Waterworks', from: 5, to: 8, boss: 'officer' },
];
/** The first floor of Overtime, and as far down as the numbers go. */
export const FIRST = FLOORS + 1, DEEPEST = 900;
/** The dueling arena's floor number. It is not part of the mine. */
export const ARENA = 999;
export const FLOOR_NAMES = { 0: 'Cinder Point', 1: 'Upper Works', 2: 'Sorting Level', 3: 'Collapsed Drifts', 4: "The Foreman's Pit", 5: 'The Waterline', 6: 'Pump Station Nine', 7: 'The Drowned Quarter', 8: 'The Settling Tank' };

/** Which floor of Overtime this is, counting from 1. 0 for anywhere else. */
export const nth = (floor) => (floor > FLOORS && floor <= DEEPEST ? floor - FLOORS : 0);
/** Overtime borrows the shape of the eight floors above. Every fifth one is another pit, and the two bosses' stand-ins take turns in it. */
const SHAPES = [8, 3, 6, 2, 7, 4, 5, 1, 7, 3];
export const likeness = (floor) => (nth(floor) ? SHAPES[nth(floor) % SHAPES.length] : floor);
/** Which zone a floor belongs to or borrows its shape from: 0 for the first, 1 for the second. -1 for town and the arena. */
export const zoneOf = (floor) => ZONES.findIndex((z) => likeness(floor) >= z.from && likeness(floor) <= z.to);
/** The boss of a floor, or null if it has none. */
export const bossOf = (floor) => ZONES.find((z) => z.to === likeness(floor))?.boss || null;
export const floorName = (floor) => (nth(floor) ? `Overtime ${nth(floor)}` : FLOOR_NAMES[floor] || '');
export const floorLabel = (floor) => (nth(floor) ? `Overtime ${nth(floor)}` : `Floor ${floor}`);
