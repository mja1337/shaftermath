// The saved character, and the stats worked out from level, gear, passives and buffs.
import { knownRules } from '../data/rules.js';
import { knownJob } from '../data/contracts.js';
import { knownDay } from '../data/daily.js';
import { ZONES, FIRST, THREATS, MIDNIGHT, nth } from '../data/depth.js';
import { CLASSES, SKILLS, classSkills, MAX_LEVEL, RESPEC_COST } from '../data/classes.js';
import { BASES, SLOTS, MELEE_TYPES, GUN_TYPES, PICKS, pairFor, barred } from '../data/bases.js';
import { SET, UNIQUE, PROTOCOL, CHIPS, powersOf } from '../data/named.js';
import { addStats } from '../data/stats.js';
import { cleanForms, formOf, skillIn, canPick, FORMS } from '../data/forms.js';
import { itemStats, itemProcs, itemArmour, weaponDamage, reqLevel, baseOf, makeChip, keepOld, worthCue as itemCue, lootFilters } from './items.js';
import { makeGrid, autoPlace, findSpot, removeItem } from './grid.js';
import { STACK, countOf, stow, takeOut } from './tray.js';
import { clamp, uid, newSeed } from '../core/util.js';
import { beats } from './fit.js';

export const xpFor = (lvl) => Math.round(60 * lvl ** 1.9);
export const ATTRS = ['might', 'reflex', 'vitality', 'focus'];

function plainItem(baseId) {
  const b = BASES[baseId];
  const it = { uid: uid(), base: baseId, ilvl: 1, rarity: 'normal', known: true, stats: {}, sockets: 0, chips: [] };
  if (b.dmg) it.dmg = [...b.dmg];
  if (b.armour) it.armour = b.armour[0];
  return it;
}

export function createHero(name, cls, hardcore = false) {
  const c = CLASSES[cls];
  const hero = {
    v: 1, zones: ZONES.length, threats: MIDNIGHT, id: uid(), name, cls, hardcore, dead: false, created: Date.now(), played: 0,
    level: 1, xp: 0, attrPoints: 0, skillPoints: c.startSkills.length, attrs: { ...c.base }, skills: {}, forms: {},
    slots: ['attack', null, null, null, null, null],
    equip: Object.fromEntries(SLOTS.map((s) => [s, null])), inv: makeGrid(10, 4), credits: 60,
    alt: { weapon: null, offhand: null }, set2: false, stims: 4, cells: 3, scans: 3, beacons: 2, grades: { stim: 1, cell: 1 },
    spread: 1, run: newRun(1), mines: {}, tierUnlocked: 1, quests: {}, kills: 0, deaths: 0, found: { set: 0, unique: 0, protocol: 0 },
  };
  hero.equip.weapon = plainItem(c.start[0]);
  if (c.start[1]) (pairFor(BASES[c.start[1]].type)?.cls === cls ? hero.equip : hero.alt)[pairFor(BASES[c.start[1]].type)?.cls === cls ? 'offhand' : 'weapon'] = plainItem(c.start[1]);
  hero.equip.chest = plainItem('chest1');
  for (const id of c.startSkills) learnSkill(hero, id);
  return hero;
}

/**
 * What a shift keeps apart from the basics. over: it started in Overtime, so it has nothing above that. dig: how often Overtime has been dug again.
 * shift: which contract this is in the same mine, 0 for the first, see shiftOf. met: the deepest floor of Overtime whose quota is met. daily: the day, if it is a daily shift. clock, deaths, finish: how that is going, in seconds.
 */
