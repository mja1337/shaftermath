import test from 'node:test';
import assert from 'node:assert/strict';
import { RNG } from '../src/core/util.js';
import { SLOTS } from '../src/data/bases.js';
import { CLASSES, SKILLS, classSkills, MAX_LEVEL } from '../src/data/classes.js';
import { SETS } from '../src/data/named.js';
import { createHero, gainXp, xpFor, learnSkill, skillLock, respec, equipFromGrid, computeStats, setPieces } from '../src/game/hero.js';
import { makeGrid, autoPlace, inBounds, overlapping, removeItem, sortGrid } from '../src/game/grid.js';
import { rollItem, makeSetPiece } from '../src/game/items.js';
import { EFFECT } from '../src/game/skills.js';

const maxed = (cls) => { const h = createHero('T', cls); while (h.level < MAX_LEVEL) gainXp(h, xpFor(h.level)); return h; };
const tidy = (g) => { for (const e of g.items) { assert.ok(inBounds(g, e.it, e.x, e.y), 'out of bounds'); assert.equal(overlapping(g, e.it, e.x, e.y, e.it).length, 0, 'items overlap'); } };

test('each class starts armed, and has 3 branches of 3 skills', () => {
  for (const cls in CLASSES) {
    const h = createHero('T', cls), S = computeStats(h); assert.ok(S.dps > 1 && S.maxLife > 20 && S.maxEnergy > 5);
    const sk = classSkills(cls); assert.equal(sk.length, 9); assert.equal(new Set(sk.map((s) => s.branch)).size, 3);
    for (const s of sk) { if (s.req) assert.equal(SKILLS[s.req].branch, s.branch); if (s.type !== 'passive' && !s.soon) assert.ok(EFFECT[s.id], `${s.id} does nothing`); }
  }
});

test('levels give points, stop at the cap, and never go backwards', () => {
  const h = createHero('T', 'marine'), p = h.skillPoints; let last = 0;
  for (let l = 1; l < MAX_LEVEL; l++) { assert.ok(xpFor(l) > last); last = xpFor(l); }
  assert.equal(gainXp(h, xpFor(1) + xpFor(2)), 2); assert.equal(h.level, 3); assert.equal(h.skillPoints, p + 2);
  gainXp(h, 1e9); assert.equal(h.level, MAX_LEVEL); assert.equal(h.xp, 0);
});

test('skills respect level, order and points', () => {
  for (const cls in CLASSES) {
    const h = createHero('T', cls); h.skillPoints = 5;
    const deep = classSkills(cls).filter((s) => s.req); for (const s of deep) assert.equal(learnSkill(h, s.id), false);
    const first = classSkills(cls).find((s) => !s.req && !s.soon && !h.skills[s.id] && s.lvl === 1); if (first) assert.equal(learnSkill(h, first.id), true);
    const top = maxed(cls); for (let i = 0; i < 400; i++) for (const s of classSkills(cls)) learnSkill(top, s.id);
    for (const s of classSkills(cls)) { assert.ok((top.skills[s.id] || 0) <= s.max); assert.ok(skillLock(top, s.id)); }
    assert.ok(top.skillPoints >= 0);
  }
});

test('a respec returns every point', () => {
  const h = maxed('psion'), sp = h.skillPoints + Object.values(h.skills).reduce((a, b) => a + b, 0), ap = h.attrPoints;
  h.attrs.focus += 50; h.attrPoints -= 50; for (let i = 0; i < 20; i++) for (const s of classSkills('psion')) learnSkill(h, s.id);
  respec(h); assert.equal(h.skillPoints, sp); assert.equal(h.attrPoints, ap); assert.deepEqual(h.attrs, { ...CLASSES.psion.base }); assert.equal(h.slots[0], 'attack');
});

test('wearing a full set turns on every bonus; unscanned pieces do not count', () => {
  for (const s of SETS) {
    const h = maxed(s.only || 'marine'); for (const k of SLOTS) h.equip[k] = null; const bare = computeStats(h);
    const spare = { module1: 0 }; for (const p of s.pieces) { const it = makeSetPiece(p.id); it.known = true; const slot = it.base.startsWith('module') ? `module${1 + spare.module1++}` : { rifle: 'weapon', shotgun: 'weapon', pistol: 'weapon', blade: 'weapon', hammer: 'weapon', focus: 'weapon', tool: 'weapon', shield: 'offhand', relay: 'offhand', pick: h.equip.weapon ? 'offhand' : 'weapon' }[it.base.replace(/\d/, '')] || it.base.replace(/\d/, ''); h.equip[slot] = it; }
    assert.equal(setPieces(h, s.id).length, s.pieces.length, s.id);
    assert.ok(computeStats(h).maxLife >= bare.maxLife);
    for (const k of SLOTS) if (h.equip[k]) h.equip[k].known = false; assert.equal(setPieces(h, s.id).length, 0);
  }
});

test('10,000 random bag moves never lose, copy or overlap an item', () => {
  const r = new RNG(21);
  for (const cls in CLASSES) {
    const h = maxed(cls); for (const k in h.attrs) h.attrs[k] = 300; const all = () => [...h.inv.items.map((e) => e.it.uid), ...SLOTS.map((s) => h.equip[s]?.uid).filter(Boolean)].sort();
    let want = all();
    for (let i = 0; i < 3400; i++) {
      const roll = r.next();
      if (roll < 0.45) { const it = rollItem({ ilvl: r.int(1, 30), r }); it.known = true; if (autoPlace(h.inv, it)) want = [...want, it.uid].sort(); } else if (roll < 0.85 && h.inv.items.length) equipFromGrid(h, computeStats(h), h.inv, r.pick(h.inv.items).it);
      else if (roll < 0.93 && h.inv.items.length) { const it = r.pick(h.inv.items).it; removeItem(h.inv, it); want = want.filter((u) => u !== it.uid); } else sortGrid(h.inv);
      tidy(h.inv); assert.deepEqual(all(), want, `move ${i}`);
      const w = h.equip.weapon; if (w && h.equip.offhand) assert.notEqual(computeStats(h).weapon.hands, 2, 'two-hander with an off-hand');
    }
    assert.ok(Object.values(computeStats(h)).every((v) => typeof v !== 'number' || Number.isFinite(v)));
  }
});

test('sorting keeps everything and packs it', () => {
  const g = makeGrid(10, 4), r = new RNG(2); for (let i = 0; i < 30; i++) autoPlace(g, rollItem({ ilvl: 10, r }));
  const n = g.items.length; sortGrid(g); assert.equal(g.items.length, n); tidy(g);
});
