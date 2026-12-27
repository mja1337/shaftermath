// What a fight looks like on Ultra: every skill has a look of its own, nothing hides a warning, and none of it changes the game.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { Game } from '../src/game/world.js';
import { createHero } from '../src/game/hero.js';
import { makeMonster } from '../src/game/monsters.js';
import { EFFECT } from '../src/game/skills.js';
import { SKILLS, CLASSES } from '../src/data/classes.js';
import { ring, flash, chips } from '../src/game/fx.js';
import { shoot, area } from '../src/game/combat.js';
import { EFFECTS, VERSION, packLook } from '../src/net/pack.js';
import { Host, Guest } from '../src/net/party.js';
import { pair } from '../src/net/link.js';
import { Effects } from '../src/render/gl/effects.js';
import { place } from '../src/render/gl/core.js';
import { Fights, MOST, MARK, kindOf, thrown, tumble } from '../src/render/gl/fights.js';
import { LOOKS, ADDS, STONES } from '../src/render/gl/looks.js';
import { MODELS } from '../src/render/gl/models.js';

const ui = () => ({ banner() {}, message() {}, rumble() {}, changed() {}, openPanel() {}, save() {}, died() {}, revived() {}, hostGone() {} });
const down = (cls = 'marine', floor = 6) => { const G = new Game(createHero('Test', cls), ui()); G.hero.run.seed = 7; G.hero.level = 24; G.refresh(); G.enter(floor); G.level.mons = []; return G; };
const x = { program: () => ({ u: {} }), gl: { deleteProgram() {} }, use() {} }, all = () => true, src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
/** The effects of a game, with the fights in them. */
const stage = () => { const fx = new Effects(), F = new Fights(x, null); fx.fights = F; F.fx = fx; return { fx, F, frame(G, dt = 1 / 60) { fx.begin(); fx.gather(G, dt, all, G.S); F.models(() => {}, all, dt); let n = 0; F.draw({}, {}, null, [1, 1], (v, D, k) => { n = k; for (const q of D) assert.ok(Number.isFinite(q), 'a mark with no number in it'); }, all); return n; } }; };
const within = (F) => { assert.ok(F.marks.length <= MOST.marks); assert.ok(F.marks.filter((m) => m.kind === MARK.hot).length <= MOST.hot); assert.ok(F.bits.length <= MOST.sparks); assert.ok(F.arcs.length <= MOST.arcs); assert.ok(F.loose.length <= MOST.loose); assert.ok(F.ice.length <= MOST.ice); assert.ok((F.still || []).length <= MOST.rest); };

test('every skill, in each of its forms, plays its look to the end with nothing broken and nothing left over', () => {
  const seen = new Set();
  for (const cls of Object.keys(CLASSES)) { const G = down(cls), S = stage(), { p } = G, own = Object.keys(EFFECT).filter((id) => SKILLS[id]?.cls === cls || CLASSES[cls].skills?.includes?.(id) || !SKILLS[id]?.cls);
    for (const id of own) for (const f of [0, 1, 2]) {
      G.hero.skills = { [id]: 10, drone: 10 }; G.hero.forms = f ? { [id]: f } : {}; G.refresh(); G.level.projs = []; G.level.areas = []; G.pets = []; G.fx = []; p.act = p.dash = null; G.level.mons = [[1.5, 0], [2, 1], [-1, 1]].map(([a, b]) => Object.assign(makeMonster('miner', 10, p.x + a, p.y + b), { life: 1e7, maxLife: 1e7 }));
      try { EFFECT[id](G, { l: 10, S: G.S, p, x: p.x + 2, y: p.y, dir: 0, target: G.level.mons[0], f, sk: G.S.kit?.(id) || SKILLS[id], k: 0 }); } catch (e) { throw new Error(`${id} ${f}: ${e.message}`); }
      for (let i = 0; i < 80; i++) { p.safe = 9; p.life = 1e5; for (const q of G.fx) if (q.as) seen.add(q.as); S.frame(G); G.update(1 / 60, { move: null, held: [], aim: { x: p.x + 2, y: p.y } }); within(S.F); }
      for (const q of S.fx.sp.subarray(0, S.fx.n * 16)) assert.ok(Number.isFinite(q), `${id} ${f} draws something that is nowhere`);
    }
    G.level.mons = []; G.pets = []; G.level.areas = []; G.level.projs = []; G.fx = []; for (let i = 0; i < 480; i++) { S.fx.begin(); S.fx.gather({ ...G, level: G.level, fx: [], p, pets: [], S: G.S, time: G.time + i / 60 }, 1 / 60, all, G.S); }
    assert.deepEqual([S.F.marks.length, S.F.bits.length, S.F.arcs.length, S.F.loose.length, S.F.ice.length], [0, 0, 0, 0, 0], `${cls}: it all ends`);
  }
  for (const n of seen) assert.ok(n === 'tell' || n === 'lit' || LOOKS[n], `no look called ${n}`); assert.ok(seen.size > 30, `only ${seen.size} looks were seen`);
});