const EXTRA = { over: false, shift: 0, dig: 0, met: 0, daily: null, clock: 0, deaths: 0, finish: 0 };
/** One shift in the mine: its layout seed, difficulty, special rules (see data/rules.js), contract, lifts found, bodies left behind, and which bosses are dead, { foreman: true }. */
export const newRun = (tier, rules = [], job = null, more = {}) => ({ seed: newSeed(), tier, rules: knownRules(rules), job: knownJob(job), lifts: [1], corpses: [], cleared: {}, ...EXTRA, ...more });
/** Which of your mines a shift is. Every Threat Level has its own, and so does Overtime. A daily shift is nobody's. */
export const mineOf = (run) => (run.daily ? null : run.over ? 'over' : run.tier);
/** The mine you are leaving waits in hero.mines, as you left it: lifts, dead bosses, contract and all. Bodies are carried up to town, so none wait there. @param to the one you are going to */
export function leaveMine(hero, to) { const at = mineOf(hero.run), kept = hero.mines[to]; if (at && at !== to) hero.mines[at] = { ...hero.run, corpses: [] }; if (to) delete hero.mines[to]; return kept; }
/** A Threat Level that has been opened and never been tried, or 0. */
export const untried = (hero) => { const t = hero.tierUnlocked; return t > 1 && mineOf(hero.run) !== t && !hero.mines[t] && !beaten(hero, 0, t) ? t : 0; };
/** Where the lift goes in one of your mines, whether you have been there or not. */
export const minesLifts = (hero, k) => (mineOf(hero.run) === k ? hero.run : hero.mines[k])?.lifts || (k === 'over' ? [] : openLifts(hero, k));
/** The bosses that are dead on a shift, without anything made up. */
export const cleanDead = (d) => Object.fromEntries(ZONES.filter((z) => d?.[z.boss] === true).map((z) => [z.boss, true]));
/** Whether a character has beaten a zone's boss on a Threat Level. */
export const beaten = (hero, zone, tier) => Boolean(hero.quests[ZONES[zone].boss + tier]);
/** Where the lift goes as a shift starts: the top, and the top of every zone whose way in you have already won. */
export const openLifts = (hero, tier) => ZONES.filter((z, i) => !i || beaten(hero, i - 1, tier)).map((z) => z.from);
/**
 * Characters from before the latest zones. The boss of the last zone they knew was the last one there was, and Overtime began right under it.
 * Nothing they had won is taken away: Threat Levels stay open, and so does Overtime for those who had reached it, on the shift they are on too.
 */
export function modernise(hero) {
  if (!hero.spread) { const sets = [hero, ...Object.values(hero.mines || {}), hero.run].flatMap((r) => r?.corpses || []), all = [...Object.values(hero.equip), ...Object.values(hero.alt || {}), hero.held, ...hero.inv.items.map((e) => e.it), ...[...sets, ...(hero.away || [])].flatMap((c) => Object.values(c?.items || {}))]; all.forEach(keepOld); hero.spread = 1; } // chips have asked for higher levels since then
  if (hero.zones >= ZONES.length) return oneMore(hero); const { run } = hero, end = ZONES[(hero.zones || 1) - 1], over = (f) => (f > end.to ? f + FIRST - end.to - 1 : f); hero.zones = ZONES.length;
  if (hero.quests[`${end.boss}3`] || hero.deep > 0 || run.over) hero.quests.over = true;
  for (const r of Object.values(hero.mines || {})) modern(hero, r, end, over);
  const up = (run.corpses || []).filter((c) => c.floor > end.to); for (const c of up) Object.assign(c, { floor: 0, x: 17, y: 13.2 }); // those tunnels have changed, so bodies come up to town
  modern(hero, run, end, over); oneMore(hero);
}
/**
 * Characters from when there were three Threat Levels. What was Midnight to them is Threat Level 3 now and has not changed, so none of their mines move.
 * Whoever had beaten it finds the new Midnight open. Overtime began right under it, and becomes a mine of its own for those who had it open.
 */
