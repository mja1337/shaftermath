// Item instances: rolling, naming, stats and tooltips. Items are plain JSON so they save as they are.
import { BASES, TYPE_WEIGHT, WEAPON_TYPES, PICKS, pairFor, barred } from '../data/bases.js';
import { PREFIXES, SUFFIXES, RARE_FIRST, RARE_LAST } from '../data/affixes.js';
import { fmtKnack } from '../data/knacks.js';
import { RELICS } from '../data/relics.js';
import { UNIQUES, UNIQUE, SETS, SET, SET_PIECE, CHIPS, CHIP, PROTOCOLS, PROTOCOL, powersOf } from '../data/named.js';
import { STATS, ELEMENTS, ELEMENT_COLOR, addStats, fmtStat, fmtProc } from '../data/stats.js';
import { rng, uid } from '../core/util.js';
import { entered } from './register.js';

export const RARITY = {
  normal: { name: 'Normal', color: '#e6e6e6', rank: 0 },
  magic: { name: 'Magic', color: '#7a9bff', rank: 1 },
  rare: { name: 'Rare', color: '#ffe45c', rank: 2 },
  set: { name: 'Set', color: '#3fdc5a', rank: 3 },
  unique: { name: 'Unique', color: '#d9a441', rank: 4 },
};
/** One of a Kind: the rarest uniques there are. */
export const CORKER_COLOR = '#ff86e6';
export const isCorker = (it) => Boolean(it?.unique && UNIQUE[it.unique]?.corker);
export const PROTOCOL_COLOR = '#ff9d5c';
/** Epic Protocols: nothing in the game is better. */
export const EPIC_COLOR = '#58f5e6';
export const isEpic = (it) => Boolean(it?.protocol && PROTOCOL[it.protocol]?.epic);
export const CHIP_COLOR = '#ffa24d';
const SOCKETED_COLOR = '#9aa3ad';
/** Default pickup-cue toggles. All three start on, so the ground marks loot worth taking. */
export const LOOT_CUE = { upgrades: true, register: true, bases: true };
/** Keep only the three current keys. Leftover rarity toggles from an older save are ignored. */
export function lootFilters(filters) {
  const src = filters && typeof filters === 'object' ? filters : {};
  return { upgrades: src.upgrades ?? LOOT_CUE.upgrades, register: src.register ?? LOOT_CUE.register, bases: src.bases ?? LOOT_CUE.bases };
}
/** Which Register part a drop belongs to, even before it is scanned. */
export function registerFind(it) {
  if (!it) return null;
  if (it.unique && UNIQUE[it.unique]) return [UNIQUE[it.unique].corker ? 'corker' : 'unique', it.unique];
  if (it.set && SET_PIECE[it.piece]) return ['set', it.piece];
  return it.protocol && PROTOCOL[it.protocol] ? ['proto', it.protocol] : null;
}
const registerCue = (it, stash) => { const q = registerFind(it); return Boolean(q && !entered(stash, q[0], q[1])); };
/** A plain white whose sockets can still run a Protocol that is not in the Register. */
export function protocolBase(it, stash, cls) {
  if (!it || it.chip || it.relic || it.rarity !== 'normal' || !it.sockets || it.protocol) return false;
  if (cls && barred(cls, baseOf(it).type)) return false;
  return openTo({ ...it, known: true, chips: it.chips || [] }).some((p) => !entered(stash, 'proto', p.id));
}

/**
 * Whether a ground item gets the quiet pickup mark for a Register find or a Protocol base.
 * Upgrades need the wearer, see worthCue() in hero.js.
 */
export function worthCue(it, filters, stash, cls) {
  if (!it) return false;
  const f = lootFilters(filters);
  return Boolean((f.register && registerCue(it, stash)) || (f.bases && protocolBase(it, stash, cls)));
}

// One-in-N odds for each item, before Rare Tech bonuses. These are the slot machine's reels.
export const ODDS = { unique: 320, set: 240, rare: 18, magic: 3.4 };
/** And one unique in so many is one of a kind. */
export const CORKER = 25;

