import test from 'node:test';
import assert from 'node:assert/strict';
import { RNG } from '../src/core/util.js';
import { BASES } from '../src/data/bases.js';
import { PREFIXES, SUFFIXES } from '../src/data/affixes.js';
import { UNIQUES, SETS, CHIPS, CHIP, PROTOCOLS } from '../src/data/named.js';
import { STATS, PROC_TEXT } from '../src/data/stats.js';
import { rollItem, makeUnique, makeSetPiece, makeChip, socketChip, canSocket, itemStats, itemLines, itemName, itemPrice, sellPrice, reqLevel } from '../src/game/items.js';
import { rollDrops, DROP_TABLES } from '../src/game/loot.js';

const plain = (base, sockets) => ({ ...rollItem({ ilvl: 30, type: base.replace(/\d/, ''), rarity: 'normal', r: new RNG(1) }), base, sockets, chips: [], protocol: undefined });

test('every named item points at a real base, and every stat has a label', () => {
  const known = (stats, where) => { for (const k in stats) assert.ok(STATS[k], `${where} uses unknown stat ${k}`); };
  for (const u of UNIQUES) { assert.ok(BASES[u.base], u.id); known(u.stats, u.id); (u.procs || []).forEach((p) => assert.ok(PROC_TEXT[p.fx], u.id)); }
  for (const s of SETS) {
    for (const p of s.pieces) { assert.ok(BASES[p.base], p.id); known(p.stats, p.id); }
    for (const n in s.bonus) { assert.ok(+n >= 2 && +n <= s.pieces.length, `${s.id} bonus ${n}`); known(s.bonus[n], s.id); }
    const slots = s.pieces.map((p) => BASES[p.base].slot), pair = s.pieces.filter((p) => BASES[p.base].type === 'pick').length === 2 ? 1 : 0; /* one for each hand */ assert.equal(new Set(slots).size, s.pieces.length - pair, `${s.id} has two pieces for one slot`);
  }
  for (const c of CHIPS) { known(c.weapon || {}, c.id); known(c.armour || {}, c.id); }
  for (const p of PROTOCOLS) { known(p.stats, p.id); (p.procs || []).forEach((x) => assert.ok(PROC_TEXT[x.fx], p.id)); }
  for (const a of [...PREFIXES, ...SUFFIXES]) known(a.stats, a.name);
});

test('names and ids are unique', () => {
  for (const list of [UNIQUES, SETS, CHIPS, PROTOCOLS, SETS.flatMap((s) => s.pieces)]) assert.equal(new Set(list.map((x) => x.id)).size, list.length);
  const names = [...UNIQUES, ...SETS.flatMap((s) => s.pieces), ...PROTOCOLS].map((x) => x.name), twice = names.filter((x, i) => names.indexOf(x) !== i); assert.deepEqual(twice, [], 'nothing in the register has the same name as something else');
});

test('every Protocol can be built, in order only, and only on a plain item', () => {
  for (const p of PROTOCOLS) for (const type of p.types) {
    const base = Object.values(BASES).filter((b) => b.type === type && b.sockets >= p.chips.length)[0];
    assert.ok(base, `${p.name}: no ${type} has ${p.chips.length} sockets`);
    const it = plain(base.id, p.chips.length); let done = null;
    p.chips.forEach((c, i) => { done = socketChip(it, makeChip(c)); assert.equal(Boolean(done), i === p.chips.length - 1); });
    assert.equal(done.id, p.id); assert.equal(it.protocol, p.id);
    assert.equal(itemName(it).includes(p.name), true);
    const wrong = plain(base.id, p.chips.length), back = [...p.chips].reverse();
    if (back.join() !== p.chips.join()) { back.forEach((c) => socketChip(wrong, makeChip(c))); assert.notEqual(wrong.protocol, p.id); }
    const magic = { ...plain(base.id, p.chips.length), rarity: 'magic' }; p.chips.forEach((c) => socketChip(magic, makeChip(c)));
    assert.equal(magic.protocol, undefined);
  }
});

test('no two Protocols share a chip order on the same item type', () => {
  for (const a of PROTOCOLS) for (const b of PROTOCOLS) if (a !== b && a.chips.join() === b.chips.join()) assert.equal(a.types.some((t) => b.types.includes(t)), false, `${a.id} and ${b.id}`);
});