function oneMore(hero) {
  if (hero.threats >= MIDNIGHT) return; hero.threats = MIDNIGHT; hero.mines ||= {}; if (hero.tierUnlocked > 2) hero.renamed = true; // said once, in town
  if (hero.tierUnlocked === 3 && beaten(hero, ZONES.length - 1, 3)) hero.tierUnlocked = MIDNIGHT;
  for (const r of [hero.run, hero.mines[3]]) {
    if (!r || r.over || r.daily || r.tier !== 3 || !(r.met > 0 || r.lifts?.some(nth))) continue;
    if (mineOf(hero.run) !== 'over' && !hero.mines.over) hero.mines.over = { ...r, over: true, job: null, rules: [], lifts: [...new Set([FIRST, ...r.lifts.filter(nth)])], corpses: [], cleared: Object.fromEntries(ZONES.map((z) => [z.boss, true])) };
    r.lifts = r.lifts.filter((f) => !nth(f)); r.met = 0; for (const c of r.corpses || []) if (nth(c.floor)) Object.assign(c, { floor: 0, x: 17, y: 13.2 });
  }
}
function modern(hero, run, end, over) {
  const below = !run.over && [run.met || 0, ...(run.lifts || [])].some((f) => f > end.to);
  run.lifts = (run.lifts || [1]).map(over); run.met = over(run.met || 0); run.cleared = below || run.over ? Object.fromEntries(ZONES.map((z) => [z.boss, true])) : run.cleared?.boss ? { foreman: true } : cleanDead(run.cleared);
  if (!run.over && !run.daily) run.lifts = [...new Set([...run.lifts, ...openLifts(hero, run.tier)])];
}
/** The mines that wait for you, from a save. Anything that is not one is dropped, and so is a second copy of the one you are in. */
export function cleanMines(hero) {
  const all = {}, floor = (f) => Number.isInteger(f) && f > 0;
  for (const k of [...THREATS, 'over']) { const r = hero.mines?.[k]; if (!r || !Number.isFinite(r.seed) || k === mineOf(hero.run) || k > hero.tierUnlocked) continue; all[k] = cleanShift({ ...newRun(k === 'over' ? MIDNIGHT : k), ...r, tier: k !== 'over' ? k : r.tier === 3 ? 3 : MIDNIGHT, over: k === 'over', daily: null, rules: knownRules(r.rules), corpses: [], lifts: [...new Set([...(Array.isArray(r.lifts) ? r.lifts : []).filter(floor), ...(k === 'over' ? [FIRST] : openLifts(hero, k))])] }); }
  hero.mines = all;
}
/** Brings a shift from a save up to date, without losing the object others hold on to. */
export function cleanShift(run) {
  const n = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
  return Object.assign(run, { cleared: cleanDead(run.cleared), job: knownJob(run.job), over: run.over === true, shift: Math.round(n(run.shift)), dig: Math.round(n(run.dig)), met: Math.round(n(run.met)), daily: knownDay(run.daily), clock: n(run.clock), deaths: Math.round(n(run.deaths)), finish: Math.round(n(run.finish)) });
}

// ---------- levelling ----------

export function gainXp(hero, xp) {
  if (hero.level >= MAX_LEVEL) return 0;
  hero.xp += Math.round(xp);
  let ups = 0;
  while (hero.level < MAX_LEVEL && hero.xp >= xpFor(hero.level)) {
    hero.xp -= xpFor(hero.level);
    hero.level++; hero.attrPoints += 5; hero.skillPoints += 1; ups++;
  }
  if (hero.level >= MAX_LEVEL) hero.xp = 0;
  return ups;
}

export function skillLock(hero, id) {
  const s = SKILLS[id], have = hero.skills[id] || 0; if (s.soon) return 'Not ready yet';
  if (have >= s.max) return 'Maxed';
  if (s.req && !hero.skills[s.req]) return `Needs ${SKILLS[s.req].name}`;
  if (hero.level < s.lvl + have) return `Needs level ${s.lvl + have}`;
  if (hero.skillPoints < 1) return 'No skill points';
  return null;
}
/** Points that could be spent now. One for a skill only counts if there is a skill to put it in. */
export const unspent = (hero) => ({ attrs: hero.attrPoints, skills: hero.skillPoints > 0 && classSkills(hero.cls).some((s) => !skillLock(hero, s.id)) ? hero.skillPoints : 0 });
export function learnSkill(hero, id) {
  if (skillLock(hero, id)) return false;
  hero.skillPoints--;
  hero.skills[id] = (hero.skills[id] || 0) + 1;
  // First point in an active skill puts it on the bar if there is room.
  if (hero.skills[id] === 1 && SKILLS[id].type !== 'passive' && !hero.slots.includes(id)) {
    const free = hero.slots.indexOf(null);
    if (free > 0) hero.slots[free] = id;
  }
  return true;
}
/** Chooses a version of a skill. free: somewhere you may change your mind, which is in town. */
export function pickForm(hero, id, f, free = true) {
  if (!FORMS[id] || (f !== 1 && f !== 2) || !(canPick(hero, id) || (free && formOf(hero, id))) || hero.forms?.[id] === f) return false; hero.forms = { ...cleanForms(hero), [id]: f }; return true;
}
/** What it costs to have every point back. A Hewer gets the first one free, because points used to be worth something only in Twin Cut. */
export const resetCost = (hero) => (hero.cls === 'miner' && !hero.reset ? 0 : RESPEC_COST(hero.level));
export function respec(hero) {
  const c = CLASSES[hero.cls]; hero.reset = true;
  hero.skillPoints += Object.values(hero.skills).reduce((a, b) => a + b, 0);
  hero.attrPoints += ATTRS.reduce((a, k) => a + hero.attrs[k] - c.base[k], 0);
  hero.attrs = { ...c.base }; hero.skills = {}; hero.forms = {};
  hero.slots = hero.slots.map((s) => (s === 'attack' ? s : null));
}

