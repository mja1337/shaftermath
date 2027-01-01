// Fit Check: what wearing something would do for this character. It is put on a copy of them, everything is worked out again, and the two are compared.
// So set bonuses, both modules and a two-handed weapon taking the place of two things need no rules of their own. Special powers are named, never given a number.
import { barred } from '../data/bases.js';
import { BRACE, HEWER, RHYTHM, WIND, windMost } from '../data/hewer.js';
import { NEEDS } from '../data/knacks.js';
import { SKILLS, breakPct, sd, machineSd, droneCount, turretCount, recharge } from '../data/classes.js';
import { kitOf } from '../data/forms.js';
import { scale } from '../data/monsters.js';
import { baseOf, isWeapon, itemProcs, reqLevel } from './items.js';
import { computeStats, armourReduction, slotFor, holdsTwo, pairs, equipProblem } from './hero.js';

/** An ordinary fight. crowd: how many a blast catches, secs: how long a full tank has to last, near: changes smaller than this many percent are no change, hurts: what a monster's blows are made of. */
export const FIGHT = { crowd: 2.2, secs: 12, near: 2, hurts: { phys: 0.76, heat: 0.06, cryo: 0.06, volt: 0.06, toxin: 0.06 }, blow: 5, machines: 0.3 };
/** What a blow with your weapon at this strength does, all its pellets together. An element on it grows only half as fast, as in the fights themselves. */
const blow = (S, k = 1, pellets = S.weapon.pellets) => { const w = S.weapon; return (((w.min + w.max) / 2) * k + Object.values(w.elem).reduce((a, b) => a + b, 0) * (0.5 + k * 0.5)) * pellets * (1 + (S.crit / 100) * (S.critMult - 1)); };
/** What one use of a skill does. crit: how much critical hits add. Returns [damage, seconds it takes you]. */
const each = (S) => 1 / S.weapon.speed, spell = (base, l, S) => sd(base, l) * S.spellMult, cast = (id, S) => SKILLS[id].time / S.castMult;
/** How many beats a Hewer has in the middle of a fight, on average. */
const BEATS = 7;
/** How many swings a Hewer lands in a second then: a pair is quicker than one, and Twin Cut is two of them. */
const swings = (hero, S) => (hero.cls === HEWER && S.weapon.melee ? S.weapon.speed * (1 + RHYTHM.faster * BEATS) * (S.skill('twincut') && hero.slots?.includes('twincut') ? 1.6 : 1) : 0);
/** The life Second Wind gives back in a second. It goes by how often you land one, never by how hard, and there is an end to it. */
const wind = (hero, S) => { const most = windMost(S.ownLife, S.skill('secondwind')); return Math.min(most, swings(hero, S) * most * (WIND.sip + WIND.beat * BEATS)); };
const USE = {
  burst: (l, S) => [3 * blow(S, SKILLS.burst.pct(l) / 100), each(S)], strike: (l, S) => [1.2 * blow(S, SKILLS.strike.pct(l) / 100), each(S)],
  rail: (l, S) => [1.4 * blow(S, (SKILLS.rail.pct(l) / 100) * (S.weapon.pellets > 1 ? 2.2 : 1), 1), cast('rail', S)],
  charge: (l, S) => [1.5 * blow(S, SKILLS.charge.pct(l) / 100), cast('charge', S)], slam: (l, S) => [FIGHT.crowd * blow(S, SKILLS.slam.pct(l) / 100), cast('slam', S)],
  twincut: (l, S) => [2.2 * blow(S, SKILLS.twincut.pct(l) / 100), each(S) / (1 + RHYTHM.faster * BEATS)], hookline: (l, S) => [blow(S, SKILLS.hookline.pct(l) / 100), cast('hookline', S)],
  breakthrough: (l, S) => [1.3 * blow(S, (breakPct(l)[0] + breakPct(l)[1] * BEATS) / 100), cast('breakthrough', S)], brace: (l, S) => [blow(S, SKILLS.brace.pct(l) / 100), BRACE.window * 2],
  scatter: (l, S) => [FIGHT.crowd * blow(S, SKILLS.scatter.pct(l) / 100), cast('scatter', S)], shoulder: (l, S) => [1.5 * blow(S, SKILLS.shoulder.pct(l) / 100), cast('shoulder', S)], bringdown: (l, S) => [FIGHT.crowd * blow(S, SKILLS.bringdown.pct(l) / 100), cast('bringdown', S)],
  grenade: (l, S, crit) => [spell(14, l, S) * FIGHT.crowd * crit, cast('grenade', S)],
  ember: (l, S, crit) => [spell(7.7, l, S) * 1.4 * crit, cast('ember', S)], immolate: (l, S) => [spell(6.5, l, S) * 2.5 * FIGHT.crowd, cast('immolate', S)], flare: (l, S, crit) => [spell(30, l, S) * FIGHT.crowd * crit, cast('flare', S)],
  shard: (l, S, crit) => [spell(4, l, S) * (3 + Math.floor(l / 6)) * 0.7 * crit, cast('shard', S)], nova: (l, S, crit) => [spell(9, l, S) * FIGHT.crowd * crit, cast('nova', S)],
  spark: (l, S, crit) => [spell(4.2, l, S) * (3 + Math.floor(l / 3)) * 0.6 * crit, cast('spark', S)], chain: (l, S, crit) => [spell(14, l, S) * FIGHT.crowd * crit, cast('chain', S)],
  mine: (l, S, crit) => [spell(17, l, S) * FIGHT.crowd * crit, cast('mine', S)], gas: (l, S) => [spell(6, l, S) * 3 * FIGHT.crowd, cast('gas', S)],
};
/** Machines work while your hands do something else. [how many, how many each shot catches, how much of the time they stand where the fight is] */
const CREW = { drone: (l) => [droneCount(l), 1, 0.9], walker: () => [1, 1.6, 0.8], turret: (l, f) => [f === 2 ? 1 : turretCount(l), 1, 0.6], flamer: (l) => [turretCount(l), 1.4, 0.35], pylon: (l) => [turretCount(l), 1.8, 0.45] };
const suits = (id, w) => { const n = SKILLS[id]?.needs; return !n || Boolean(w[n]); };
/** The skills you fight with: those on your bar, or all you have if there are none on it. */
export function used(hero) { const mine = Object.keys(hero.skills).filter((id) => hero.skills[id] && (USE[id] || CREW[id])), bar = mine.filter((id) => hero.slots?.includes(id)); return bar.length ? bar : mine; }

