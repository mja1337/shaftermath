// The air that moves on Ultra: where there is any, and what may push it. It must never give away anything that you cannot see.
import test from 'node:test';
import assert from 'node:assert/strict';
import { AIR, MISTS, mistOf, stirs } from '../src/render/gl/air.js';
import { Game } from '../src/game/world.js';
import { createHero } from '../src/game/hero.js';
import { makeMonster } from '../src/game/monsters.js';
import { Effects } from '../src/render/gl/effects.js';

const ui = () => ({ banner() {}, message() {}, rumble() {}, changed() {}, openPanel() {}, save() {}, died() {}, revived() {}, hostGone() {} });
const down = (floor) => { const G = new Game(createHero('Test', 'marine'), ui()); G.hero.run.seed = 7; G.enter(floor); G.level.mons = []; return G; };
const all = () => true, by = (G) => (e) => Boolean(G.level.seen[(e.y | 0) * G.level.w + (e.x | 0)]);
/** What pushes the air once everything has taken a step of 0.1 tiles. */
const moved = (G, seen = all, near = all, blasts) => { const was = new WeakMap(); stirs(G, seen, near, was, 1 / 60); for (const o of [G.p, ...G.level.mons, ...G.pets]) o.x += 0.1; return stirs(G, seen, near, was, 1 / 60, blasts); };

test('the town and the arena have no such air, and every floor of the mine has', () => {
  const G = down(1); for (let f = 1; f <= 20; f++) { const L = { ...G.level, town: false, arena: false, slum: f < 5, zone: Math.floor((f - 1) / 4) }, a = mistOf(L); assert.ok(a, `floor ${f}`); assert.equal(a.tint.length, 3); assert.equal(a.wind.length, 2); assert.ok(a.high > 0 && a.high < 0.25, 'it stays below the knee'); assert.ok(a.hang > 0); }
  assert.equal(mistOf({ town: true, zone: 0, slum: true }), null); assert.equal(mistOf({ arena: true, zone: 1 }), null); assert.equal(MISTS[2].mist, 0, 'an office has no mist'); G.enter(0); assert.equal(mistOf(G.level), null);
});

test('whoever walks pushes the air along, and whoever stands still does not', () => {
  const G = down(2), out = moved(G); assert.equal(out.length, 1); const [x0, , x1, , vx, vy] = out[0]; assert.ok(Math.abs(x1 - x0 - 0.1) < 1e-6 && vx > 5 && Math.abs(vy) < 1e-6);
  const was = new WeakMap(); stirs(G, all, all, was, 1 / 60); assert.equal(stirs(G, all, all, was, 1 / 60).length, 0); G.p.x += 9; assert.equal(stirs(G, all, all, was, 1 / 60).length, 0, 'a lift is not a gust of wind');
});

test('a monster that hides or cannot be seen never stirs the mist', () => {
  const G = down(2), { p, level: L } = G, add = (dx, o = {}) => { const m = Object.assign(makeMonster('skitter', 1, p.x + dx, p.y), o); L.mons.push(m); return m; };
  add(1); assert.equal(moved(G).length, 2, 'one in plain sight does'); L.mons = []; add(1, { hidden: true }); assert.equal(moved(G).length, 1); L.mons = []; add(1, { life: 0 }); assert.equal(moved(G).length, 1);
  L.mons = []; const m = add(1); L.seen.fill(1); assert.equal(moved(G, by(G)).length, 2); L.seen.fill(0); L.seen[(p.y | 0) * L.w + (p.x | 0)] = 1; m.x = p.x + 3; assert.equal(moved(G, by(G)).length, 1);
  L.seen.fill(0); assert.equal(stirs(G, by(G), all, new WeakMap(), 1 / 60, [{ x: p.x + 4, y: p.y, r: 1, out: 5, smoke: 1 }]).length, 0, 'nor does a blast out of sight');
});

test('one that comes out of hiding does not drag the air from where it hid', () => {
  const G = down(2), was = new WeakMap(), m = makeMonster('skitter', 1, G.p.x + 1, G.p.y); G.level.mons = [m]; m.hidden = true; stirs(G, all, all, was, 1 / 60); m.x += 0.5; stirs(G, all, all, was, 1 / 60); m.hidden = false; m.x += 0.1; assert.equal(stirs(G, all, all, was, 1 / 60).length, 0); m.x += 0.1; assert.equal(stirs(G, all, all, was, 1 / 60).length, 1);
});

test('in a crowd the blasts and the nearest come first, and there are never too many', () => {
  const G = down(2), { p, level: L } = G; for (let i = 0; i < 60; i++) L.mons.push(makeMonster('skitter', 1, p.x + 1 + i * 0.2, p.y)); const blasts = [{ x: p.x + 5, y: p.y, r: 2, out: 5, smoke: 0.5 }], out = moved(G, all, all, blasts);
  assert.equal(out.length, AIR.stirs); assert.equal(out[0][6], 5); assert.equal(out[0][8], 0.5); assert.equal(blasts.length, 0, 'each blast counts once'); const far = out.slice(1).map((s) => Math.hypot(s[2] - p.x, s[3] - p.y)); for (let i = 1; i < far.length; i++) assert.ok(far[i] >= far[i - 1] - 1e-9); assert.ok(out.flat().every(Number.isFinite));
});

test('blasts leave nothing behind where the air does not move', () => {
  const fx = new Effects(); fx.shock(1, 1, 2); fx.hot(1, 1, 0, 1); assert.equal(fx.blasts.length + fx.hots.length, 0); fx.air = true; for (let i = 0; i < 99; i++) fx.puff(1, 1, 1, 1, 1); fx.hot(1, 1, 0, 1); assert.ok(fx.blasts.length <= 40); assert.equal(fx.hots.length, 1); fx.reset(); assert.equal(fx.blasts.length, 0);
});