test('every look belongs to something in the game, and every name the game uses has a look', () => {
  const code = readdirSync(new URL('../src/game', import.meta.url)).map((f) => src(`game/${f}`)).join('\n'); for (const n of Object.keys(LOOKS)) assert.ok(['wave', 'blast'].includes(n) || code.includes(`'${n}'`), `nobody asks for ${n}`); for (const n of ADDS) assert.ok(LOOKS[n]);
  for (const [, n] of code.matchAll(/\bas: '([a-z]+)'/g)) assert.ok(n === 'tell' || LOOKS[n], `no look called ${n}`);
});

test('what tells you something stays as it is: a warning is never taken over, nor drawn under a fight', () => {
  const G = down(), { fx, F } = stage(), { p } = G, R = src('render/gl/renderer.js'); assert.equal(F.take({ k: 'ring', x: 1, y: 1, r: 3, thick: true, as: 'tell' }, true, 0, [1, 1, 1]), false); assert.equal(F.take({ k: 'ring', x: 1, y: 1, r: 3 }, true, 0, [1, 1, 1]), false); assert.equal(F.take({ k: 'ring', x: 1, y: 1, r: 3, thick: true }, true, 0, [1, 1, 1]), true);
  area(G, { x: p.x, y: p.y, r: 2, t: 1.4, marker: true, color: '#ff4a3a', team: 'm' }); const marks = (on) => { fx.fights = on ? F : null; fx.begin(); fx.gather(G, 0, all, G.S); return fx.ground.filter((q) => q[8] === 1).map((q) => q.map((v) => Math.round(v * 1e3))); }; assert.equal(marks(true).length, 1); assert.deepEqual(marks(true), marks(false)); assert.ok(R.indexOf('fine?.draw(') < R.indexOf('x.use(this.p.ground'), 'the warnings are drawn last');
});

test('sparks bounce off walls and never go through one', () => {
  const G = down(), { fx, F } = stage(), L = G.level, { p } = G; F.L = L; F.spray(p.x, p.y, 0.4, 300, 'hot', null, { v: [4, 9], life: [1, 2] }); let far = 0; for (let i = 0; i < 100; i++) { fx.begin(); F.update(G, 1 / 60, all); for (const b of F.bits) { assert.ok(L.tiles[(b.y | 0) * L.w + (b.x | 0)] !== 0 || b.z > 1.4, 'a spark in the rock'); assert.ok(b.z >= 0); far = Math.max(far, Math.hypot(b.x - p.x, b.y - p.y)); } } assert.ok(far > 2);
  assert.equal(kindOf('#ffd9a0'), 'hot'); assert.equal(kindOf('#9be4ff'), 'ice'); assert.equal(kindOf('#c9a2ff'), 'volt'); assert.equal(kindOf('#a8ff3a'), 'slime');
});

test('a shot leaves its mark where it ends: on the wall, and on a machine, which carries it along', () => {
  const G = down(), { fx, F } = stage(), { p } = G, L = G.level, go = (n) => { for (let i = 0; i < n; i++) { fx.begin(); F.update(G, 1 / 60, all); G.update(1 / 60, { move: null, held: [], aim: { x: p.x + 1, y: p.y } }); } };
  shoot(G, { x: p.x, y: p.y, dir: -Math.PI / 2, speed: 16, range: 40, team: 'p', dmg: () => ({ phys: 1 }) }); go(150); const m = [...F.marks].find((q) => q.kind === MARK.hot) || null; if (m) { assert.ok(!L.tiles[((m.y - 0.2) | 0) * L.w + (m.x | 0)] || !L.tiles[(m.y | 0) * L.w + ((m.x - 0.2) | 0)] || L.objs.some((o) => Math.hypot(o.x - m.x, o.y - m.y) < 1)); }
  const w = Object.assign(makeMonster('loader', 10, p.x + 2, p.y), { life: 1e6, maxLife: 1e6, face: 0 }); F.reset(); F.L = L; F.hit(w.x - 0.3, w.y, 0.5, 0.1, 1, 2, w); w.x += 1; w.face = Math.PI; F.update(G, 1 / 60, all); assert.ok(Math.abs(F.marks[0].x - (w.x + 0.3)) < 1e-6); w.life = 0; F.update(G, 1 / 60, all); assert.equal(F.marks.length, 0);
});