/** Your damage a second in an ordinary fight. The best mix of your skills that your energy and their recharging allow, plain attacks for the rest, and your machines on top. */
export function damage(hero, S) {
  const w = S.weapon, plain = blow(S) * w.speed * (hero.cls === HEWER && w.melee ? 1 + RHYTHM.faster * BEATS : 1), crit = 1 + (S.crit / 100) * (S.critMult - 1), ids = used(hero); let crew = 0;
  for (const id of ids) if (CREW[id]) { const l = S.skill(id), f = S.form(id), k = kitOf(id, f), [n, caught, there] = CREW[id](l, f); crew += (n + (S.knack?.crew || 0)) * caught * there * k.rate * machineSd(k.base, l) * S.minionMult * S.boost(id) * (1 + (S.minionSpeed || 0) / 100); }
  const list = ids.filter((id) => USE[id] && suits(id, w)).map((id) => { const s = S.sk(id), [base, time] = USE[id](S.skill(id), S, crit), dmg = base * S.boost(id); return { more: dmg - plain * time, time, cost: s.cost(S.skill(id)), gap: Math.max(time, recharge(s, S)) }; }).filter((u) => u.more > 0);
  const tank = S.energyRegen + S.maxEnergy / FIGHT.secs + (plain * (S.energySteal || 0)) / 200, best = (by) => { let time = 1, energy = tank, sum = plain; for (const u of [...list].sort((a, b) => by(b) - by(a))) { const n = Math.max(0, Math.min(1 / u.gap, time / u.time, u.cost > 0 ? energy / u.cost : 1e9)); time -= n * u.time; energy -= n * u.cost; sum += n * u.more; } return sum; };
  return Math.max(best((u) => u.more / u.time), best((u) => u.more / Math.max(0.1, u.cost))) + crew;
}
/** How much monsters of your level have to throw at you before you go down. */
export function toughness(hero, S) {
  const l = hero.level, typical = FIGHT.blow * scale(l).dmg, ice = hero.slots?.includes('barrier') && S.skill('barrier') ? SKILLS.barrier.absorb(S.skill('barrier')) * (1 + (S.spellMult - 1) * 0.5) : 0; let taken = 0;
  for (const e in FIGHT.hurts) taken += FIGHT.hurts[e] * (e === 'phys' ? 1 - armourReduction(S.armour, l) : 1 - S.res[e] / 100);
  taken = Math.max(0.08, taken - (S.dr || 0) / typical) * (1 - (S.block / 100) * 0.7) * (1 - Math.min(60, (S.guard || 0) + (swings(hero, S) ? RHYTHM.steady * BEATS : 0)) / 100);
  const healed = (S.lifeRegen + (blow(S) * S.weapon.speed * (S.lifeSteal || 0)) / 200 + wind(hero, S)) * FIGHT.secs + (S.lifeOnKill || 0) * 4, crewed = used(hero).some((id) => CREW[id]);
  return ((S.maxLife + ice + Math.min(S.maxLife, healed)) / taken) * (crewed ? S.minionLifeMult ** FIGHT.machines : 1);
}

