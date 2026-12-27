// The mouse wheel, the camera moves and the colours of each place.
import fs from 'node:fs'; import { FINAL_FS } from '../src/render/gl/shaders.js'; import test from 'node:test'; import assert from 'node:assert/strict'; import { Near, NEAR } from '../src/render/near.js'; import { Moves, MOVES } from '../src/render/gl/moves.js'; import { COATS, coatOf } from '../src/render/gl/coat.js'; import { isoX, isoY } from '../src/render/iso.js';
const run = (n, s, how) => { const seen = []; for (let t = 0; t < s; t += 1 / 60) { n.step(1 / 60, how); seen.push([n.close, n.push, n.shown]); } return seen; };

test('the wheel goes closer, and back to exactly the usual view, never further out', () => {
  for (const how of ['cast', 'smooth', 'jump']) { const n = new Near(); assert.equal(n.turn(120), false); for (let i = 0; i < 20; i++) n.turn(-120); assert.equal(n.want, NEAR.most); const up = run(n, 2, how); assert.equal(n.close, NEAR.most); assert.equal(n.push, 1); for (let i = 0; i < 20; i++) n.turn(120); assert.equal(n.want, 1); const down = run(n, 2, how); assert.equal(n.close, 1); assert.equal(n.push, 1); for (const [c, p, s] of [...up, ...down]) assert.ok(c >= 1 && p >= 1 - 1e-9 && s <= NEAR.most + 1e-6, `${how} ${c} ${p}`); }
});
test('while the wheel turns the size only ever moves towards where it is going, and the mine is drawn anew once', () => {
  const n = new Near(); n.turn(-240); const s = run(n, 2); for (let i = 1; i < s.length; i++) assert.ok(s[i][2] >= s[i - 1][2] - 1e-9); assert.equal(new Set(s.map((q) => q[0])).size, 2);
});
test('a size from a damaged setting is put right', () => { for (const bad of [undefined, null, NaN, -4, 0, 'x', Infinity, 50]) { const n = new Near(bad); assert.ok(n.want >= 1 && n.want <= NEAR.most, String(bad)); } });

const game = (o = {}) => ({ level: { mons: [] }, p: { x: 10, y: 10, dead: false }, party: null, ...o }), boss = (x, y, state = 'chase') => ({ x, y, life: 10, state, def: { boss: true } });
const film = (M, G, s, on) => { const out = []; for (let t = 0; t < s; t += 1 / 60) { M.step(G, 1 / 60, 640, 360, on); out.push([M.push, M.x, M.y]); } return out; };
test('a boss falls: the view leans to it, never shows more than before, and comes back to rest', () => {
  const G = game(), M = new Moves(), b = boss(13, 8); G.level.mons.push(b); film(M, G, 4); assert.ok(M.still); b.life = 0; G.level.mons = []; const f = film(M, G, 8), top = Math.max(...f.map((q) => q[0])); assert.ok(top > 1.06 && top <= MOVES.down.push + 1e-6, String(top)); assert.ok(M.still);
  for (const [p, x, y] of f) { assert.ok(Math.abs(x) <= 640 * (1 - 1 / p) + 1e-9 && Math.abs(y) <= 360 * (1 - 1 / p) + 1e-9); } const far = f.find((q) => q[0] === top); assert.ok(Math.sign(far[1]) === Math.sign(isoX(13, 8) - isoX(10, 10))); for (let i = 1; i < f.length; i++) assert.ok(Math.abs(f[i][0] - f[i - 1][0]) < 0.004, 'no jumps');
});
test('nothing happens for a boss far away, for one of several, or when it is turned off', () => {
  const quiet = (list, kill, on = true) => { const G = game({ level: { mons: list } }), M = new Moves(); film(M, G, 4, on); for (const m of kill) m.life = 0; G.level.mons = list.filter((m) => m.life > 0); return film(M, G, 3, on).every((q) => q[0] === 1); };
  const a = boss(40, 40), b = boss(12, 10), c = boss(11, 10), d = boss(12, 12); assert.ok(quiet([a], [a])); assert.ok(quiet([b, c], [b])); assert.ok(quiet([d], [d], false)); const w = game(), M = new Moves(), s = boss(14, 10, 'sleep'); w.level.mons.push(s); film(M, w, 4); s.state = 'chase'; assert.ok(film(M, w, 0.6).some((q) => q[0] > 1.02)); film(M, w, 4); assert.ok(M.still);
});
test('down alone, the view closes in and goes back when you are up; with friends it stays put', () => {
  const G = game(), M = new Moves(); film(M, G, 4); G.p.dead = true; film(M, G, 6); assert.ok(M.push > 1.07); G.p.dead = false; film(M, G, 4); assert.ok(M.still); const F = game({ party: {} }), T = new Moves(); film(T, F, 4); F.p.dead = true; assert.ok(film(T, F, 3).every((q) => q[0] === 1));
});
test('every place has colours of its own', () => {
  const at = [{ town: true, slum: true, zone: 0, floor: 0 }, { slum: true, zone: 0, floor: 2 }, ...[1, 2, 3, 4].map((zone) => ({ zone, floor: zone * 4 + 1 })), { slum: true, zone: 0, floor: 21 }].map(coatOf); assert.equal(new Set(at).size, 7); assert.ok(at.every(Boolean)); assert.equal(at[6], COATS.over); assert.equal(coatOf({ zone: 9, floor: 3 }), COATS[3]);
});
test('the colours are for Ultra alone: without COAT the last pass is what it was', () => {
  const plain = FINAL_FS.replace(/#ifdef COAT\n[\s\S]*?(#else\n([\s\S]*?))?#endif\n/g, (_, __, b) => b || ''); assert.doesNotMatch(plain, /uShade|uBright|uMix/); assert.match(plain, /c=c\+bl\*\.11; c\*=uExp\*uTint; c=aces\(c\);.*c=mix\(c,c\*c\*\(3\.-2\.\*c\),\.32\)/);
  const R = fs.readFileSync(new URL('../src/render/gl/renderer.js', import.meta.url), 'utf8'); assert.match(R, /this\.coat = null/); assert.equal((R.match(/new Coat\(/g) || []).length, 1);
});