test('pieces of what broke tumble down and end up exactly where every other setting shows them', () => {
  const near = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, `${a} is not ${b}`)), b = { x: 5.4, y: 6.2, from: [5, 6], a: 1.1, v: 0.4, s: 0.6 }; near(thrown(b, 0.6, 9), place(5.4, 6.2, 0, 0, 1.1, 0, 0.6)); near(tumble({ x: 5, y: 6 }, 2, 5.3, 6.1, 0.05, 0.8, 9), place(5.3, 6.1, 0.05, 0, 2, 0, 0.8)); assert.ok(thrown(b, 0.6, 0.2)[11] > 0.1, 'it flies');
  const G = down(); chips(G, G.p.x, G.p.y, 'stone', 12); assert.ok(G.level.bits.at(-1).from); const R = src('render/gl/renderer.js'); assert.equal(R.match(/\bo\._up =/g).length, 1, 'the lift alone keeps its height in _up: writing to it elsewhere leaves the lift dark');
});

test('stones and splinters are cheap: the simplest model there is, and no shadow for every lamp', () => {
  const G = down('psion'), S = stage(), { p } = G, names = new Set(); S.frame(G); for (const as of ['nova', 'slam', 'frag', 'skyfall', 'plates']) { ring(G, p.x, p.y, 2, '#ffd9a0'); G.fx.at(-1).as = as; } for (let i = 0; i < 30; i++) { S.frame(G); S.F.models((o, name) => names.add(name), all, 0); }
  assert.ok(names.size >= 6, [...names].join()); for (const n of names) { assert.ok(n.endsWith('~'), `${n} would be drawn like scenery, once more for each lamp`); assert.ok(MODELS[n.slice(0, -1)], n); } for (const n of STONES) assert.ok(names.has(`${n}~`), n);
  assert.match(src('render/gl/renderer.js'), /if \(!v\.n \|\| k\.endsWith\('~'\)\) continue;/, 'lamps pass them over');
});

test('it is all for looks: it reads the game and never writes to it, and a name from the network is only a name', () => {
  for (const f of ['fights', 'looks']) assert.doesNotMatch(src(`render/gl/${f}.js`), /from '\.\.\/\.\.\/(game|net|core)|\brng\b/, f);
  assert.equal(EFFECTS.ring(1, 1, 2, '#ffffff', 0.4, { thick: true, as: 'nova', to: 1 })[5].as, 'nova'); for (const bad of ['<b>', 'a', 7, {}, 'x'.repeat(40)]) assert.equal(EFFECTS.ring(1, 1, 2, '#ffffff', 0.4, { as: bad })[5].as, undefined); assert.equal(EFFECTS.flash(1, 1, 2, '#ffffff', 0.2, 'lit')[5], 'lit'); assert.equal(LOOKS.constructor, undefined);
  const { F } = stage(); F.L = {}; for (const r of [0.01, 20]) for (const n of Object.keys(LOOKS)) { LOOKS[n](F, { x: 5, y: 5, x1: 5 + r, y1: 5, r, reach: r, arc: 2, dir: 0, life: 0.3 }, [1, 0.5, 0.2]); within(F); }
  const G = down(); ring(G, 1, 1, 2, '#ffffff', 0.4, { thick: true, as: 'nova' }); assert.equal(G.fx.at(-1).as, 'nova'); flash(G, 1, 1, 2, '#ffffff', 0.2, 'lit'); assert.equal(G.fx.at(-1).as, 'lit');
});

test('friends see each other\'s skills as they are: the name of a look goes along, both ways', () => {
  const H = new Game(createHero('Host', 'psion'), ui()), hero = createHero('Friend', 'marine'), [a, b] = pair(), idle = (G) => ({ move: null, held: [], aim: { x: G.p.x, y: G.p.y, target: null } }), run = (s, look) => { for (let t = 0; t < s; t += 1 / 30) for (const G of all) { G.update(1 / 30, idle(G)); look?.(G); } }; H.party = new Host(H); H.party.knock(a); b.send([['hi', VERSION, packLook(hero)]]); H.update(1 / 30, idle(H)); const hi = b.drain().find((m) => m[0] === 'welcome'), F = new Game(hero, ui(), (g) => new Guest(g, b, hi[1])), all = [H, F];
  H.enter(2); run(0.3); F.enter(2); run(0.6); for (const G of all) G.p.safe = 1e9; const cast = (G, id) => EFFECT[id](G, { l: 5, S: G.S, p: G.p, x: G.p.x + 1, y: G.p.y, dir: 0, target: null, f: 0, sk: SKILLS[id], k: 0 }), got = (G, id, on) => { const seen = new Set(); G.after(0.01, () => cast(G, id)); run(0.8, (g) => { if (g === on) for (const f of g.fx) if (f.as) seen.add(f.as); }); return seen; };
  assert.ok(got(H, 'nova', F).has('nova'), 'the friend sees the host\'s'); assert.ok(got(F, 'slam', H).has('slam'), 'and the host the friend\'s');
});