export const isWeapon = (it) => WEAPON_TYPES.includes(BASES[it.base].type);
export const baseOf = (it) => BASES[it.base];

const rollRange = ([a, b], r) => r.int(a, b);
const rollStats = (stats, r) => Object.fromEntries(Object.entries(stats).map(([k, v]) => [k, rollRange(v, r)]));

/** Whether something turns up on a Threat Level at all, whatever its level: q is a base, a unique or a set. */
export const turnsUp = (q, threat) => (q.from || 1) <= threat && (!q.base || (BASES[q.base].from || 1) <= threat);

/** Uniques and sets from far above turn up less the deeper you are: half as often for every twelve levels past the first fifteen. */
const fresh = (ilvl) => (q) => q.w * 2 ** (-Math.max(0, ilvl - q.lvl - 15) / 12);
function pickBase(ilvl, r, type, cls, threat) {
  const pool = Object.values(BASES).filter((b) => !['chip', 'relic'].includes(b.type) && b.lvl <= ilvl && turnsUp(b, threat) && (type ? b.type === type : !barred(cls, b.type)));
  // Higher tiers are favoured once unlocked, but old junk still turns up.
  const best = {};
  for (const b of pool) best[b.type] = Math.max(best[b.type] ?? 0, b.tier);
  return r.weighted(pool, (b) => TYPE_WEIGHT[b.type] * [6, 3, 1, 0.5, 0.25, 0.12, 0.06][best[b.type] - b.tier]);
}

function rollRarity(ilvl, mf, r, boost) {
  const m = 1 + mf / 100;
  // Diminishing returns on the best tiers, as in D2.
  const mfU = 1 + (mf / 100) * (250 / (mf + 250)), mfS = 1 + (mf / 100) * (500 / (mf + 500));
  if (r.chance((boost * mfU) / ODDS.unique)) return 'unique';
  if (r.chance((boost * mfS) / ODDS.set)) return 'set';
  if (r.chance((Math.sqrt(boost) * mfS) / ODDS.rare)) return 'rare';
  if (r.chance((Math.sqrt(boost) * m) / ODDS.magic)) return 'magic';
  return 'normal';
}

function rollAffixes(base, ilvl, count, r, cls) {
  const out = [], groups = new Set();
  let pre = 0, suf = 0;
  const cap = Math.ceil(count / 2);
  for (let i = 0; i < count; i++) {
    const wantPre = count === 2 ? i === 0 : count === 1 ? r.chance(0.5) : pre >= cap ? false : suf >= cap ? true : r.chance(0.5);
    const from = (list) => list.filter((a) => a.lvl <= ilvl && a.types.includes(base.type) && !groups.has(a.group) && (!a.only || a.only === cls || base.type === PICKS.type));
    let pool = from(wantPre ? PREFIXES : SUFFIXES);
    if (!pool.length) pool = from(wantPre ? SUFFIXES : PREFIXES);
    if (!pool.length) break;
    const a = r.weighted(pool);
    groups.add(a.group);
    if (a.kind === 'prefix') pre++; else suf++;
    out.push(a);
  }
  return out;
}

function newItem(base, ilvl, r) {
  const it = { uid: uid(), base: base.id, ilvl, rarity: 'normal', known: true, stats: {}, sockets: 0, chips: [] };
  if (base.dmg) it.dmg = [...base.dmg];
  if (base.armour) it.armour = r.int(base.armour[0], base.armour[1]);
  return it;
}

const maxSockets = (base, ilvl) => Math.min(base.sockets, ilvl < 6 ? 2 : ilvl < 12 ? 3 : 4);

