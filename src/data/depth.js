// How deep the mine goes. Floors 1 to 4 are the mine itself. Below the Foreman is Overtime: floors without end, each harder than the last.
export const FLOORS = 4;
/** The first floor of Overtime, and as far down as the numbers go. */
export const FIRST = FLOORS + 1, DEEPEST = 900;
/** The dueling arena's floor number. It is not part of the mine. */
export const ARENA = 999;
export const FLOOR_NAMES = { 0: 'Cinder Point', 1: 'Upper Works', 2: 'Sorting Level', 3: 'Collapsed Drifts', 4: "The Foreman's Pit" };

/** Which floor of Overtime this is, counting from 1. 0 for anywhere else. */
export const nth = (floor) => (floor > FLOORS && floor <= DEEPEST ? floor - FLOORS : 0);
/** Overtime borrows the shape of the four floors above. Every fifth one is another pit, with another foreman in it. */
const SHAPES = [4, 3, 1, 2, 3];
export const likeness = (floor) => (nth(floor) ? SHAPES[nth(floor) % 5] : floor);
export const floorName = (floor) => (nth(floor) ? `Overtime ${nth(floor)}` : FLOOR_NAMES[floor] || '');
export const floorLabel = (floor) => (nth(floor) ? `Overtime ${nth(floor)}` : `Floor ${floor}`);
