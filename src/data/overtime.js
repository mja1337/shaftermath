// Overtime: what makes each floor different, how hard it gets, and what it pays. How it plays is in game/overtime.js.
// There is no end to it. It stops when you die, and your record is the deepest floor whose quota you met.
import { RNG } from '../core/util.js';
import { RULES, ruleSum, knownRules } from './rules.js';
import { nth } from './depth.js';
import { jobFloors } from './contracts.js';

/** quota: the share of a floor's monsters that has to go before the way down opens. find: % more Rare Tech for each floor down, and the most it adds. */
export const OVER = { quota: 0.6, find: 8, most: 160 };
/** Who runs the pit on every fifth floor, by whose job it was. */
export const STAND_IN = { foreman: 'The Acting Foreman', officer: 'The Acting Safety Officer', board: 'The Acting Board', contractor: 'The Acting Contractor', regulator: 'The Acting Regulator' };
/** Items stop getting better past this level, and only cost more. */
export const TOP_ITEM = 76;

/** A floor's own special rules: one at first, two from the fourth floor and three from the eighth. No two floors in a row share one. */
export function overRules(seed, dig, n) {
  const all = new RNG((seed ^ Math.imul(dig + 11, 0x45d9f3b)) >>> 0).shuffle(Object.keys(RULES)), many = n < 4 ? 1 : n < 8 ? 2 : 3;
  return Array.from({ length: many }, (_, i) => all[(n - 1 + i * 2) % all.length]);
}
/** The special rules on a floor: the shift's own, or in Overtime the floor's. What comes with a contract is only on the floors it sends you to, except on a daily shift. */
export const rulesOn = (run, floor) => (nth(floor) ? overRules(run.seed, run.dig || 0, nth(floor)) : run.job && !run.daily && !jobFloors(run.job).includes(floor) ? [] : knownRules(run.rules));
/** The same, added up. The deeper you are in Overtime, the better the finds. */
export function sumOn(run, floor) { const s = ruleSum(rulesOn(run, floor)); s.find += Math.min(OVER.most, OVER.find * nth(floor)); return s; }
/** Which shift it is. A contract is a new shift in the same mine, so then this changes and the seed does not. */
export const shiftOf = (run) => run.shift || run.seed;
/** The seed a floor is dug from. Overtime is dug afresh each time somebody starts it from the top. */
export const digSeed = (run, floor) => (nth(floor) ? (run.seed + Math.imul((run.dig || 0) + 1, 0x6b43a9b5)) >>> 0 : run.seed);