export function makeUnique(id, ilvl = 30, r = rng) {
  const u = UNIQUE[id], it = newItem(BASES[u.base], ilvl, r);
  return Object.assign(it, { rarity: 'unique', unique: id, known: false, stats: rollStats(u.stats, r) });
}
export function makeSetPiece(id, ilvl = 30, r = rng) {
  const p = SET_PIECE[id], it = newItem(BASES[p.base], ilvl, r);
  return Object.assign(it, { rarity: 'set', set: p.set.id, piece: id, known: false, stats: rollStats(p.stats, r) });
}
export function makeChip(id) {
  return { uid: uid(), base: 'chip', chip: id, ilvl: 1, rarity: 'normal', known: true, stats: {}, sockets: 0, chips: [] };
}
/** Something to be used once. See data/relics.js. */
export const makeRelic = (id) => ({ uid: uid(), base: 'relic', relic: id, ilvl: 1, rarity: 'normal', known: true, stats: {}, sockets: 0, chips: [] });
/** The first chips turn up less and less as you go deeper, which leaves more room for the good ones. */
export const chipOdds = (ilvl) => CHIPS.filter((c) => c.lvl <= ilvl).map((c) => ({ ...c, w: c.w * 2 ** (-Math.max(0, ilvl - c.lvl - 12) / 9) }));
export const rollChip = (ilvl, r = rng) => makeChip(r.weighted(chipOdds(ilvl)).id);

/** Gives a magic or rare item its stats and a name to match. */
function enchant(it, base, r, cls) {
  const affixes = rollAffixes(base, it.ilvl, it.rarity === 'magic' ? (r.chance(0.45) ? 2 : 1) : r.int(3, base.jewel ? 5 : 6), r, cls); it.stats = {};
  for (const a of affixes) addStats(it.stats, rollStats(a.stats, r));
  if (it.rarity === 'rare') it.name = `${r.pick(RARE_FIRST)} ${r.pick(RARE_LAST[base.slot])}`;
  else it.name = [affixes.find((a) => a.kind === 'prefix')?.name, base.name, affixes.find((a) => a.kind === 'suffix')?.name].filter(Boolean).join(' ');
}

/**
 * Pull the lever.
 * @param o ilvl, threat (the Threat Level it is found on: the last three tiers wait for the upper ones), mf (Rare Tech %), type or rarity to force, boost (multiplies the top-tier odds), r (dice), cls (whose it will be: nothing turns up that their class cannot use, nor what only another class finds)
 */
export function rollItem({ ilvl, threat = 1, mf = 0, type, rarity, boost = 1, r = rng, cls }) {
  const base = pickBase(ilvl, r, type, cls, threat), ours = (id, only) => (type ? BASES[id].type === type : !barred(cls, BASES[id].type)) && (!only || only === cls);
  let q = rarity || rollRarity(ilvl, mf, r, boost);
  if (q === 'normal' && base.jewel) q = 'magic';

  if (q === 'unique') {
    const all = UNIQUES.filter((u) => u.lvl <= ilvl && turnsUp(u, threat) && ours(u.base, u.only)), top = all.filter((u) => u.corker), pool = top.length && r.chance(1 / CORKER) ? top : all.filter((u) => !u.corker);
    if (pool.length) return makeUnique(r.weighted(pool, fresh(ilvl)).id, ilvl, r);
    q = 'rare';
  }
  if (q === 'set') {
    const pool = SETS.filter((s) => s.lvl <= ilvl && turnsUp(s, threat)).flatMap((s) => s.pieces.map((p) => ({ ...p, lvl: s.lvl, w: s.w, only: s.only }))).filter((p) => turnsUp(p, threat) && ours(p.base, p.only));
    if (pool.length) return makeSetPiece(r.weighted(pool, fresh(ilvl)).id, ilvl, r);
    q = 'rare';
  }

  const it = newItem(base, ilvl, r);
  it.rarity = q;
  if (q === 'magic' || q === 'rare') {
    enchant(it, base, r, cls); it.known = false;
    if (q === 'magic' && base.sockets && r.chance(0.08)) it.sockets = r.int(1, Math.min(2, maxSockets(base, ilvl)));
  } else {
    if (base.sockets && r.chance(0.34)) it.sockets = r.int(1, maxSockets(base, ilvl));
    const g = r.next();
    if (g < 0.14) { // Mil-spec: better plain items, worth socketing
      it.quality = 'Mil-Spec';
      const k = 1 + r.int(5, 15) / 100;
      if (it.dmg) it.dmg = it.dmg.map((d) => Math.ceil(d * k));
      if (it.armour) it.armour = Math.ceil(it.armour * k);
    } else if (g < 0.32 && !it.sockets) {
      it.quality = 'Salvaged';
      if (it.dmg) it.dmg = it.dmg.map((d) => Math.max(1, Math.floor(d * 0.75)));
      if (it.armour) it.armour = Math.max(1, Math.floor(it.armour * 0.75));
    }
  }
  return it;
}

