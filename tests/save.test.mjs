import test from 'node:test';
import assert from 'node:assert/strict';
import { createHero } from '../src/game/hero.js';
import { PROTOCOL } from '../src/data/named.js';

const browser = (start = {}) => { const m = new Map(Object.entries(start)); globalThis.localStorage = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); } }; return m; };
let n = 0; const load = () => import(`../src/core/save.js?${++n}`);
const old = () => { const h = createHero('Vera', 'psion'); h.savedAt = 5; h.level = 9; return h; };

test('characters, stash and settings from before the rename are still there', async () => {
  const h = old(), stash = { soft: { w: 10, h: 10, items: [{ uid: 'x' }] }, hard: { w: 10, h: 10, items: [] } };
  const m = browser({ 'blackseam.heroes': JSON.stringify({ [h.id]: h }), 'blackseam.stash': JSON.stringify(stash), 'blackseam.settings': '{"volume":0.2}' }), S = await load();
  assert.deepEqual(S.loadHeroes().map((x) => [x.name, x.level]), [['Vera', 9]]); assert.equal(S.stashFor(h).items[0].uid, 'x'); assert.equal(S.settings.volume, 0.2);
  assert.ok(m.has('blackseam.heroes'), 'the old copy stays as a backup');
  S.deleteHero(h.id); assert.equal((await load()).loadHeroes().length, 0, 'a deleted character does not come back');
});

test('newer saves win over ones from before the rename, and a new browser starts empty', async () => {
  const a = old(), b = { ...old(), id: 'b', name: 'New' }; browser({ 'blackseam.heroes': JSON.stringify({ [a.id]: a }), 'shaftermath.heroes': JSON.stringify({ b }) });
  assert.deepEqual((await load()).loadHeroes().map((x) => x.name), ['New']);
  browser(); assert.equal((await load()).loadHeroes().length, 0);
});

test('save files from before and after the rename can both be imported', async () => {
  for (const game of ['blackseam', 'shaftermath']) { browser(); const S = await load(), h = old(); assert.equal(S.importSave(JSON.stringify({ game, v: 1, heroes: { [h.id]: h } })), 1); assert.equal(S.loadHeroes()[0].name, 'Vera'); }
  browser(); const S = await load(); assert.throws(() => S.importSave('{"game":"other","heroes":{}}'), /Not a Shaftermath save/);
});

test('an exported save is named after the local date and time', async () => {
  browser(); const S = await load();
  assert.equal(S.saveName(new Date(2026, 0, 5, 9, 7)), 'shaftermath-2026-01-05-0907.json');
  assert.match(S.saveName(), /^shaftermath-\d{4}-\d\d-\d\d-\d{4}\.json$/);
});
test('when the browser refuses to store anything, a new character can still be played, and the title screen says so', async () => {
  const no = () => { throw new Error('Access is denied for this document.'); };
  for (const [why, fake] of [['blocked', { getItem: no, setItem: no, removeItem: no }], ['full', { getItem: () => null, setItem: no, removeItem() {} }]]) {
    globalThis.localStorage = fake; const S = await load(), h = old(); assert.equal(S.canSave(), false, why); assert.equal(S.saveHero(h), false, why);
    assert.equal(S.loadHeroes().find((x) => x.id === h.id)?.name, 'Vera', `${why}: the character is there to start the game with`); h.level = 10; S.saveHero(h); assert.equal(S.loadHeroes()[0].level, 10, `${why}: and stays up to date`); S.deleteHero(h.id); assert.equal(S.loadHeroes().length, 0, why);
  }
  const m = browser(); globalThis.localStorage.removeItem = (k) => m.delete(k); const S = await load(), h = old(); assert.equal(S.canSave(), true); assert.equal(S.saveHero(h), true); assert.deepEqual([...m.keys()], ['shaftermath.heroes'], 'nothing extra is left behind'); globalThis.localStorage.setItem = no; h.level = 20; S.saveHero(h); assert.equal(S.loadHeroes()[0].level, 20, 'a newer copy wins over the stored one'); assert.equal(S.canSave(), false);
});

