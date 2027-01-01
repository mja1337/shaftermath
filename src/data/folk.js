// The five people still alive in the mine. Each is walled into a hidden room on their own floor, knocking.
// Once rescued they live in town, at x, y with their stall beside them, and offer something nobody else does.
// What they say is in data/talk.js. How they are found is in game/folk.js.

/** How many of them can be found in one shift. */
export const SEARCH = 2;

export const FOLK = {
  wick: { floor: 1, name: 'Wick', title: 'Surveyor', look: 'surveyor', x: 20, y: 12, face: 0.9, stall: ['maptable', 21, 11], opens: 'Marks hidden rooms on your map', hail: '“You are not on my map. Good. Nothing on my map is good.”' },
  brannigan: { floor: 2, name: 'Brannigan', title: 'Driller', look: 'driller', x: 24, y: 18, face: 1.2, stall: ['drillrig', 25, 17], opens: 'Drills sockets into your gear', hail: '“Took your time! I have been knocking since Tuesday. Is it Tuesday?”' },
  pom: { floor: 3, name: 'Auntie Pom', title: 'Canteen Cook', look: 'cook', x: 16, y: 22, face: 0.7, stall: ['stove', 17, 21], opens: 'Cooks a hot meal that lasts all shift', hail: '“Look at you. Skin and bone. Up those stairs, I am making soup.”' },
  quill: { floor: 4, name: 'Quill', title: 'Tinkerer', look: 'tinker', x: 21, y: 22, face: 0.9, stall: ['bench', 22, 21], opens: 'Rolls new stats on your magic and rare gear', hail: '“Careful with that wall! Oh. Well. It was load-bearing, but never mind.”' },
  tolliver: { floor: 6, name: 'Tolliver', title: 'Assayer', look: 'assayer', x: 12, y: 18, face: 0.9, stall: ['scales', 13, 17], opens: 'Knows every kind of gear there is, and how deep to look for it', hail: '“Put that down. No. Gently. Eleven pounds four. Thank you. Now, which way is out?”' },
};
export const knownFolk = (list) => (Array.isArray(list) ? Object.keys(FOLK).filter((k) => list.includes(k)) : []);
/** Who can be found next, given who is home. */
export const due = (home) => Object.keys(FOLK).filter((k) => !home.includes(k)).slice(0, SEARCH);

/** One at a time. It lasts until you die or the shift ends. */
export const MEALS = {
  stew: { name: 'Miner’s Stew', desc: 'Sticks to the ribs, and to the bowl', stats: { lifePct: 15 } },
  chilli: { name: 'Blast Chilli', desc: 'Handle with gloves', stats: { allDmg: 10, minionDmg: 10, resCryo: 20 } },
  pie: { name: 'Mystery Pie', desc: 'You find the strangest things in it', stats: { mf: 40, cf: 40 } },
};
export const mealPrice = (h) => 50 + h.level * 15;
export const surveyPrice = (h) => 40 + h.level * 10;