/** What somebody would have to take off to become this class, as [which set, which hand]. Only what they hold: anybody can wear a hat. */
export function shed(hero, cls) {
  const out = []; for (const set of [hero.equip, spareSet(hero)]) for (const s of ['weapon', 'offhand']) { const it = set[s]; if (it && (barred(cls, baseOf(it).type) || (s === 'offhand' && pairs(it) && pairFor(baseOf(it).type).cls !== cls))) out.push([set, s]); } return out;
}
const spentOn = (hero) => Object.values(hero.skills).reduce((a, b) => a + b, 0);
/** The points they would have to spend again. A class that starts with one skill more starts with a point more. */
export const newPoints = (hero, cls) => ({ skills: Math.max(0, hero.skillPoints + spentOn(hero) + CLASSES[cls].startSkills.length - CLASSES[hero.cls].startSkills.length), attrs: hero.attrPoints + ATTRS.reduce((a, k) => a + hero.attrs[k] - CLASSES[hero.cls].base[k], 0) });
/** Makes somebody another class, or the same one with every point back. What they cannot hold any more goes into their bag, and without room for it nothing happens at all. Returns whether it did. */
export function changeClass(hero, cls) {
  if (!Object.hasOwn(CLASSES, cls)) return false; const off = shed(hero, cls), things = off.map(([set, s]) => set[s]), bag = { ...hero.inv, items: [...hero.inv.items] }; if (!things.every((it) => autoPlace(bag, it))) return false;
  const p = newPoints(hero, cls); hero.inv.items = bag.items; for (const [set, s] of off) set[s] = null;
  hero.cls = cls; hero.skills = {}; hero.forms = {}; hero.attrs = { ...CLASSES[cls].base }; hero.skillPoints = p.skills; hero.attrPoints = p.attrs; hero.slots = hero.slots.map((s) => (s === 'attack' ? s : null)); hero.reset = true;
  if (!hero.equip.weapon && hero.alt.weapon) swapSets(hero); if (!hero.equip.weapon) hero.equip.weapon = plainItem(CLASSES[cls].start[0]); settleHands(hero); return true; // nobody is sent down with empty hands
}

// ---------- gear ----------

export const setPieces = (hero, setId) => [...new Set(SLOTS.map((s) => hero.equip[s]).filter((i) => i?.known && i.set === setId).map((i) => i.piece))];

