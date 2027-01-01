// A mine for each Threat Level: moving up never costs you the one you had, and nobody takes a contract by mistake.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/world.js';
import { createHero, mineOf, untried, openLifts } from '../src/game/hero.js';
import { liftPanel, deskPanel, raisePanel, deskTier, leaving } from '../src/ui/shift.js';
import { goalLine } from '../src/game/goals.js';
import { ZONES, FIRST, FLOORS } from '../src/data/depth.js';
import { sound } from '../src/game/check.js';
import { Host, Guest } from '../src/net/party.js';
import { pair } from '../src/net/link.js';
import { VERSION, packLook } from '../src/net/pack.js';

const quiet = (said = []) => new Proxy({}, { get: (_, k) => (...a) => { if (k === 'message') said.push(a[0]); } });
const start = (more = {}, said) => new Game(Object.assign(createHero('Sam', 'marine'), more), quiet(said));
const ui = (more = {}) => ({ line: 'Hello', pad: false, desk: 'job', offer: 0, tier: undefined, ...more });
const acts = (html, act) => [...html.matchAll(/<button class="([^"]*)" data-nav data-act="(\w+)"([^>]*)>(.*?)<\/button>/g)].filter((m) => !act || m[2] === act).map((m) => ({ cls: m[1], act: m[2], k: /data-k="(\w+)"/.exec(m[3])?.[1], off: m[3].includes('aria-disabled'), text: m[4].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() }));
const clean = (html) => { assert.ok(!/undefined|NaN|\[object|null|Infinity/.test(html), html.match(/.{30}(undefined|NaN|\[object|null|Infinity).{30}/)?.[0]); return html; };
/** Everything dead on this Threat Level, as if the Regulator had just been killed. */
const win = (G) => { const { tier } = G.run; for (const z of ZONES) G.hero.quests[z.boss + tier] ||= z !== ZONES.at(-1); G.enter(FLOORS); for (const z of ZONES.slice(0, -1)) G.run.cleared[z.boss] = true; G.bossDown(ZONES.at(-1).boss); };

test('killing the Regulator opens the next Threat Level, and everything points at the lift', () => {
  const said = [], G = start({}, said); G.run.lifts = [1, 3, 5, 9, 13, 17, 19]; assert.equal(untried(G.hero), 0); assert.ok(!acts(liftPanel(ui(), (G.enter(0), G)), 'mine').length); win(G);
  assert.equal(G.hero.tierUnlocked, 2); assert.equal(untried(G.hero), 2); assert.ok(said.some((s) => /Threat Level 2 is open. Start it at the Mine Lift/.test(s))); assert.match(goalLine(G), /Threat Level 2 is open.*Go up to town.*Mine Lift/); G.enter(0); assert.match(goalLine(G), /Threat Level 2 is open: Start it at the Mine Lift/);
  const html = clean(raisePanel(ui(), G)); assert.match(html, /Threat Level 1 cleared/); assert.match(html, /stays as you leave it/); assert.deepEqual(acts(html).map((b) => b.act), ['mine', 'close']); assert.match(acts(html)[0].text, /^Start Threat Level 2/);
  const lift = acts(clean(liftPanel(ui(), G))), big = lift.filter((b) => b.cls.includes('primary')); assert.equal(big.length, 1, 'one big button'); assert.match(big[0].text, /^Start Threat Level 2/); assert.ok(!/worked out/.test(liftPanel(ui(), G))); assert.deepEqual(lift.slice(0, 3).map((b) => [b.k, b.off, b.cls.includes('sel')]), [['1', false, true], ['2', false, false], ['3', true, false]]);
});

test('each Threat Level keeps its own mine, and going to and fro changes neither', () => {
  const G = start(), h = G.hero; G.run.lifts = [1, 3, 5, 9, 13, 17, 19]; G.run.job = { id: 'pumps', zone: 0, pay: 'cash', big: false, done: [1, 2, 3] }; win(G); G.enter(0); const one = JSON.stringify(G.run);
  G.changeMine(2); assert.equal(h.run.tier, 2); assert.equal(G.level.floor, 0); assert.deepEqual(h.run.lifts, [1]); assert.deepEqual(h.run.cleared, {}); assert.equal(h.run.job, null, 'no contract'); assert.equal(untried(h), 0); assert.equal(mineOf(h.run), 2); G.run.lifts.push(2, 4); G.enter(4); const seed = G.run.seed, two = JSON.stringify(G.run);
  G.changeMine(1); assert.equal(JSON.stringify(G.run), one, 'just as it was'); assert.equal(raisePanel(ui(), G), ''); assert.ok(h.mines[2] && !h.mines[1]); const row = acts(clean(liftPanel(ui(), G)), 'mine'); assert.match(row[0].text, /Lift to floor 19/); assert.match(row[1].text, /Lift to floor 4/); G.changeMine(2); assert.equal(JSON.stringify(G.run), two); assert.equal(G.run.seed, seed);
  const was = h.run; for (const k of [2, 3, 4, 0, 'over', undefined, NaN]) { G.changeMine(k); assert.equal(h.run, was, `${k}`); }
});

test('a body comes up to town with you, once', () => {
  const G = start({ tierUnlocked: 2 }), it = { uid: 1 }; G.run.corpses = [{ floor: 3, x: 1, y: 1, items: { weapon: it } }]; G.changeMine(2); assert.equal(G.run.corpses.length, 1); assert.equal(G.run.corpses[0].floor, 0); assert.ok(G.level.objs.some((o) => o.type === 'corpse')); assert.equal(G.hero.mines[1].corpses.length, 0); G.changeMine(1); assert.equal(G.run.corpses.length, 1); assert.equal(G.run.corpses[0].items.weapon, it); assert.equal(G.hero.mines[2].corpses.length, 0);
});

test('a contract only replaces the mine on its own Threat Level, and a daily shift replaces none', () => {
  const G = start({ tierUnlocked: 2 }), h = G.hero; G.run.lifts = [1, 2, 3]; const one = G.run.seed; G.newShift(2, [], { id: 'pumps', zone: 0, pay: 'cash', big: false, done: [] }); assert.equal(h.mines[1].seed, one); const two = G.run.seed;
  G.newShift(2); assert.notEqual(G.run.seed, two); assert.equal(h.mines[1].seed, one); assert.ok(!h.mines[2]); const own = G.run.seed; G.dailyShift(1); assert.ok(G.run.daily); assert.equal(h.mines[2].seed, own); assert.equal(h.mines[1].seed, one); assert.equal(mineOf(G.run), null); assert.deepEqual(leaving(G), ['ends the daily shift']); const row = acts(clean(liftPanel(ui(), G)), 'mine'); assert.equal(row.filter((b) => b.cls.includes('sel')).length, 0);
  G.changeMine(1); assert.equal(G.run.seed, one); assert.ok(!G.run.daily); assert.deepEqual(Object.keys(h.mines), ['2']);
  const N = start(); N.run.lifts = [1, 2]; const mine = N.run.seed; N.dailyShift(); assert.match(acts(clean(liftPanel(ui(), N)), 'mine')[0].text, /Back to your own mine/); N.changeMine(1); assert.equal(N.run.seed, mine);
});

test('Overtime waits for you too, with its own button', () => {
  const G = start({ tierUnlocked: 3 }); G.hero.quests.over = true; G.overShift(); G.run.lifts.push(FIRST + 2); G.changeMine(1); assert.ok(G.hero.mines.over); const row = acts(clean(liftPanel(ui(), G)), 'mine'); assert.match(row[3].text, /^Overtime Lift to Overtime 3$/); G.changeMine('over'); assert.ok(G.run.over); assert.ok(G.run.lifts.includes(FIRST + 2)); clean(liftPanel(ui(), G)); clean(deskPanel(ui({ desk: 'over' }), G));
});

test('Dot never lets a contract pass for the next Threat Level', () => {
  const G = start(); G.run.lifts = [1, 2, 5]; win(G); G.enter(0); const html = clean(deskPanel(ui(), G)), all = acts(html); assert.match(html, /You do not need a contract to start it/); assert.equal(all[0].act, 'mine'); assert.equal(all[0].text, 'Start Level 2'); assert.equal(acts(html, 'newshift')[0].text, 'Take this contract'); assert.equal(deskTier(ui(), G), 2, 'and the contracts are for the next one'); assert.match(html, /Threat Level 1 stays as you leave it/); assert.match(deskPanel(ui({ tier: 1 }), G), /closes the lifts you have found/);
  G.changeMine(2); assert.ok(!/is open/.test(deskPanel(ui(), G))); assert.equal(deskTier(ui(), G), 2); G.changeMine(1); assert.match(goalLine(G), /Go back to it at the Mine Lift/); G.run.lifts.push(6); assert.match(clean(deskPanel(ui({ tier: 2, desk: 'job' }), G)), /stays as you leave it/); G.hero.mines[2].lifts.push(3); assert.match(clean(deskPanel(ui({ tier: 2 }), G)), /closes the lifts you have found on Threat Level 2/);
});

test('the mines are kept in a save, and a strange save cannot hurt', () => {
  const G = start(); G.run.lifts = [1, 2, 5, 7]; win(G); G.enter(0); G.changeMine(2); const copy = JSON.parse(JSON.stringify(G.hero)); assert.ok(sound(copy)); const H = new Game(copy, quiet()); assert.ok(G.hero.mines[1].lifts.every((f) => H.hero.mines[1].lifts.includes(f))); H.changeMine(1); assert.equal(H.run.seed, G.hero.mines[1].seed); assert.equal(H.run.cleared.regulator, true);
  for (const mines of [undefined, null, 5, 'x', [], { 1: null }, { 1: { seed: 4 } }, { 1: { seed: 'x' } }, { 2: { seed: 1 } }, { 3: { seed: 1 } }, { 1: { seed: 4, lifts: ['a', -2, 3], rules: ['?'], job: 7, tier: 3, daily: '2027-01-01', corpses: [{}], over: true } }]) { const h = JSON.parse(JSON.stringify(G.hero)); h.mines = mines; const X = new Game(h, quiet()); assert.ok(!X.hero.mines[2] && !X.hero.mines[3]); clean(liftPanel(ui(), X)); X.changeMine(1); assert.equal(X.run.tier, 1); assert.equal(X.run.over, false); assert.equal(X.run.daily, null); assert.ok(openLifts(h, 1).every((f) => X.run.lifts.includes(f)), 'never fewer lifts than you have won'); X.enter(1); }
  const old = createHero('Old', 'psion'); delete old.mines; old.tierUnlocked = 2; for (const z of ZONES) old.quests[`${z.boss}1`] = true; old.run.tier = 2; const O = new Game(old, quiet()); O.changeMine(1); assert.deepEqual(O.run.lifts, ZONES.map((z) => z.from), 'somebody whose first mine is long gone still gets every zone they have won');
});

test('co-op: the host takes everyone along, after asking, and a friend keeps their own', () => {
  const idle = (G) => ({ move: null, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } }), run = (all, s) => { for (let t = 0; t < s; t += 1 / 30) for (const G of all) G.update(1 / 30, idle(G)); };
  const H = start({ tierUnlocked: 2 }); H.party = new Host(H); const hero = createHero('Friend', 'psion'), [a, b] = pair(); H.party.knock(a); b.send([['hi', VERSION, packLook(hero)]]); H.update(1 / 30, idle(H)); const w = b.drain().find((m) => m[0] === 'welcome'), G = new Game(hero, quiet(), (g) => new Guest(g, b, w[1])), own = hero.run.seed; run([H, G], 0.3); G.enter(1); run([H, G], 0.5); assert.equal(G.level.floor, 1);
  assert.deepEqual(leaving(H), ['brings everyone back to town']); assert.match(clean(liftPanel(ui({ confirm: 'mine2' }), H)), /Press again. It brings everyone back to town/); assert.equal(acts(clean(liftPanel(ui(), G)), 'mine').length, 0); const seed = G.run.seed; G.changeMine(2); assert.equal(G.run.seed, seed, 'not for a guest to say');
  H.changeMine(2); run([H, G], 0.6); assert.equal(G.run.tier, 2); assert.equal(G.run.seed, H.run.seed); assert.equal(G.level.floor, 0); G.enter(1); run([H, G], 0.5); assert.equal(G.level.floor, 1); assert.equal(hero.run.seed, own); H.changeMine(1); run([H, G], 0.6); assert.equal(G.run.tier, 1); assert.equal(G.run.seed, seed); assert.equal(G.level.floor, 0);
});