// ---------- what the people you rescue can do to an item ----------

/** Quill: the same item with new stats. */
export const canReroll = (it) => Boolean(it?.known && ['magic', 'rare'].includes(it.rarity) && !it.chips.length);
export const rerollPrice = (it) => Math.round((60 + it.ilvl * 22) * (it.rarity === 'rare' ? 2 : 1));
export function reroll(it, r = rng, cls) { if (canReroll(it)) enchant(it, BASES[it.base], r, cls); return it; }
/** Brannigan: one more socket. Plain items can be filled with them, anything better has room for just one. */
export const canDrill = (it) => Boolean(it?.known && !it.chip && !it.protocol && BASES[it.base].sockets && it.sockets < (it.rarity === 'normal' ? maxSockets(BASES[it.base], it.ilvl) : 1));
export const drillPrice = (it) => Math.round((90 + it.ilvl * 24) * (1 + it.sockets) * (it.rarity === 'normal' ? 1 : 3));
export function drill(it) { if (canDrill(it)) it.sockets++; return it; }

// ---------- sockets and Protocols ----------

export function matchProtocol(it) {
  if (it.rarity !== 'normal' || !it.sockets || it.chips.length !== it.sockets) return null;
  const type = baseOf(it).type;
  return PROTOCOLS.find((p) => p.chips.length === it.sockets && p.types.includes(type) && p.chips.every((c, i) => c === it.chips[i])) || null;
}

export const canSocket = (it, chipItem) => Boolean(chipItem?.chip && it && !it.chip && it.known && it.chips.length < it.sockets);

/** Protocols that could still run on a plain item as it is: enough sockets, and nothing in them that is out of place. */
export const openTo = (it) => (it.rarity !== 'normal' || !it.known || !it.sockets || it.protocol ? [] : PROTOCOLS.filter((p) => p.chips.length === it.sockets && p.types.includes(baseOf(it).type) && it.chips.every((c, i) => c === p.chips[i])));
/** Whether the chips in a list ({ id: how many }) are enough for a Protocol. inside: chips that are already slotted. */
export const enough = (p, have, inside = 0) => { const need = {}; for (const c of p.chips.slice(inside)) need[c] = (need[c] || 0) + 1; return Object.keys(need).every((c) => (have[c] || 0) >= need[c]); };

/** Slots a chip for good. Returns the Protocol it completed, if any. */
export function socketChip(it, chipItem) {
  if (!canSocket(it, chipItem)) return null;
  it.chips.push(chipItem.chip);
  const p = matchProtocol(it);
  if (p) it.protocol = p.id;
  return p;
}

// ---------- stats ----------

/** Everything the item adds to its wearer. Weapon damage and armour on the item itself are handled below. */
export function itemStats(it) {
  const s = {};
  if (!it.known) return s;
  const b = baseOf(it);
  if (b.implicit) addStats(s, b.implicit);
  addStats(s, it.stats);
  for (const c of it.chips) addStats(s, isWeapon(it) ? CHIP[c].weapon : CHIP[c].armour);
  if (it.protocol) addStats(s, PROTOCOL[it.protocol].stats);
  return s;
}