export function equipProblem(hero, S, it) {
  if (it.chip) return 'Slot chips into socketed gear'; if (it.relic) return 'Use it from your bag';
  if (!it.known) return 'Scan it first';
  if (barred(hero.cls, baseOf(it).type)) return baseOf(it).type === PICKS.type ? 'Only a Hewer can use picks' : 'A Hewer does not use guns';
  if (hero.level < reqLevel(it)) return `Requires level ${reqLevel(it)}`;
  for (const k in baseOf(it).req) if (S[k] < baseOf(it).req[k]) return `Requires ${baseOf(it).req[k]} ${k}`;
  return null;
}
/** Whether this is something you can hold two of: pistols for a Marine, picks for a Hewer. */
export const pairs = (it) => Boolean(it) && !it.chip && Boolean(pairFor(baseOf(it).type));
/** Whether these two go together, one in each hand. */
const alike = (a, b) => pairs(a) && pairs(b) && baseOf(a).type === baseOf(b).type;
/** Whether somebody could hold a second one of what is in their main hand, or holds one already. set: what is in their hands, or the spare set. */
const readyForTwo = (hero, set) => pairs(set?.weapon) && pairFor(baseOf(set.weapon).type).cls === hero.cls;
export const holdsTwo = (hero, set = hero.equip) => readyForTwo(hero, set) && alike(set.weapon, set.offhand);
/** One of a pair that is left on its own goes to the main hand. One that no longer goes with the other hand goes in the bag. */
export function settleHands(hero) {
  for (const set of [hero.equip, hero.alt]) if (pairs(set?.offhand) && !holdsTwo(hero, set)) { if (!set.weapon) { set.weapon = set.offhand; set.offhand = null; } else if (autoPlace(hero.inv, set.offhand)) set.offhand = null; }
}
export function slotFor(hero, it) {
  const s = baseOf(it).slot; if (alike(it, hero.equip.weapon) && readyForTwo(hero, hero.equip) && !hero.equip.offhand) return 'offhand';
  return s === 'module' ? (!hero.equip.module1 ? 'module1' : !hero.equip.module2 ? 'module2' : 'module1') : s;
}
/** What you wear that something new would have to be better than: both modules, or everything a two-handed weapon takes the place of. [name of its slot, item, whether it comes off if you equip this now] */
export function rivalsOf(hero, it) {
  const to = slotFor(hero, it), s = baseOf(it).slot, guns = s === 'weapon' && holdsTwo(hero), either = s === 'module' || (guns && pairs(it)), all = s === 'module' ? ['module1', 'module2'] : baseOf(it).hands === 2 || guns ? ['weapon', 'offhand'] : [filledBy(hero, to)];
  return all.filter((k) => hero.equip[k] && hero.equip[k] !== it).map((k) => [k, hero.equip[k], !either || k === to]);
}
export const slotAccepts = (slot, it, hero) => baseOf(it).slot === (slot.startsWith('module') ? 'module' : slot) || (slot === 'offhand' && Boolean(hero) && alike(it, hero.equip.weapon) && readyForTwo(hero, hero.equip));

/** The slot whose item fills this one: a two-handed weapon takes up the off-hand slot as well. */
export const filledBy = (hero, slot) => (slot === 'offhand' && !hero.equip.offhand && hero.equip.weapon && baseOf(hero.equip.weapon).hands === 2 ? 'weapon' : slot);

/** The weapon set you are not holding. Characters from before there were two sets get an empty one. */
export const spareSet = (hero) => (hero.alt ||= { weapon: null, offhand: null });
export const spareEmpty = (hero) => !hero.alt?.weapon && !hero.alt?.offhand;
/** Trades the weapon and off-hand you hold for the other set. Only what you hold counts towards your stats. */
export function swapSets(hero) {
  const alt = spareSet(hero), { weapon, offhand } = hero.equip;
  Object.assign(hero.equip, alt); hero.alt = { weapon, offhand }; hero.set2 = !hero.set2;
}
/** Everything worn, both weapon sets included, by the name it has on a body: the spare set is weapon2 and offhand2. */
export const allWorn = (hero) => Object.fromEntries([...SLOTS.map((s) => [s, hero.equip[s]]), ['weapon2', hero.alt?.weapon], ['offhand2', hero.alt?.offhand]].filter(([, it]) => it));
/** Three chips of one kind become one of the next kind. They come from the first grid, which is your bag, then from the stacks of the stash (stash, see tray.js), then from the other grids. The new one goes where the first came from. Null if there are not three, or no room, and then nothing moves. */
export function fuse(grids, id, stash = null) {
  const next = CHIPS[CHIPS.findIndex((c) => c.id === id) + 1], loose = (l) => l.flatMap((g) => g.items.filter((e) => e.it.chip === id).map((e) => [g, e.it])), found = [...loose(grids.slice(0, 1)), ...Array.from({ length: countOf(stash, id) }, () => [stash, null]), ...loose(grids.slice(1))].slice(0, 3); if (!next || found.length < 3) return null;
  const onto = found[0][1] === null, spare = onto && countOf(stash, next.id) >= STACK && grids.find((g) => findSpot(g, makeChip(next.id))); if (spare === undefined) return null;
  for (const [g, it] of found) if (it) removeItem(g, it); else takeOut(g, id); const it = makeChip(next.id), to = onto ? spare || stash : found[0][0]; if (onto && !spare) stow(stash, it); else autoPlace(to, it); return { it, to, stacked: onto && !spare, from: found.map(([g]) => g) };
}
export function stripAll(hero) { const items = allWorn(hero); for (const s of SLOTS) hero.equip[s] = null; hero.alt = { weapon: null, offhand: null }; return items; }
/** Puts something from a body back where it was, or in the bag if that place is taken. False if there is no room. */
export function wearAgain(hero, name, it) {
  const spare = name.endsWith('d2') || name === 'weapon2', set = spare ? spareSet(hero) : hero.equip, s = spare ? name.slice(0, -1) : name;
  const clash = (s === 'offhand' && set.weapon && (baseOf(set.weapon).hands === 2 || (pairs(it) && !(alike(it, set.weapon) && readyForTwo(hero, set))))) || (s === 'weapon' && baseOf(it).hands === 2 && set.offhand);
  if (!set[s] && !clash) { set[s] = it; return true; }
  return autoPlace(hero.inv, it);
}