// ---------- stash tabs ----------
test('a stash from before tabs opens as it was, and up to four more can be bought, each dearer than the last', async () => {
  const h = old(), stash = { soft: { w: 10, h: 10, items: [{ uid: 'x', base: 'helm1' }] }, hard: { w: 10, h: 10, items: [] } }; browser({ 'shaftermath.heroes': JSON.stringify({ [h.id]: h }), 'shaftermath.stash': JSON.stringify(stash) }); let S = await load();
  assert.equal(S.tabsOf(h).length, 1); assert.equal(S.tabsOf(h)[0].items[0].uid, 'x'); assert.equal(S.TAB_PRICES[0], 10000); for (let i = 1; i < 4; i++) assert.ok(S.TAB_PRICES[i] >= S.TAB_PRICES[i - 1] * 2);
  h.credits = 9999; assert.equal(S.buyTab(h), false); assert.equal(h.credits, 9999); h.credits = 1e6; for (let i = 0; i < 4; i++) { const was = h.credits, p = S.tabPrice(h); assert.ok(S.buyTab(h)); assert.equal(was - h.credits, p); } assert.equal(S.tabsOf(h).length, 5); assert.equal(S.tabPrice(h), null); assert.equal(S.buyTab(h), false, 'five is all there are');
  S.tabsOf(h)[3].items.push({ uid: 'deep', base: 'helm1' }); S.saveStash(); assert.equal(S.tabsOf({ ...h, hardcore: true }).length, 1, 'Hardcore has a stash of its own'); const kept = JSON.stringify(Object.fromEntries(['shaftermath.heroes', 'shaftermath.stash'].map((k) => [k, globalThis.localStorage.getItem(k)]))), m = JSON.parse(kept); browser(m); S = await load(); assert.equal(S.tabsOf(h).length, 5); assert.equal(S.tabsOf(h)[3].items[0].uid, 'deep');
});
test('bringing in a save file never loses a tab that was paid for, or anything in the stash', async () => {
  browser(); const S = await load(), h = old(); h.credits = 1e6; S.buyTab(h); S.buyTab(h); S.tabsOf(h)[1].items.push({ uid: 'mine', base: 'helm1' }); S.importSave(JSON.stringify({ game: 'shaftermath', v: 1, heroes: {}, stash: { soft: { w: 10, h: 10, items: [{ uid: 'theirs', base: 'helm1' }], more: [{ w: 10, h: 10, items: [] }] }, hard: { w: 10, h: 10, items: [] } } }));
  assert.equal(S.tabsOf(h).length, 3); assert.equal(S.tabsOf(h)[1].items[0].uid, 'mine');
});
// ---------- items from older versions ----------
test('old wrenches become proper ones, and an item that already holds the right chips starts running its Protocol', async () => {
  const h = old(), item = (more) => ({ uid: String(Math.random()), known: true, rarity: 'normal', ilvl: 5, stats: {}, affixes: [], sockets: 0, chips: [], ...more }), clock = PROTOCOL.clockingin; h.equip.weapon = item({ base: 'tool1', dmg: [3, 7] }); h.inv.items = [{ x: 0, y: 0, it: item({ base: 'blade1', dmg: [4, 8], sockets: clock.chips.length, chips: [...clock.chips] }) }, { x: 2, y: 0, it: item({ base: 'blade1', dmg: [4, 8], sockets: 2, chips: ['VEX'] }) }];
  browser({ 'shaftermath.heroes': JSON.stringify({ [h.id]: h }) }); const S = await load(), [now] = S.loadHeroes(), dmg = now.equip.weapon.dmg; assert.ok(dmg[0] >= 4 && dmg[1] >= 9, `a wrench hits like a hand weapon now: ${dmg}`); assert.equal(now.inv.items[0].it.protocol, clock.id); assert.equal(now.inv.items[1].it.protocol, undefined, 'half full is not running anything');
});
test('the Fabricator takes chips from the bag and from every tab of the stash, and never loses one', async () => {
  browser(); const S = await import('../src/core/save.js'), /* the same one the page uses */ { fuse } = await import('../src/game/hero.js'), { makeChip, rollItem } = await import('../src/game/items.js'), { autoPlace } = await import('../src/game/grid.js'), { CHIPS } = await import('../src/data/named.js'), { fabPanel } = await import('../src/ui/panels.js');
  const h = old(), [a, b, c] = CHIPS.map((q) => q.id); h.credits = 1e6; S.buyTab(h); S.buyTab(h); h.inv.items = []; const tabs = S.tabsOf(h), all = () => [h.inv, ...S.tabsOf(h)], n = (id, g = all()) => g.flatMap((q) => q.items).filter((e) => e.it.chip === id).length, put = (g, id, k = 1) => { for (let i = 0; i < k; i++) assert.ok(autoPlace(g, makeChip(id))); }, page = () => fabPanel({ line: '' }, { hero: h }).replace(/<[^>]+>/g, '¦').replace(/¦+/g, '¦');
  put(h.inv, a); put(tabs[0], a); put(tabs[2], a, 2); assert.match(page(), new RegExp(`3 × ${a}¦You have 4, 3 in your stash`)); const r = fuse(all(), a); assert.equal(r.to, h.inv, 'one came from the bag, so it goes there'); assert.equal(n(b, [h.inv]), 1); assert.equal(n(a), 1); assert.equal(fuse(all(), a), null, 'one is not enough'); assert.equal(n(a), 1);
  put(tabs[1], b, 3); while (autoPlace(h.inv, rollItem({ ilvl: 1, type: 'module', rarity: 'normal' }))); while (autoPlace(h.inv, makeChip(c))); const had = n(c); let q = fuse(all(), b); assert.equal(q.to, h.inv); assert.equal(n(c), had + 1, 'a full bag is no trouble, the ones used make room'); assert.equal(n(b), 1);
  put(tabs[1], b, 2); while (autoPlace(tabs[1], rollItem({ ilvl: 1, type: 'module', rarity: 'normal' }))); while (autoPlace(tabs[1], makeChip(c))); const was = n(c, [tabs[1]]); q = fuse(all(), b); assert.equal(q.to, tabs[1], 'all from the stash: it stays there'); assert.equal(n(c, [tabs[1]]), was + 1); assert.equal(n(b), 0);
  S.saveStash(); const kept = JSON.parse(globalThis.localStorage.getItem('shaftermath.stash')); assert.equal(kept.soft.more[0].items.filter((e) => e.it.chip === c).length, was + 1); assert.equal(fuse(all(), CHIPS.at(-1).id), null, 'nothing comes after the last one'); assert.equal(fuse(all(), 'nope'), null);
  { const ui = { line: '', touch: true }, order = () => [...fabPanel(ui, { hero: h }).matchAll(/data-id="(\w+)"/g)].map((m) => m[1]); h.inv.items = []; put(h.inv, CHIPS[4].id, 3); put(h.inv, CHIPS[6].id, 3); const first = order(); assert.ok(first.indexOf(CHIPS[4].id) < 3 && first.indexOf(CHIPS[6].id) < 3); fuse(all(), CHIPS[4].id); assert.deepEqual(order(), first, 'nothing moves under your finger'); }
  const hard = { ...h, hardcore: true, inv: { w: 10, h: 4, items: [] } }; put(tabs[0], a, 3); assert.match(fabPanel({ line: '' }, { hero: hard }).replace(/<[^>]+>/g, '¦').replace(/¦+/g, '¦'), new RegExp(`3 × ${a}¦You have 0¦`), 'Hardcore characters have a stash of their own');
});