export const itemProcs = (it) => (!it.known ? [] : [...(it.unique ? UNIQUE[it.unique].procs || [] : []), ...(it.protocol ? PROTOCOL[it.protocol].procs || [] : [])]);

export function weaponDamage(it) {
  const s = itemStats(it), k = 1 + (s.dmgPct || 0) / 100;
  const lo = Math.max(1, Math.round(it.dmg[0] * k + (s.dmgMin || 0)));
  return [lo, Math.max(lo + 1, Math.round(it.dmg[1] * k + (s.dmgMax || 0)))];
}
export const itemArmour = (it) => Math.round((it.armour || 0) * (1 + (itemStats(it).defPct || 0) / 100));

export const chipLevel = (id) => Math.max(1, Math.round(CHIP[id].lvl * 0.9));
/** What chips asked for before their levels were spread out. Items that had chips in them by then still ask for that, so nobody has to take anything off. */
const ONCE = { VEX: 1, ORN: 1, KAI: 2, RHO: 2, SYN: 3, DAX: 5, NUL: 6, QIN: 9, ZET: 11, IRO: 14, PYR: 18, OMN: 21 };
export function keepOld(it) { if (it?.chips?.length && it.was === undefined) it.was = it.chips.length; }
export function reqLevel(it) {
  let l = baseOf(it).reqLvl;
  if (it.unique) l = Math.max(l, Math.round(UNIQUE[it.unique].lvl * 0.85));
  if (it.set) l = Math.max(l, Math.round(SET[it.set].lvl * 0.85));
  it.chips.forEach((c, i) => { l = Math.max(l, i < (it.was || 0) ? ONCE[c] : chipLevel(c)); });
  if (it.chip) l = chipLevel(it.chip);
  return Math.max(1, l);
}

// ---------- names, prices, tooltips ----------

export function itemColor(it) {
  if (it.chip) return CHIP_COLOR; if (it.relic) return RELICS[it.relic].color;
  if (it.protocol) return isEpic(it) ? EPIC_COLOR : PROTOCOL_COLOR;
  if (isCorker(it)) return CORKER_COLOR;
  if (it.rarity === 'normal' && it.sockets) return SOCKETED_COLOR;
  return RARITY[it.rarity].color;
}

export function itemName(it) {
  const b = baseOf(it);
  if (it.chip) return `${it.chip} Chip`; if (it.relic) return RELICS[it.relic].name;
  if (it.protocol) return PROTOCOL[it.protocol].name;
  if (!it.known) return b.name;
  if (it.unique) return UNIQUE[it.unique].name;
  if (it.set) return SET_PIECE[it.piece].name;
  if (it.name) return it.name;
  return it.quality ? `${it.quality} ${b.name}` : b.name;
}

export function itemPrice(it) {
  const b = baseOf(it);
  if (it.chip) return 30 * CHIP[it.chip].rank ** 2; if (it.relic) return 120 * RELICS[it.relic].floors;
  const base = 12 * (b.tier + 1) ** 2.4 * (b.w * b.h) ** 0.5;
  const mult = { normal: 1, magic: 3.2, rare: 8, set: 14, unique: isCorker(it) ? 60 : 22 }[it.rarity];
  const chips = it.chips.reduce((a, c) => a + 30 * CHIP[c].rank ** 2, 0) * (it.protocol ? 3 : 1);
  return Math.round((base + it.ilvl * 4) * (it.known ? mult : 1.5) * (1 + it.sockets * 0.25) + chips);
}
export const sellPrice = (it) => Math.max(1, Math.round(itemPrice(it) * 0.22));