/** Puts an item in a slot. Returns { ok, out, why }: `out` is whatever came off that slot. */
export function equipItem(hero, S, it, slot = slotFor(hero, it)) {
  const why = equipProblem(hero, S, it);
  if (why) return { ok: false, why };
  const two = baseOf(it).hands === 2; if (slot === 'offhand' && !slotAccepts(slot, it, hero)) return { ok: false, why: 'That does not go there' };
  if (slot === 'weapon' && hero.equip.offhand && (two || (holdsTwo(hero) && !alike(it, hero.equip.weapon)))) {
    if (!autoPlace(hero.inv, hero.equip.offhand)) return { ok: false, why: `No room for your ${pairs(hero.equip.offhand) ? `other ${baseOf(hero.equip.offhand).type}` : 'off-hand item'}` };
    hero.equip.offhand = null;
  }
  if (slot === 'offhand' && hero.equip.weapon && baseOf(hero.equip.weapon).hands === 2) {
    if (!autoPlace(hero.inv, hero.equip.weapon)) return { ok: false, why: 'No room for your two-handed weapon' };
    hero.equip.weapon = null;
  }
  const out = hero.equip[slot];
  hero.equip[slot] = it;
  return { ok: true, out };
}

/**
 * The empty place something new goes straight into, or null. Nothing you wear is ever moved to make room for it.
 * @param S your stats as they are now
 */
export function placeFor(hero, S, it) {
  if (!it || equipProblem(hero, S, it)) return null; const slot = slotFor(hero, it); if (slot === 'offhand' && pairs(it) && !(computeStats({ ...hero, equip: { ...hero.equip, offhand: it } }).dps > computeStats(hero).dps)) return null; // a poor one would only hold the good one back
  return hero.equip[slot] || filledBy(hero, slot) !== slot || (baseOf(it).hands === 2 && hero.equip.offhand) ? null : slot;
}
/** Plain gear that is no use to you as it is: no sockets, no empty place for it, and no better than what is there. */
export function dull(hero, S, it) {
  if (it.chip || it.relic || it.rarity !== 'normal' || it.sockets || placeFor(hero, S, it)) return false; const slot = slotFor(hero, it), cur = hero.equip[filledBy(hero, slot)];
  if (barred(hero.cls, baseOf(it).type) || (slot === 'offhand' && pairs(it))) return true; if (slot !== 'weapon') return !cur || itemArmour(it) <= itemArmour(cur); const hit = (i) => { const [a, b] = weaponDamage(i); return (a + b) * baseOf(i).speed; }; return Boolean(cur) && hit(it) <= Math.min(hit(cur), holdsTwo(hero) ? hit(hero.equip.offhand) : Infinity);
}
/** A plain white that fills an empty place, or beats what is there on armour or weapon damage. Sockets alone do not count. */
function whiteUpgrade(hero, S, it) {
  if (!hero || !S || !it || it.chip || it.relic || it.rarity !== 'normal' || !it.known) return false;
  if (placeFor(hero, S, it)) return true;
  const slot = slotFor(hero, it), cur = hero.equip[filledBy(hero, slot)];
  if (!cur || barred(hero.cls, baseOf(it).type) || (slot === 'offhand' && pairs(it))) return false;
  if (slot !== 'weapon') return itemArmour(it) > itemArmour(cur);
  const hit = (i) => { const [a, b] = weaponDamage(i); return (a + b) * baseOf(i).speed; };
  return hit(it) > Math.min(hit(cur), holdsTwo(hero) ? hit(hero.equip.offhand) : Infinity);
}
/** Quiet pickup mark: upgrades, Register finds, and Protocol bases. Missing filters keep the defaults, which start on. */
export function worthCue(hero, S, it, filters, stash) {
  if (!it) return false;
  if (itemCue(it, filters, stash, hero?.cls)) return true;
  const f = lootFilters(filters);
  if (!f.upgrades || it.chip || it.relic || !hero) return false;
  if (it.known && beats(hero, it)) return true;
  return whiteUpgrade(hero, S, it);
}