/** The character with it on, in that slot. The bag is left out of it. */
function wearing(hero, it, slot) {
  const equip = { ...hero.equip, [slot]: it }; if (slot === 'weapon' && (baseOf(it).hands === 2 || (pairs(equip.offhand) && !pairs(it)))) equip.offhand = null; if (slot === 'offhand' && equip.weapon && baseOf(equip.weapon).hands === 2) equip.weapon = null; return { ...hero, equip };
}
/** Stats with your own lasting boosts running, as they are in most fights. Without them everything new would look better than it is. */
function ready(hero) { const S = computeStats(hero), on = Object.keys(hero.skills).filter((id) => hero.skills[id] && SKILLS[id]?.buff && hero.slots?.includes(id)); return on.length ? computeStats(hero, on.map((id) => S.sk(id).buff(S.skill(id)))) : S; }
const rate = (hero) => { const S = ready(hero); return { S, dmg: damage(hero, S), tough: toughness(hero, S) }; };
const pct = (a, b) => Math.round((b / Math.max(1e-6, a) - 1) * 100);
/** What does not go into the numbers but matters all the same: [stat, how much of a change is worth a word]. */
const ASIDE = [['move', 5], ['mf', 10]];

/** Whether a power does anything for them: some go with one skill, and some only with a Hewer's beats. */
const useful = (hero, k) => !NEEDS[k] || (NEEDS[k].length ? NEEDS[k].some((id) => hero.skills[id]) : hero.cls === HEWER);
function against(hero, was, it, slot) {
  const now = rate(wearing(hero, it, slot)), dmg = Math.min(999, pct(was.dmg, now.dmg)), tough = Math.min(999, pct(was.tough, now.tough)), { near } = FIGHT, more = [], less = [], log = (v) => Math.log(Math.max(0.01, v));
  for (const [k, n] of ASIDE) { const v = Math.round((now.S[k] || 0) - (was.S[k] || 0)); if (Math.abs(v) >= n) (v > 0 ? more : less).push([k, v]); }
  const powers = (S) => new Set([...Object.keys(S.knack || {}).filter((k) => useful(hero, k)), ...S.procs.map((p) => p.fx + p.on)]), a = powers(was.S), b = powers(now.S), gains = [...b].some((k) => !a.has(k)), loses = [...a].some((k) => !b.has(k));
  const plus = more.length > 0 || gains, minus = less.length > 0 || loses, top = Math.max(dmg, tough), low = Math.min(dmg, tough), up = top >= near, down = low <= -near; let kind;
  if (!up && !down) kind = plus && minus ? 'trade' : plus ? 'better' : minus ? 'worse' : 'same';
  else if (up && !down) kind = minus ? 'trade' : 'better'; else if (down && !up) kind = plus ? 'trade' : 'worse';
  else kind = -low <= 3 && top >= -low * 4 && !minus ? 'better' : top <= 3 && -low >= top * 4 && !plus ? 'worse' : 'trade';
  const idle = isWeapon(it) ? used(hero).filter((id) => suits(id, was.S.weapon) && !suits(id, now.S.weapon)) : [], why = idle.length ? `${SKILLS[idle[0]].name} needs a ${SKILLS[idle[0]].needs === 'gun' ? 'gun' : 'melee weapon'}` : null;
  if (why) kind = kind === 'better' || (kind === 'trade' && dmg > 0) ? 'trade' : 'not';
  return { kind, dmg, tough, more, less, gains, loses, why, slot, score: log(now.dmg / was.dmg) + log(now.tough / was.tough) };
}
/** Guns, things to swing, and what a Psion or an Engineer holds. */
const family = (it) => { const t = baseOf(it).type; return ['pistol', 'rifle', 'shotgun'].includes(t) ? 'gun' : ['blade', 'hammer', 'pick'].includes(t) ? 'melee' : t; };
export const RANK = { better: 4, trade: 3, same: 2, worse: 1, not: 0 }, best = (a, b) => (RANK[b.kind] - RANK[a.kind] || b.score - a.score) > 0 ? b : a;

