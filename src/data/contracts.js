// Shift contracts: a job to do on the way down, one or two special rules (rules.js), and pay at the end.
// Dot in town always has one of each job. How the jobs play is in game/contract.js.
import { RNG } from '../core/util.js';
import { RULES, knownRules } from './rules.js';
import { ZONES } from './depth.js';

/**
 * floors: where there is something to do, counting from the top of the zone. One thing on each. {floors} in the text becomes the real ones.
 * find: what to do next. thing: what the progress is called. begin: the banner when it starts. office, kettle: the same job in the words of Head Office and of the Kettle, see jobText.
 */
export const JOBS = {
  pumps: { name: 'Restart the Pumps', short: 'Pumps', floors: [1, 2, 3], desc: 'Start one pump on each of floors {floors}, and guard it while it gets going. The whole floor will hear it.', find: 'Find the pump and start it', thing: 'Pump', begin: 'Pump Starting',
    office: { name: 'Keep the Lights On', short: 'Generators', desc: 'Start one generator on each of floors {floors}, and guard it while it warms up. The whole floor will hear it.', find: 'Find the generator and start it', thing: 'Generator', begin: 'Generator Starting' },
    kettle: { name: 'Let Some Air In', short: 'Fans', desc: 'Start one extractor fan on each of floors {floors}, and guard it while it gets going. The whole floor will hear it.', find: 'Find the extractor fan and start it', thing: 'Fan', begin: 'Fan Starting' } },
  cart: { name: 'Bring Up the Ore', short: 'Ore carts', floors: [2, 3], desc: 'Walk a loaded cart to the lift on floors {floors}. It rolls while you are beside it and nothing is attacking.', find: 'Find the cart and stand beside it', thing: 'Cart', begin: 'Cart Rolling',
    office: { name: 'The Last Post', short: 'Post trolleys', desc: 'Walk the post trolley to the lift on floors {floors}. It rolls while you are beside it and nothing is attacking.', find: 'Find the post trolley and stand beside it', thing: 'Trolley', begin: 'Trolley Rolling' },
    kettle: { name: 'Take Out the Ash', short: 'Ash trolleys', desc: 'Walk the ash trolley to the lift on floors {floors}. It rolls while you are beside it and nothing is attacking. It does not like steam any more than you do.', find: 'Find the ash trolley and stand beside it', thing: 'Trolley', begin: 'Trolley Rolling' } },
  boxes: { name: 'Lost Property', short: 'Black boxes', floors: [1, 2, 3], desc: 'Fetch the black box from floors {floors}. Its guards are asleep. Leave them that way and there is a bonus on the spot.', find: 'Find the black box', thing: 'Black Box',
    office: { short: 'Lost property', desc: 'Fetch the lost property box from floors {floors}. Its guards are asleep. Leave them that way and there is a bonus on the spot.', find: 'Find the lost property box', thing: 'Lost Property Box' },
    kettle: { name: 'Personnel Files', short: 'Personnel files', desc: 'Fetch the box of personnel files from floors {floors}. Its guards are asleep. Leave them that way and there is a bonus on the spot. One of the files is yours.', find: 'Find the box of files', thing: 'Box of Files' } },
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

/** The floors a contract sends you to. zone: 0 for the mine, 1 for the waterworks, 2 for Head Office, 3 for the Deep Seam, 4 for the Kettle. */
export const jobFloors = ({ id, zone = 0 }) => JOBS[id].floors.map((f) => f + ZONES[zone].from - 1);
/** A job in the words of its zone: a pump in the mine is a generator in an office. */
export const jobText = ({ id, zone = 0 }) => ({ ...JOBS[id], ...(zone === 2 ? JOBS[id].office : zone === 4 ? JOBS[id].kettle : {}) });
/** What it asks of you. */
export const jobDesc = (o) => { const f = jobFloors(o); return jobText(o).desc.replace('{floors}', `${f[0]} ${f.length > 2 ? 'to' : 'and'} ${f.at(-1)}`); };
const has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
/** Reads a contract from a save or another player. Null if there is none, or it is not one this version knows. */
export function knownJob(d) {
  if (!has(JOBS, d?.id) || !has(PAY, d.pay)) return null;
  const zone = ZONES[d.zone] ? d.zone : 0, floors = jobFloors({ id: d.id, zone }); return { id: d.id, zone, pay: d.pay, big: d.big === true, done: (Array.isArray(d.done) ? [...new Set(d.done)] : []).filter((f) => floors.includes(f)) };
}
export const finished = (job) => Boolean(job) && jobFloors(job).every((f) => job.done.includes(f));

/**
 * The three contracts on the board, one for each job. The same seed always gives the same three.
 * On Threat Level 2 one of them has a second rule and pays more. From the third on, two do.
 * @param deep how many zones under the first are open to you. With one, some of the contracts are down there, always at least one and never all of them. With two, there is one for each zone, and with three they are in three different ones.
 * @param past the rules each job came with lately, { job: [rule ids] }, so the same pair does not come straight back
 */
export function offers(seed, tier = 1, past = {}, deep = 0) {
  const r = new RNG(seed), jobs = r.shuffle(Object.keys(JOBS)), pays = r.shuffle(Object.keys(PAY)); let twists;
  for (let i = 0; i < 200; i++) { twists = r.shuffle(Object.keys(RULES)); if (jobs.every((id, k) => !past[id]?.includes(twists[k]))) break; }
  const where = new RNG(seed ^ 0x5bd1e995), lower = deep ? where.pick([1, 2, 3, 4, 5, 6]) : 0, each = deep > 1 ? where.shuffle(ZONES.map((_, i) => i).slice(0, deep + 1)) : null; // lower has one bit for each contract
  return jobs.map((id, k) => { const big = k > 3 - Math.min(tier, 3); return { id, zone: each ? each[k] : (lower >> k) & 1, pay: pays[k], big, rules: big ? [twists[k], twists[k + 2]] : [twists[k]] }; });
}
/** Notes what a job came with, newest first. Four of the six rules are kept, so there is always something else to offer. */
export const remember = (past, id, rules) => ({ ...past, [id]: [...knownRules(rules).slice(0, 1), ...(past?.[id] || [])].slice(0, 4) });