/** Equip straight from a grid, swapping the old item back into it. If it cannot finish, nothing moves. */
export function equipFromGrid(hero, S, grid, it, slot) {
  const undo = { equip: { ...hero.equip }, inv: [...hero.inv.items], grid: [...grid.items] };
  if (!removeItem(grid, it)) return { ok: false };
  const res = equipItem(hero, S, it, slot);
  if (res.ok && (!res.out || autoPlace(grid, res.out))) return res;
  hero.equip = undo.equip; hero.inv.items = undo.inv; grid.items = undo.grid;
  return { ok: false, why: res.why || 'No room to swap' };
}

// ---------- derived stats ----------

const CLASS_SKILL_STAT = { marine: 'skillMarine', psion: 'skillPsion', engineer: 'skillEngineer', miner: 'skillMiner' };
const FIST = { type: 'fist', name: 'Fists', speed: 1.4, range: 1.3, hands: 1 };

/** @param buffs array of stat objects currently active on the player */
export function computeStats(hero, buffs = []) {
  const c = CLASSES[hero.cls], S = {}, procs = [], knacks = [];
  let gearArmour = 0;
  const sets = {}, twin = holdsTwo(hero);
  for (const slot of SLOTS) {
    const it = hero.equip[slot];
    if (!it || (slot === 'offhand' && pairs(it) && !twin)) continue;
    addStats(S, itemStats(it));
    // Enhanced damage and armour already count on the item itself.
    if (baseOf(it).slot === 'weapon') S.dmgPct = 0;
    S.defPct = 0;
    gearArmour += itemArmour(it);
    procs.push(...itemProcs(it)); if (it.unique && it.known) knacks.push(...powersOf(UNIQUE[it.unique])); if (it.protocol) knacks.push(...powersOf(PROTOCOL[it.protocol]));
    if (it.set && it.known) (sets[it.set] ||= new Set()).add(it.piece);
  }
  for (const id in sets) { for (const n in SET[id].bonus) if (sets[id].size >= n) addStats(S, SET[id].bonus[n]); if (sets[id].size >= SET[id].pieces.length) knacks.push(...powersOf(SET[id])); }
  for (const b of buffs) addStats(S, b);

  const bonus = (S.skillAll || 0) + (S[CLASS_SKILL_STAT[hero.cls]] || 0);
  const extra = (id) => (SKILLS[id].own ? 0 : bonus + (S[`lv_${id}`] || 0)), skill = (id) => (hero.skills[id] ? hero.skills[id] + extra(id) : 0);
  const boost = (id) => 1 + (S[`sd_${id}`] || 0) / 100, swift = (id) => 1 + (S[`cd_${id}`] || 0) / 100; // what gear does for one skill alone
  const form = (id) => formOf(hero, id), sk = (id) => skillIn(id, form(id)); let field = 0;
  for (const q of classSkills(hero.cls)) if (q.passive && skill(q.id)) { const s = sk(q.id); addStats(S, s.passive(skill(q.id))); if (s.knack) field += s.knack(skill(q.id))[1]; }

  const g = (k) => S[k] || 0;
  const out = { ...S, procs, skill, extra, boost, swift, form, sk, skillBonus: bonus, knack: null };
  for (const [id, v] of knacks) (out.knack ||= {})[id] = Math.max(out.knack[id] || 0, v ?? 1); // two of the same do not add up
  if (field) (out.knack ||= {}).plating = (out.knack.plating || 0) + field; // but a field of your own adds to the one an item gives you
  for (const k of ATTRS) out[k] = hero.attrs[k] + g(k) + g('attrs');
  const L = hero.level - 1;
  out.ownLife = c.life + L * c.lifeLvl; // what the class has at this level, before gear and attributes
  out.maxLife = Math.max(1, Math.round((c.life + L * c.lifeLvl + (out.vitality - c.base.vitality) * 3 + g('life')) * (1 + g('lifePct') / 100)));
  out.maxEnergy = Math.max(1, Math.round((c.energy + L * c.energyLvl + (out.focus - c.base.focus) * 1.6 + g('energy')) * (1 + g('energyPct') / 100)));
  out.armour = Math.round((gearArmour + g('armour') + out.reflex * 0.35) * (1 + g('armourPct') / 100));
  out.res = {};
  for (const [el, k] of [['heat', 'resHeat'], ['cryo', 'resCryo'], ['volt', 'resVolt'], ['toxin', 'resToxin']]) out.res[el] = clamp(g(k) + g('resAll'), -100, 75);
  out.block = Math.min(60, g('block'));
  out.crit = Math.min(75, 4 + out.reflex * 0.06 + g('crit'));
  out.critMult = 1.6 + g('critDmg') / 100;
  out.moveSpeed = 4.1 * (1 + Math.min(90, g('move')) / 100);
  out.lifeRegen = 0.4 + out.maxLife * 0.003 + g('lifeRegen');
  out.energyRegen = (0.9 + out.maxEnergy * 0.028) * (1 + g('energyRegen') / 100);
  out.spellMult = 1 + (g('spell') + g('allDmg') + (out.focus - 10) * 0.95) / 100;
  out.minionMult = 1 + (g('minionDmg') + (out.focus - 10) * 0.35) / 100;
  out.minionLifeMult = 1 + g('minionLife') / 100;
  out.castMult = 1 + Math.min(120, g('fcr')) / 100; out.ready = g('ready') > 0;
  out.lightRadius = clamp(6.5 + g('light') * 0.7, 3.5, 11);
  out.stimCap = 6 + g('stimCap');

  const wi = hero.equip.weapon, wb = wi ? baseOf(wi) : FIST;
  let [lo, hi] = wi ? weaponDamage(wi) : [1, 3];
  const attr = MELEE_TYPES.includes(wb.type) || wb.type === 'fist' ? 'might' : GUN_TYPES.includes(wb.type) ? 'reflex' : 'focus';
  const k = 1 + ((out[attr] - 10) * 1 + g('allDmg')) / 100;
  const gradeOf = (it) => clamp((+it.base.slice(-1) - 1) / 3, 0, 1), names = twin && [wi, hero.equip.offhand].map((it) => baseOf(it).name);
  // One in each hand: each shot or swing does what the one it came from does. Whatever only needs one number goes by the two together.
  const hands = twin ? [wi, hero.equip.offhand].map((it) => { const [a, b] = weaponDamage(it); return { min: a * k, max: b * k, grade: gradeOf(it), own: UNIQUE[it.unique]?.knack?.[0] }; }) : null; if (hands) { lo = (hands[0].min + hands[1].min) / 2 / k; hi = (hands[0].max + hands[1].max) / 2 / k; }
  out.weapon = {
    hands, type: wb.type, name: twin ? (names[0] === names[1] ? `Two ${names[0]}s` : names.join(' and ')) : wi ? wb.name : 'Fists', grade: wi ? gradeOf(wi) : 0, ranged: Boolean(wb.ranged), gun: GUN_TYPES.includes(wb.type), melee: !wb.ranged, arc: wb.arc, psi: wb.psi,
    range: wb.range, pellets: wb.pellets || 1, min: lo * k, max: hi * k, speed: wb.speed * (twin ? pairFor(wb.type).speed : 1) * (1 + Math.min(150, g('ias')) / 100),
    elem: { heat: g('heat'), cryo: g('cryo'), volt: g('volt'), toxin: g('toxin') },
  };
  out.dps = Math.round(((out.weapon.min + out.weapon.max) / 2 * out.weapon.pellets + g('heat') + g('cryo') + g('volt') + g('toxin')) * out.weapon.speed * (1 + (out.crit / 100) * (out.critMult - 1)));
  return out;
}

export const armourReduction = (armour, mlvl) => Math.min(0.75, armour / (armour + 45 + 14 * mlvl));
