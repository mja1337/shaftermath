// Shrines: rare finds that give everyone nearby a strong boost for a minute. How they are placed and used is in game/shrines.js.

/** chance: how likely a floor is to have one. time: how long the boost lasts, in seconds. near: how close the others have to be to share it, in tiles. */
export const SHRINE = { chance: 0.3, time: 60, near: 14 };
/** say: what it does, in a few words. icon, el: the skill picture it borrows among your boosts. */
export const SHRINES = [
  { id: 'shrine_fury', name: 'Shrine of the Short Fuse', say: '40% more damage', color: '#ff5a3c', icon: 'charge', el: 'heat', stats: { allDmg: 40, minionDmg: 40 } },
  { id: 'shrine_haste', name: 'Shrine of the Early Finish', say: 'move, attack and cast 30% faster', color: '#5fc8ff', icon: 'blink', el: 'volt', stats: { move: 30, ias: 30, fcr: 30 } },
  { id: 'shrine_cash', name: 'Shrine of Double Time', say: 'three times the credits', color: '#ffd04a', icon: 'rally', el: '', stats: { cf: 200 } },
  { id: 'shrine_luck', name: 'Shrine of the Lucky Find', say: 'far better loot', color: '#c98bff', icon: 'nova', el: '', stats: { mf: 150 } },
  { id: 'shrine_ready', name: 'Shrine of the Skipped Break', say: 'no skill has to recharge, and energy comes back faster', color: '#5dffb0', icon: 'overclock', el: '', stats: { ready: 1, energyRegen: 50 } },
];
/** Which one it is. That is all in its seed, so every computer agrees. */
export const shrineOf = (o) => SHRINES[Math.floor((o.seed || 0) * SHRINES.length)] || SHRINES[0];
