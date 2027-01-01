// The lift and Dot's desk: what each shows, and that neither shows more than it has to.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/world.js';
import { createHero } from '../src/game/hero.js';
import { liftPanel, deskPanel, deskTabs, nextStop, worked } from '../src/ui/shift.js';
import { jobFloors } from '../src/data/contracts.js';
import { FIRST } from '../src/data/depth.js';
import { Host, Guest } from '../src/net/party.js';
import { pair } from '../src/net/link.js';
import { VERSION, packLook } from '../src/net/pack.js';

const quiet = () => new Proxy({}, { get: () => () => {} });
const start = (more = {}) => { const h = createHero('Sam', 'marine'); Object.assign(h, more); return new Game(h, quiet()); };
const ui = (more = {}) => ({ line: 'Hello', pad: false, desk: 'job', offer: 0, tier: undefined, ...more });
const acts = (html, act) => [...html.matchAll(/<button class="([^"]*)" data-nav data-act="(\w+)"([^>]*)>(.*?)<\/button>/g)].filter((m) => !act || m[2] === act).map((m) => ({ cls: m[1], act: m[2], d: Object.fromEntries([...m[3].matchAll(/data-(\w+)="([^"]*)"/g)].map((x) => [x[1], x[2]])), off: m[3].includes('aria-disabled'), text: m[4].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() }));
const clean = (html) => { assert.ok(!/undefined|NaN|\[object|null/.test(html), html.match(/.{30}(undefined|NaN|\[object|null).{30}/)?.[0]); return html; };

test('a new player sees one way down and nothing that is locked', () => {
  const html = clean(liftPanel(ui(), start())), all = acts(html);
  assert.deepEqual(all.map((b) => b.act), ['ride', 'desk']); assert.equal(all[0].d.f, '1'); assert.match(all[0].text, /^Go down to floor 1 Lantern Row$/); assert.ok(!all.some((b) => b.off)); assert.ok(!/not found|Threat Level 2|Overtime/.test(html));
});

test('the lift offers your body first, then the contract, then the deepest lift', () => {
  const G = start(); G.run.lifts = [1, 2, 3, 5]; assert.deepEqual(nextStop(G), { floor: 5, why: '' });
  G.run.job = { id: 'pumps', zone: 0, pay: 'cash', big: false, done: [1] }; assert.equal(nextStop(G).floor, 2); assert.match(nextStop(G).why, /Restart the Pumps is here/);
  G.run.lifts = [1, 5]; assert.equal(nextStop(G).floor, 1, 'the nearest lift above it'); assert.match(nextStop(G).why, /on floor 2/);
  G.run.job.done = [1, 2, 3]; assert.equal(nextStop(G).floor, 5, 'a finished contract is no reason to go anywhere');
  G.run.corpses = [{ floor: 0, x: 1, y: 1 }]; assert.equal(nextStop(G).floor, 5, 'a body in town is not down there'); G.run.corpses.push({ floor: 4, x: 1, y: 1 }); G.run.lifts = [1, 3, 5]; assert.deepEqual(nextStop(G), { floor: 3, why: 'Your body is on floor 4' });
  G.run.lifts = [FIRST, FIRST + 2]; G.run.over = true; G.run.corpses = []; G.run.job = null; assert.equal(nextStop(G).floor, FIRST + 2); clean(liftPanel(ui(), G));
});

test('down in the mine the lift goes up, and to the other floors you have found', () => {
  const G = start(); G.run.lifts = [1, 2, 3]; G.enter(2); const all = acts(clean(liftPanel(ui(), G)));
  assert.deepEqual(all.map((b) => [b.act, b.d.f]), [['ride', '0'], ['ride', '1'], ['ride', '3']]); assert.match(all[0].text, /^Up to town/);
});

test('every floor the lift offers is one it can really go to', () => {
  for (const lifts of [[1], [1, 5], [1, 2, 3, 4, 5, 6, 7, 8], [1, 5, ...Array.from({ length: 7 }, (_, i) => FIRST + i)]]) for (const here of [0, 1]) {
    const G = start(); G.run.lifts = lifts; if (here) G.enter(here); const f = acts(clean(liftPanel(ui(), G)), 'ride').map((b) => +b.d.f);
    assert.equal(new Set(f).size, f.length); assert.ok(f.every((x) => x === 0 || lifts.includes(x))); assert.ok(!f.includes(here)); assert.ok(f.length <= 12);
  }
});

test('a worked out mine sends you to Dot, and so does pay', () => {
  const G = start(); assert.equal(worked(G.run), false); G.run.cleared.foreman = true; assert.equal(worked(G.run), false); G.run.cleared.officer = true; assert.equal(worked(G.run), false); G.run.cleared.board = true; assert.equal(worked(G.run), false); G.run.cleared.contractor = true; assert.equal(worked(G.run), false); G.run.cleared.regulator = true; assert.equal(worked(G.run), true); assert.match(liftPanel(ui(), G), /worked out/);
  G.run.tier = 3; assert.equal(worked(G.run), true); G.run.tier = 4; assert.equal(worked(G.run), false, 'Overtime is under it'); G.hero.owed = [{ pay: 'cash', big: true, lvl: 5 }]; assert.equal(acts(liftPanel(ui(), G), 'desk')[0].text, 'Dot has your pay');
  const desk = acts(clean(deskPanel(ui(), G)), 'collect'); assert.equal(desk.length, 1); const n = G.level.items.length, at = G.level.objs.find((o) => o.npc === 'clerk'); G.collect(); assert.equal(G.hero.owed.length, 0); assert.ok(G.level.items.length > n); assert.ok(G.level.items.slice(n).every((i) => Math.hypot(i.x - at.x, i.y - at.y) < 5));
});

test('Dot shows one kind of shift at a time, and Threat Levels only once there is a choice', () => {
  const G = start(); let html = clean(deskPanel(ui(), G)); assert.deepEqual(acts(html, 'tab').map((b) => b.d.k), ['job', 'daily']); assert.equal(acts(html, 'tier').length, 0); assert.equal(acts(html, 'offer').length, 3); assert.deepEqual(acts(html).slice(-2).map((b) => b.act), ['newshift', 'plainshift']); assert.ok(!/warn/.test(html), 'nothing to lose yet');
  html = clean(deskPanel(ui({ desk: 'daily' }), G)); assert.equal(acts(html, 'offer').length, 0); assert.equal(acts(html, 'plainshift').length, 0); assert.equal(acts(html, 'newshift')[0].text, 'Start the daily shift');
  G.hero.tierUnlocked = 2; const tiers = acts(clean(deskPanel(ui({ tier: 2 }), G)), 'tier'); assert.deepEqual(tiers.map((b) => [b.text, b.off, b.cls.includes('sel')]), [['1', false, false], ['2', false, true], ['3 Beat the Regulator', true, false], ['Midnight Locked', true, false]]);
  G.hero.tierUnlocked = 4; G.hero.quests.over = true; assert.deepEqual(deskTabs(G), ['job', 'daily', 'over']); html = clean(deskPanel(ui({ desk: 'over' }), G)); assert.equal(acts(html, 'tier').length, 0, 'it is always Midnight down there'); assert.equal(acts(html, 'newshift')[0].text, 'Start Overtime');
});

test('the details are those of the contract that is picked', () => {
  const G = start(); G.hero.quests.foreman1 = true;
  for (let seed = 1; seed < 40; seed++) { G.hero.board = seed; const list = G.offers(1); for (let i = 0; i < 3; i++) { const html = clean(deskPanel(ui({ offer: i }), G)), f = jobFloors(list[i]), sel = acts(html, 'offer').filter((b) => b.cls.includes('sel')); assert.equal(sel.length, 1); assert.equal(+sel[0].d.i, i); assert.ok(sel[0].text.includes(`${f[0]} ${f.length > 2 ? 'to' : 'and'} ${f.at(-1)}`)); const shown = html.match(/<dl class="facts on">(.*?)<\/dl>/g); assert.equal(shown.length, 1); assert.ok(shown[0].includes(`floors ${f[0]}`)); } }
});

test('Dot says what a new shift would cost, and guests cannot start one', () => {
  const G = start(); G.run.lifts = [1, 2]; G.run.corpses = [{ floor: 2, x: 1, y: 1 }]; G.run.job = { id: 'pumps', zone: 0, pay: 'cash', big: false, done: [1] }; const html = deskPanel(ui(), G); assert.ok(html.includes('Your mine stays, but this drops the contract you are on. A new one also closes the lifts you found.')); G.hero.quests.over = true; const over = deskPanel(ui({ desk: 'over' }), G); assert.ok(over.includes('Starting brings your body up to town.'));
  Object.defineProperty(G, 'guest', { value: true }); assert.deepEqual(acts(clean(deskPanel(ui(), G))), []); assert.match(liftPanel(ui(), G), /Talk to Dot/);
});

test('in co-op a guest rides the host’s lift, and only the host can start a shift', () => {
  const idle = (G) => ({ move: null, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } }), run = (all, s) => { for (let t = 0; t < s; t += 1 / 30) for (const G of all) G.update(1 / 30, idle(G)); };
  const H = start(); H.party = new Host(H); const hero = createHero('Friend', 'psion'), [a, b] = pair(); H.party.knock(a); b.send([['hi', VERSION, packLook(hero)]]); H.update(1 / 30, idle(H)); const w = b.drain().find((m) => m[0] === 'welcome'), G = new Game(hero, quiet(), (g) => new Guest(g, b, w[1])); run([H, G], 0.3);
  H.hero.quests.foreman1 = true; H.newShift(1, [], { id: 'pumps', zone: 1, pay: 'cash', big: false, done: [] }); run([H, G], 0.4);
  for (const X of [H, G]) { const all = acts(clean(liftPanel(ui(), X)), 'ride'); assert.deepEqual(all.map((q) => q.d.f), ['5', '1']); assert.match(all[0].text, /Restart the Pumps is here/); }
  assert.equal(acts(deskPanel(ui(), G), 'newshift').length, 0); assert.equal(acts(deskPanel(ui(), H), 'newshift').length, 1);
  H.run.lifts.push(2); H.enter(2); run([H, G], 0.3); H.enter(0); run([H, G], 0.3); assert.ok(acts(clean(liftPanel(ui(), H))).length >= 3); assert.match(deskPanel(ui(), H), /takes everyone back to town/);
  G.hero.owed = [{ pay: 'gear', big: false, lvl: 5 }]; assert.equal(acts(clean(deskPanel(ui(), G)), 'collect').length, 1); G.collect(); assert.equal(G.hero.owed.length, 0);
});

// ---------- pay, and lifts ----------
test('the reminder about pay is there exactly as long as Dot has some, however many contracts it is for', async () => {
  const { goals } = await import('../src/game/goals.js'), G = start(), line = () => goals(G).find((e) => e.k === 'pay' || /pay/i.test(e.say || '')); G.enter(0); assert.equal(line(), undefined, 'nothing owed, nothing said');
  G.hero.owed = [{ pay: 'cash', big: true, lvl: 5 }, { pay: 'gear', big: false, lvl: 5 }]; assert.match(line().name, /2 contracts/); G.collect(); assert.ok(line(), 'one still to come'); assert.equal(acts(deskPanel(ui(), G), 'collect').length, 1); G.collect(); assert.equal(line(), undefined); assert.equal(acts(deskPanel(ui(), G), 'collect').length, 0, 'the reminder and the desk agree');
});
test('the first use of a lift starts it and shows it, and only the next one opens the list of floors', () => {
  const open = [], G = new Game(createHero('Sam', 'marine'), new Proxy({}, { get: (_, k) => (k === 'openPanel' ? (id) => open.push(id) : () => {}) })); G.enter(3); const o = G.level.objs.find((q) => q.type === 'lift'); assert.ok(!G.run.lifts.includes(3));
  G.interact(o); assert.ok(G.run.lifts.includes(3)); assert.deepEqual(open, [], 'you get to watch it come up'); G.interact(o); assert.deepEqual(open, ['lift']); assert.equal(G.run.lifts.filter((f) => f === 3).length, 1);
});