/** Tooltip as a list of { t: text, c: css class or color }. `ctx` carries wearer info: meets(it), setCount(id). */
export function itemLines(it, ctx = {}) {
  const b = baseOf(it), L = [], add = (t, c = '', k) => L.push({ t, c, k }); // k: which stat a line is about
  add(itemName(it), itemColor(it));
  if (it.chip) {
    const c = CHIP[it.chip];
    add(`Data Chip, rank ${c.rank} of ${CHIPS.length}`, 'dim');
    add(`Weapon: ${Object.entries(c.weapon).map(([k, v]) => fmtStat(k, v)).join(', ')}`, 'stat');
    add(`Armour: ${Object.entries(c.armour).map(([k, v]) => fmtStat(k, v)).join(', ')}`, 'stat');
    add('Slot into socketed gear. Permanent.', 'dim');
    if (reqLevel(it) > 1) add(`Requires Level ${reqLevel(it)}`, ctx.level < reqLevel(it) ? 'bad' : 'dim');
    return L;
  }
  if (it.relic) { const q = RELICS[it.relic]; add(q.kind, 'dim'); add(q.does, 'stat'); add('Used up when you use it.', 'dim'); add(q.flavour, 'flavour'); return L; }
  if (it.known && (it.name || it.unique || it.set || it.protocol) && it.rarity !== 'magic') add(b.name, itemColor(it));
  if (it.protocol) add(it.chips.join(' · '), CHIP_COLOR);
  if (isCorker(it)) add('One of a Kind', CORKER_COLOR); if (isEpic(it)) add('Epic Protocol', EPIC_COLOR);
  add(b.kind, 'dim');
  if (it.dmg) {
    const [lo, hi] = weaponDamage(it);
    add(`Damage: ${lo}-${hi}${b.pellets ? ` × ${b.pellets}` : ''}`, 'base');
    add(`Attacks per Second: ${b.speed.toFixed(2)}`, 'base');
    if (b.arc) add('A spark jumps to one more enemy nearby', 'base');
    if (ctx.cls && pairFor(b.type)?.cls === ctx.cls) add('You can hold one in each hand', 'base');
  }
  if (it.armour) add(`Armour: ${itemArmour(it)}`, 'base');
  if (reqLevel(it) > 1) add(`Requires Level ${reqLevel(it)}`, ctx.level < reqLevel(it) ? 'bad' : 'dim');
  for (const k in b.req) add(`Requires ${b.req[k]} ${STATS[k](0).slice(3)}`, ctx.attrs && ctx.attrs[k] < b.req[k] ? 'bad' : 'dim');
  if (!it.known) { add('Unscanned', 'bad'); return L; }
  const s = itemStats(it);
  for (const k of Object.keys(STATS)) if (s[k]) add(fmtStat(k, s[k]).replace('+-', '-'), 'stat', k);
  for (const p of itemProcs(it)) add(fmtProc(p), 'stat');
  if (it.unique) for (const k of powersOf(UNIQUE[it.unique])) add(fmtKnack(k), 'knack');
  if (it.protocol) for (const k of powersOf(PROTOCOL[it.protocol])) add(fmtKnack(k), 'knack');
  if (it.sockets) add(`Socketed (${it.sockets})${it.chips.length && !it.protocol ? `: ${it.chips.join(' · ')}` : ''}`, 'stat');
  if (it.set) {
    const set = SET[it.set], have = ctx.setPieces?.(it.set) || [];
    add('');
    const at = ctx.places?.(it.set) || {}, n = Object.keys(at).length; add(n > 1 ? `${set.name}: you have ${n} of ${set.pieces.length}` : set.name, RARITY.set.color);
    for (const p of set.pieces) { const q = at[p.id]; add(q ? `${p.name}, ${q.at}` : p.name, have.includes(p.id) ? RARITY.set.color : q ? 'kin' : 'off'); }
    for (const n in set.bonus) add(`(${n}) ${Object.entries(set.bonus[n]).map(([k, v]) => fmtStat(k, v)).join(', ')}`, have.length >= n ? RARITY.set.color : 'off');
    for (const k of powersOf(set)) add(`(${set.pieces.length}) ${fmtKnack(k)}`, have.length >= set.pieces.length ? 'knack' : 'off');
  }
  if (it.unique) add(UNIQUE[it.unique].flavour, 'flavour');
  return L;
}

export { ELEMENTS, ELEMENT_COLOR };