// ---------- the Chips tab ----------
const messy = async (counts, tabs = 3) => { const { makeChip, rollItem } = await import('../src/game/items.js'), { autoPlace, makeGrid } = await import('../src/game/grid.js'); const gs = Array.from({ length: tabs }, () => makeGrid(10, 10)); let k = 0; for (const [id, n] of Object.entries(counts)) for (let i = 0; i < n; i++) { let at = k++ % tabs, tries = 0; while (!autoPlace(gs[at], makeChip(id)) && tries++ < tabs) at = (at + 1) % tabs; assert.ok(tries <= tabs); } for (const g of gs) for (let i = 0; i < 4; i++) autoPlace(g, rollItem({ ilvl: 9, rarity: 'magic' })); const [first, ...more] = gs; return { ...first, more }; };
const empty = () => ({ w: 10, h: 10, items: [] }), others = (S, h) => S.tabsOf(h).flatMap((g) => g.items.filter((e) => !e.it.chip).map((e) => e.it.uid)).sort();
test('chips that were stored before there was a tab for them are stacked when the game opens: not one is lost, and nothing else moves', async () => {
  const T = await import('../src/game/tray.js'), h = old(), soft = await messy({ VEX: 120, ORN: 40, KAI: 99, OMN: 1 }), hard = await messy({ VEX: 2, PYR: 3 }, 1), text = JSON.stringify({ soft, hard }); const m = browser({ 'shaftermath.stash': text }), S = await load(), g = S.stashFor(h);
  assert.deepEqual(g.chips, { VEX: 99, ORN: 40, KAI: 99, OMN: 1 }); assert.deepEqual(T.allChips(g), { VEX: 120, ORN: 40, KAI: 99, OMN: 1 }, 'the 21 that do not fit stay where they were'); assert.deepEqual(others(S, h), [soft, ...soft.more].flatMap((t) => t.items.filter((e) => !e.it.chip).map((e) => e.it.uid)).sort());
  assert.deepEqual(S.stashFor({ ...h, hardcore: true }).chips, { VEX: 2, PYR: 3 }, 'Hardcore keeps its own'); assert.equal(m.get(S.BEFORE), text, 'a copy of how it was'); S.saveStash(); const again = await load(); assert.deepEqual(T.allChips(again.stashFor(h)), { VEX: 120, ORN: 40, KAI: 99, OMN: 1 }); assert.equal(m.get(S.BEFORE), text, 'and that copy is never written over');
});
test('without room for that copy, nothing moves', async () => {
  const soft = await messy({ VEX: 5 }, 1); browser({ 'shaftermath.stash': JSON.stringify({ soft, hard: empty() }) }); const set = globalThis.localStorage.setItem; globalThis.localStorage.setItem = (k, v) => { if (k.endsWith('.before')) throw new Error('full'); set(k, v); }; const S = await load(), h = old(); assert.equal(S.stashFor(h).chips, undefined); assert.equal(S.stashFor(h).items.filter((e) => e.it.chip).length, 5);
});
test('going back to an older copy, and a save from another computer, stack their chips too', async () => {
  const T = await import('../src/game/tray.js'), h = old(), file = JSON.stringify({ game: 'shaftermath', v: 1, heroes: { [h.id]: h }, stash: { soft: await messy({ RHO: 7, DAX: 2 }), hard: empty() } }); browser(); let S = await load(); S.importSave(file); assert.deepEqual(S.stashFor(h).chips, { RHO: 7, DAX: 2 }); assert.equal(S.tabsOf(h).length, 3); S.stashFor(h).chips = {}; S.goBack(file); assert.deepEqual(T.allChips(S.stashFor(h)), { RHO: 7, DAX: 2 });
  browser(); S = await load(); T.stow(S.stashFor(h), { chip: 'VEX' }); S.importSave(file); assert.deepEqual(T.allChips(S.stashFor(h)), { VEX: 1 }, 'a stash with only chips in it is not empty'); S.stashFor(h).chips = { VEX: 1e9, nope: 4, KAI: -2, ORN: 2.5 }; S.stashFor(h).name = '<img src=x>'; S.goBack(JSON.stringify({ game: 'shaftermath', v: 1, heroes: {}, stash: { soft: { ...empty(), chips: { VEX: 1e9, nope: 4, KAI: -2, ORN: 2.5 }, name: 'A very long name' }, hard: empty() } })); assert.deepEqual(S.stashFor(h).chips, { VEX: 99, ORN: 2 }); assert.equal(S.stashFor(h).name, 'A very l');
});
test('stacks: 99 and no more, one in and one out, and names that are safe to show', async () => {
  const T = await import('../src/game/tray.js'), { makeChip } = await import('../src/game/items.js'), g = empty(); for (let i = 0; i < 99; i++) assert.ok(T.stow(g, makeChip('VEX'))); assert.ok(!T.stow(g, makeChip('VEX'))); assert.equal(T.countOf(g, 'VEX'), 99); assert.ok(!T.stow(g, { chip: 'constructor' })); assert.ok(!T.stow(g, { base: 'helm1' })); const it = T.takeOut(g, 'VEX'); assert.equal(it.chip, 'VEX'); assert.ok(it.uid && it.known); assert.equal(T.countOf(g, 'VEX'), 98); assert.equal(T.takeOut(g, 'OMN'), null);
  assert.equal(T.cleanName('  <b>R&D"`  '), 'bRD'); assert.equal(T.cleanName('Sets and more'), 'Sets and'); assert.equal(T.tabName({}, 2), '3'); assert.equal(T.tabName({ name: 'Sets' }, 2), 'Sets'); assert.equal(T.tabCalled({ name: 'Sets' }, 2), 'the Sets tab'); assert.equal(T.tabCalled({}, 2), 'stash tab 3');
});
test('fusing happens only when it is asked for, uses the bag first, then the stacks, then loose ones, and never loses a chip', async () => {
  const T = await import('../src/game/tray.js'), { fuse } = await import('../src/game/hero.js'), { makeChip } = await import('../src/game/items.js'), { autoPlace, makeGrid } = await import('../src/game/grid.js'), g = makeGrid(10, 10), bag = makeGrid(10, 4); g.chips = { VEX: 30 }; assert.equal(T.stacked(g).chips.VEX, 30, 'thirty stay thirty');
  let r = fuse([bag, g], 'VEX', g); assert.ok(r.stacked); assert.deepEqual(g.chips, { VEX: 27, ORN: 1 }); autoPlace(bag, makeChip('VEX')); r = fuse([bag, g], 'VEX', g); assert.equal(r.to, bag); assert.ok(!r.stacked); assert.equal(g.chips.VEX, 25); assert.equal(bag.items[0].it.chip, 'ORN'); g.chips = { VEX: 2 }; bag.items = []; autoPlace(g, makeChip('VEX')); assert.ok(fuse([bag, g], 'VEX', g).stacked); assert.deepEqual(g.chips, { ORN: 1 }); assert.equal(g.items.length, 0);
  g.chips = { VEX: 3, ORN: 99 }; r = fuse([makeGrid(0, 0), g], 'VEX', g); assert.equal(r.to, g, 'no room on the stack: it lies in a tab'); assert.equal(T.allChips(g).ORN, 100); g.chips = { VEX: 3, ORN: 99 }; g.items = []; while (autoPlace(g, makeChip('ZET'))); assert.equal(fuse([makeGrid(0, 0), g], 'VEX', g), null); assert.equal(g.chips.VEX, 3, 'nor anywhere else: nothing moves'); assert.equal(fuse([bag, g], 'OMN', g), null);
});
