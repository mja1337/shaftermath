// Shift contracts: a job to do on the way down, one or two special rules (rules.js), and pay at the end.
// The board at the town lift always shows one of each job. How the jobs play is in game/contract.js.
import { RNG } from '../core/util.js';
import { RULES, knownRules } from './rules.js';

/** floors: where there is something to do. One thing on each. */
export const JOBS = {
  pumps: { name: 'Restart the Pumps', short: 'Pumps', floors: [1, 2, 3], desc: 'Start one pump on each of floors 1 to 3, and guard it while it gets going. The whole floor will hear it.' },
  cart: { name: 'Bring Up the Ore', short: 'Ore carts', floors: [2, 3], desc: 'Walk a loaded cart to the lift on floors 2 and 3. It rolls while you are beside it and nothing is attacking.' },
  boxes: { name: 'Lost Property', short: 'Black boxes', floors: [1, 2, 3], desc: 'Fetch the black box from floors 1 to 3. Its guards are asleep. Leave them that way and there is a bonus on the spot.' },
};
/** What a finished contract pays. Each player gets their own. */
export const PAY = {
  cash: { name: 'Hazard Pay', desc: 'Credits, enough for three of Mr. Finch’s crates', color: '#ffd76a' },
  gear: { name: 'Salvage Rights', desc: 'Three items, rare or better', color: '#ffb347' },
  chips: { name: 'Chip Box', desc: 'Four chips from the good drawer', color: '#8fe0a8' },
};
/** What two rules at once add to the pay. */
export const BIG = 'Half as much again, and one set or unique item';

/** A pump takes this long to get going. near: how close someone has to stay. noise: how far it is heard. waves: when more of them dig up beside it. */
export const PUMP = { time: 20, near: 6, noise: 12, waves: [0.3, 0.7] };
/** speed in tiles a second, with a bit more for each extra pair of hands. near: how close you walk. clear: how close an enemy stops it. */
export const CART = { speed: 1.5, extra: 0.25, near: 2.6, clear: 3, noise: 7, waves: [0.33, 0.7], longest: 50 };
/** gap: how far the guards sleep from the box, which is more than they can see you from in the dark. */
export const BOX = { gap: 3.6 };

const has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
/** Reads a contract from a save or another player. Null if there is none, or it is not one this version knows. */
export function knownJob(d) {
  if (!has(JOBS, d?.id) || !has(PAY, d.pay)) return null;
  return { id: d.id, pay: d.pay, big: d.big === true, done: (Array.isArray(d.done) ? [...new Set(d.done)] : []).filter((f) => JOBS[d.id].floors.includes(f)) };
}
export const finished = (job) => Boolean(job) && JOBS[job.id].floors.every((f) => job.done.includes(f));

/**
 * The three contracts on the board, one for each job. The same seed always gives the same three.
 * On Threat Level 2 one of them has a second rule and pays more. On the highest, two do.
 * @param past the rules each job came with lately, { job: [rule ids] }, so the same pair does not come straight back
 */
export function offers(seed, tier = 1, past = {}) {
  const r = new RNG(seed), jobs = r.shuffle(Object.keys(JOBS)), pays = r.shuffle(Object.keys(PAY)); let twists;
  for (let i = 0; i < 200; i++) { twists = r.shuffle(Object.keys(RULES)); if (jobs.every((id, k) => !past[id]?.includes(twists[k]))) break; }
  return jobs.map((id, k) => { const big = k > 3 - tier; return { id, pay: pays[k], big, rules: big ? [twists[k], twists[k + 2]] : [twists[k]] }; });
}
/** Notes what a job came with, newest first. Four of the six rules are kept, so there is always something else to offer. */
export const remember = (past, id, rules) => ({ ...past, [id]: [...knownRules(rules).slice(0, 1), ...(past?.[id] || [])].slice(0, 4) });