test('chips add their stats, and full items take no more', () => {
  const it = plain('pistol1', 1); socketChip(it, makeChip('VEX'));
  assert.equal(itemStats(it).dmgPct, 12); assert.equal(canSocket(it, makeChip('VEX')), false);
  assert.equal(canSocket({ ...plain('pistol1', 1), known: false }, makeChip('VEX')), false);
});

test('a finished Protocol is worth more than its parts', () => {
  const it = plain('pistol1', 3), before = itemPrice(it); for (const c of ['VEX', 'ORN', 'KAI']) socketChip(it, makeChip(c));
  assert.ok(itemPrice(it) > before + itemPrice(makeChip('VEX')) + itemPrice(makeChip('ORN')) + itemPrice(makeChip('KAI')));
});

test('unscanned items hide their stats; scanned ones never print undefined', () => {
  const r = new RNG(7);
  for (let i = 0; i < 6000; i++) {
    const it = rollItem({ ilvl: 1 + (i % 32), mf: 300, boost: 20, r });
    if (!it.known) assert.deepEqual(itemStats(it), {}, 'unknown item leaks stats');
    it.known = true;
    assert.doesNotMatch(JSON.stringify(itemLines(it)) + itemName(it), /undefined|NaN|null/);
    assert.ok(reqLevel(it) <= 40 && itemPrice(it) > sellPrice(it) && sellPrice(it) > 0);
  }
});

test('items never drop above their level', () => {
  const r = new RNG(9);
  for (let i = 0; i < 20000; i++) {
    const ilvl = 1 + (i % 30), it = rollItem({ ilvl, boost: 60, r });
    if (it.unique) assert.ok(UNIQUES.find((u) => u.id === it.unique).lvl <= ilvl); else if (it.set) assert.ok(SETS.find((s) => s.id === it.set).lvl <= ilvl); else assert.ok(BASES[it.base].lvl <= ilvl);
  }
});

test('uniques and sets can be made at every level, and each one can drop', () => {
  for (const u of UNIQUES) assert.equal(makeUnique(u.id).unique, u.id);
  for (const s of SETS) for (const p of s.pieces) assert.equal(makeSetPiece(p.id).set, s.id);
  const r = new RNG(3), got = new Set(); for (const cls of ['marine', 'psion', 'engineer', 'miner']) for (let i = 0; i < 20000; i++) { const it = rollItem({ ilvl: i % 4 > 1 ? 76 : 40, threat: 4, rarity: i % 2 ? 'unique' : 'set', r, cls }); got.add(it.unique || it.piece); }
  for (const u of UNIQUES) assert.ok(got.has(u.id), `${u.name} never dropped`);
  for (const p of SETS.flatMap((s) => s.pieces)) assert.ok(got.has(p.id), `${p.name} never dropped`);
});

test('odds stay D2-like: rare things are rare, Rare Tech helps', () => {
  const count = (mf) => { const r = new RNG(5), n = { normal: 0, magic: 0, rare: 0, set: 0, unique: 0 }; for (let i = 0; i < 120000; i++) n[rollItem({ ilvl: 20, mf, r }).rarity]++; return n; };
  const a = count(0), b = count(100);
  assert.ok(a.normal > a.magic && a.magic > a.rare && a.rare > a.set + a.unique);
  const top = 120000 / (a.set + a.unique); assert.ok(top > 100 && top < 200, `one set or unique per ${top.toFixed(0)} items`);
  assert.ok(b.unique > a.unique * 1.3 && b.rare > a.rare * 1.3);
});

test('every drop table gives sane drops', () => {
  const r = new RNG(11);
  for (const t in DROP_TABLES) for (let i = 0; i < 400; i++) for (const d of rollDrops(t, 1 + (i % 28), { r, mf: 50, cf: 50 })) { if (d.kind === 'item') assert.ok(d.it.base); else assert.ok(Number.isInteger(d.n) && d.n > 0, `${t} ${d.kind} ${d.n}`); }
  for (let i = 0; i < 200; i++) assert.ok(rollDrops('boss', 7, { r }).filter((d) => d.kind === 'item').length >= 7, 'boss always pays');
  assert.ok(CHIP.VEX);
});