/**
 * What a thing would do for you, or null if there is nothing to say: chips, and anything unscanned, which keeps its secret.
 * kind: better, trade, same, worse, or not (it does not go with your skills). dmg, tough: change in percent. more, less: other stats that go up or down. gains, loses: a special power.
 * slot: where it does the most good. spare: what it would do for your other weapons, if that is where it belongs. later: what you still need before you can wear it, or null. room: empty sockets
 */
export function fitOf(hero, it) {
  if (!it || it.chip || it.relic || !it.known || Object.values(hero.equip).includes(it)) return null;
  if (barred(hero.cls, baseOf(it).type)) return { kind: 'not', dmg: 0, tough: 0, more: [], less: [], gains: false, loses: false, why: equipProblem(hero, {}, it), slot: 'weapon', score: -99, two: false, later: null, room: 0 };
  const s = baseOf(it).slot, was = rate(hero), alt = hero.alt, two = s === 'module' ? hero.equip.module1 && hero.equip.module2 : pairs(it) && holdsTwo(hero); let fit = against(hero, was, it, slotFor(hero, it));
  if (two) fit = best(fit, against(hero, was, it, s === 'module' ? 'module2' : 'offhand'));
  if ((s === 'weapon' || s === 'offhand') && fit.kind !== 'better' && alt?.weapon && alt.weapon !== it && alt.offhand !== it && (s === 'offhand' || family(it) === family(alt.weapon))) { const other = { ...hero, equip: { ...hero.equip, weapon: alt.weapon, offhand: alt.offhand } }, o = against(other, rate(other), it, slotFor(other, it)); if (o.kind === 'better') fit = { ...fit, spare: { dmg: o.dmg, tough: o.tough } }; }
  const need = baseOf(it).req, S = was.S, short = Object.keys(need || {}).filter((k) => S[k] < need[k]).map((k) => `${need[k]} ${k[0].toUpperCase()}${k.slice(1)}`), lvl = reqLevel(it);
  return { ...fit, two: Boolean(two), later: hero.level < lvl ? `From level ${lvl}` : short.length ? `With ${short.join(' and ')}` : null, room: it.protocol ? 0 : Math.max(0, (it.sockets || 0) - it.chips.length) };
}

// The same few dozen things are asked about every time a panel is drawn, so the answers are kept until something about you changes.
const kept = new WeakMap(), names = new WeakMap(); let n = 0;
const nameOf = (it) => { if (!it) return '-'; if (!names.has(it)) names.set(it, ++n); return `${names.get(it)}${it.known ? '' : '?'}${it.chips?.length || ''}${it.protocol || ''}`; };
export function fitFor(hero, it) {
  if (!it) return null; const key = [hero.level, JSON.stringify([hero.attrs, hero.skills, hero.forms, hero.slots]), ...Object.values(hero.equip).map(nameOf), nameOf(hero.alt?.weapon), nameOf(hero.alt?.offhand), nameOf(it), it.sockets].join(), had = kept.get(it);
  if (had?.key === key) return had.fit; const fit = fitOf(hero, it); kept.set(it, { key, fit }); return fit;
}
/** Whether it beats what you wear and can go straight on. This is what the green arrow means. */
export const beats = (hero, it) => { const f = fitFor(hero, it); return Boolean(f && f.kind === 'better' && !f.later); };
/** Stats that do nothing for this character: another class's skills, and machines you cannot build. */
export const wasted = (hero, k) => ({ skillMarine: 'marine', skillPsion: 'psion', skillEngineer: 'engineer', skillMiner: HEWER, minionDmg: 'engineer', minionLife: 'engineer', minionRegen: 'engineer', minionSpeed: 'engineer' })[k] !== undefined && ({ skillMarine: 'marine', skillPsion: 'psion', skillMiner: HEWER }[k] || 'engineer') !== hero.cls;
