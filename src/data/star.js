// Employee of the Month. Whatever kills you gets the job: a name, a new power, and a bonus for whoever beats it.
// There is only ever one, and it climbs no further. It is a grudge to settle, not a ladder of ranks.
import { MONSTERS, ELITE_MODS, suits } from './monsters.js';
import { FLOORS } from './depth.js';

export const TITLE = 'Employee of the Month', GOLD = '#ffe45c';
/** life, dmg: on top of what a pack leader gets. mods: the most powers it can have. named: by floor, the chance that its bonus is a set or unique item and not a rare. */
export const STAR = { life: 1.4, dmg: 1.1, mods: 5, named: [0, 0.4, 0.6, 0.8, ...Array(FLOORS - 3).fill(1)] };
/** What it says when it sees you. */
export const GREETING = ['You again.', 'I got a mug for killing you.', 'Remember me? Reception does.', 'I have your old desk now.', 'They gave me a parking space for that.', 'Good. I need this month’s numbers.'];
/** Why it got the award, by kind. */
export const WHY = {
  skitter: 'A real team player. Mostly teeth.', miner: 'Has not taken a break since the infestation.', spitter: 'Excellent reach. Please do not shake its hand.',
  bloater: 'Brings a lot to every meeting. Stand well back.', loader: 'Never late, never stops. Has been asked to stop.', stalker: 'Works very well unsupervised.',
  nipper: 'Small. Keen. Has bitten everybody in Accounts.', drowned: 'Came back to work the same afternoon. Twice.', jolter: 'Lights up any room. Then the room above it.', gulper: 'Took a big bite out of the backlog, and out of Trevor.', shellback: 'Takes criticism very well, as long as it comes from the front.',
  temp: 'Here for one day, and made it count.', clerk: 'Processed you ahead of schedule.', auditor: 'Found a discrepancy in you, and corrected it.', security: 'Saw something. Said something. Did something.',
  canary: 'First to raise the alarm. First to raise it again.', hewer: 'Hit the target. Kept hitting it.', shotfirer: 'Explosive results. Two fingers short of perfect.', pony: 'Charges ahead, and will not be told.', timberman: 'Held the whole place up for years. Would like that noted.',
  clinker: 'Always warm. Sometimes a little too warm.', boilerhand: 'Lets off steam in a healthy way. Not healthy for you.', whistler: 'Whistles while it works. Works while you scream.', lagger: 'Thick-skinned. Takes feedback in layers.',
};
/** Who can hold the job: anything that can lead a pack. The Foreman and the Cutter are back every shift anyway. */
export const canHold = (key) => Object.hasOwn(MONSTERS, key) && MONSTERS[key].w > 0 && MONSTERS[key].speed > 0 && !MONSTERS[key].solo;
/** Powers a kind of monster can be given with the job. Hoarder is no threat, and Mending only makes the fight longer. */
export const powersFor = (key) => Object.keys(ELITE_MODS).filter((k) => k !== 'hoarder' && k !== 'mending' && suits(k, MONSTERS[key]));

const words = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, max) : ''), whole = (v, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(0, Math.round(v))) : 0);
/**
 * Reads the record from a save or from a teammate, or gives null. id: matches the monster to it. gain: the power it got with the job.
 * floor: where it waits. seed: the mine it happened in, because it starts work in the next one. lost: credits of yours it is holding.
 */
export function cleanStar(d) {
  const id = words(d?.id, 40), mods = Array.isArray(d?.mods) ? [...new Set(d.mods)].filter((k) => typeof k === 'string' && Object.hasOwn(ELITE_MODS, k)).slice(0, STAR.mods) : [];
  if (!id || !canHold(d.key) || !(d.floor >= 1 && d.floor <= FLOORS)) return null;
  return { id, key: d.key, name: words(d.name, 32) || MONSTERS[d.key].name, mods, gain: mods.includes(d.gain) ? d.gain : null, floor: Math.round(d.floor), seed: whole(d.seed, 2 ** 32), lost: whole(d.lost, 1e9) };
}