test('something new is compared with everything it would compete with', async () => {
  const { rivalsOf } = await import('../src/game/hero.js'), { BASES } = await import('../src/data/bases.js'), of = (type, two) => Object.keys(BASES).find((k) => BASES[k].type === type && (!two || BASES[k].hands === 2)), it = (base, uid) => ({ uid, base }), module = Object.keys(BASES).find((k) => BASES[k].slot === 'module');
  const hero = { equip: { module1: it(module, 1), module2: it(module, 2) } }, names = (x) => rivalsOf(hero, x).map(([k, , off]) => k + (off ? '*' : '')); assert.deepEqual(names(it(module, 3)), ['module1*', 'module2'], 'both modules, and which one makes room');
  hero.equip.module2 = null; assert.deepEqual(names(it(module, 3)), ['module1'], 'with a free place nothing comes off'); Object.assign(hero.equip, { weapon: it(of('pistol'), 4), offhand: it(of('shield'), 5) }); assert.deepEqual(names(it(of('rifle', true), 6)), ['weapon*', 'offhand*'], 'two hands take the place of both');
  Object.assign(hero.equip, { weapon: it(of('rifle', true), 7), offhand: null }); assert.deepEqual(names(it(of('shield'), 8)), ['weapon*'], 'and a shield takes the place of two hands'); assert.deepEqual(names(it(of('helm'), 9)), []);
});
test('every sign on the map has its own shape and a name', async () => { const { SIGNS, SIGN_OF, MAP_NAMES, shapeOf } = await import('../src/render/mapicons.js'); assert.equal(new Set(SIGNS.map(shapeOf)).size, SIGNS.length); for (const n of [...Object.values(SIGN_OF), 'job', 'person', 'boss', 'star', 'elite']) assert.ok(shapeOf(n) && MAP_NAMES[n], n); assert.deepEqual(Object.keys(MAP_NAMES).sort(), [...SIGNS].sort()); assert.ok(!SIGNS.includes('chest'), 'a supply chest is for you to find'); });

// ---------- Protocols, early and late ----------
test('there are Protocols for every class from the first floors to the last, for every kind of thing you can put chips in', async () => {
  const { PROTOCOLS: all } = await import('../src/data/named.js'), { CHIPS: chips } = await import('../src/data/named.js'), at = Object.fromEntries((chips || CHIPS).map((c) => [c.id, c.lvl])), top = (p) => Math.max(...p.chips.map((c) => at[c])), SUIT = { marine: ['pistol', 'rifle', 'shotgun', 'blade', 'hammer', 'shield', 'helm', 'chest'], psion: ['focus', 'helm', 'chest'], engineer: ['tool', 'relay', 'helm', 'chest'] };
  assert.ok(all.length >= 60, `${all.length}`); assert.equal(new Set(all.map((p) => p.id)).size, all.length); assert.equal(new Set(all.map((p) => p.name)).size, all.length); for (const p of all) assert.ok(p.chips.every((c) => at[c]) && p.chips.length >= 2 && p.chips.length <= 4, p.id);
  for (const a of all) for (const b of all) if (a !== b && a.chips.join() === b.chips.join()) assert.ok(!a.types.some((t) => b.types.includes(t)), `${a.id} and ${b.id} want the same chips in the same thing`);
  for (const [cls, types] of Object.entries(SUIT)) for (const [lo, hi, least] of [[1, 9, 8], [10, 27, 8], [28, 99, 8]]) { const n = all.filter((p) => top(p) >= lo && top(p) <= hi && p.types.some((t) => types.includes(t))).length; assert.ok(n >= least, `${cls}, chips ${lo} to ${hi}: ${n}`); }
});
test('low chips make room for high ones the deeper you are', async () => {
  const { chipOdds } = await import('../src/game/items.js'), share = (l, id) => { const all = chipOdds(l), w = all.reduce((a, c) => a + c.w, 0); return (all.find((c) => c.id === id)?.w || 0) / w; }; const flat = (id) => CHIPS.find((c) => c.id === id).w / CHIPS.reduce((a, c) => a + c.w, 0); assert.ok(share(40, 'VEX') < share(6, 'VEX') * 0.75); assert.equal(share(43, 'OMN'), 0, 'the best of them waits for the deepest floors'); assert.ok(share(57, 'OMN') > flat('OMN') * 4); assert.ok(share(57, 'OMN') < 0.035); assert.ok(share(50, 'IRO') > share(30, 'IRO') * 1.5); for (const c of CHIPS) assert.ok(share(60, c.id) > 0, `${c.id} never stops turning up`);
});
