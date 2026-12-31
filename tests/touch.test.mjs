// Playing with your thumbs: what each finger is doing, and what that turns into.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/world.js';
import { createHero } from '../src/game/hero.js';
import { makeMonster } from '../src/game/monsters.js';
import { rollItem } from '../src/game/items.js';
import { SKILLS } from '../src/data/classes.js';
import { CELL } from '../src/render/icons.js';
import { Touch, TOUCH, handheld } from '../src/core/touch.js';
import { Controls, slotNames, PAD_SLOTS } from '../src/ui/controls.js';
import { verbFor, gridScale, paginate } from '../src/ui/thumbs.js';
import { HINTS } from '../src/ui/hints.js';
import { START, isTablet } from '../src/render/create.js';
import { Pace, RUNGS } from '../src/render/pace.js';

const stub = () => ({ banner() {}, message() {}, warn() {}, rumble() {}, changed() {}, openPanel() {}, save() {}, died() {}, revived() {} });
const start = (cls = 'marine', ...bar) => { const G = new Game(createHero('Thumb', cls), stub()); G.enter(1); G.level.mons = []; G.level.objs = []; G.level.items = []; G.level.traps = []; G.level.w && G.level.seen.fill(1); G.p.safe = 1e9; bar.forEach((id, i) => { G.hero.slots[i + 1] = id; G.hero.skills[id] = 1; }); G.refresh(); return G; };
const page = { zoom: 1, labels: [], toPage: (x, y, z = 0) => ({ x: (x - y) * 32, y: (x + y) * 16 - z }), toWorld: (x, y) => ({ x: x / 64 + y / 32, y: y / 32 - x / 64 }) };
const clock = () => { const c = { t: 1000 }; c.touch = new Touch(() => c.t); return c; };
/** Somebody with a phone. look() is one frame of the game reading the screen. */
const phone = (G, look = page) => { const c = clock(), k = new Controls({ device: 'touch', touch: c.touch, keys: new Set(), hits: new Set(), mouse: {} }, look); return Object.assign(c, { k, T: c.touch, look: (ms = 16, blocked = false) => { c.t += ms; return k.read(G, ms / 1000, blocked); } }); };
const foe = (G, dx, dy) => { const m = makeMonster('miner', 1, G.p.x + dx, G.p.y + dy); m.state = 'chase'; G.level.mons.push(m); return m; };
const near = (a, b, e = 0.05) => assert.ok(Math.abs(a - b) < e, `${a} is not near ${b}`);
/** Clear floor all round, so that nothing is in the way of a shot. */
const open = (G) => { const L = G.level; for (let y = -9; y < 10; y++) for (let x = -9; x < 10; x++) { const i = ((G.p.y | 0) + y) * L.w + (G.p.x | 0) + x; if (i >= 0 && i < L.w * L.h) L.tiles[i] = L.tiles[(G.p.y | 0) * L.w + (G.p.x | 0)]; } return G; };

test('the stick is wherever the left thumb lands, and follows it if it slides too far', () => {
  const { touch: T } = clock(); T.down(1, 100, 300, { stick: true }); assert.equal(T.l.m, 0, 'a resting thumb stands still'); T.move(1, 100 + TOUCH.slack - 1, 300); assert.equal(T.l.m, 0);
  T.move(1, 100 + TOUCH.ring, 300); assert.equal(T.l.m, 1); near(T.l.x, 1); near(T.l.y, 0); T.move(1, 300, 300); assert.equal(T.stick.cx, 300 - TOUCH.ring); T.move(1, 240, 300); assert.ok(T.l.x < 0, 'turning back is quick however far it had gone');
  T.down(2, 60, 200, { stick: true }); assert.ok(T.l.x < 0, 'a second finger does not take the stick'); T.up(2); T.up(1); assert.equal(T.l.m, 0);
});

test('a tap is short and stays put. Drags, long presses and fingers the phone takes away are not taps', () => {
  const c = clock(), T = c.touch, one = (ms, dx, lost) => { T.down(1, 400, 100); c.t += ms; T.move(1, 400 + dx, 100); T.up(1, lost); return T.take().taps.length; };
  assert.equal(one(80, 3), 1); assert.equal(one(TOUCH.quick + 1, 0), 0); assert.equal(one(80, TOUCH.far), 0); assert.equal(one(80, 0, true), 0); assert.equal(T.at.size, 0);
  T.down(1, 90, 300, { stick: true }); c.t += 80; T.up(1); assert.equal(T.take().taps.length, 1, 'the left half can be tapped too');
});

test('a button remembers its finger, and lets go of everything when a panel opens', () => {
  const { touch: T } = clock(); T.down(1, 600, 300, { slot: 0 }); T.down(2, 602, 300, { slot: 0 }); assert.equal(T.held.size, 1); assert.deepEqual(T.take().fresh, [0]); T.up(2); assert.ok(T.held.has(0)); T.up(1); assert.equal(T.take().done.length, 1); assert.equal(T.held.size, 0);
  T.down(1, 600, 300, { slot: 1 }); T.up(1, true); const { fresh, done } = T.take(); assert.equal(fresh.length + done.length, 0, 'a call coming in fires nothing');
  T.down(1, 600, 300, { slot: 1 }); T.down(2, 90, 300, { stick: true }); T.letGo(); assert.ok(!T.held.size && !T.stick); T.move(1, 0, 0); T.up(1); T.up(2); assert.equal(T.take().done.length, 0);
});

test('a finger is followed even when what it landed on is redrawn, and one that the phone forgot to mention is let go', () => {
  class Node { constructor(up) { this.up = up; this.isConnected = true; this.on = []; } addEventListener(k, fn) { this.on.push([k, fn]); } hear(k, e) { for (const [q, fn] of this.on) if (q === k) fn(e); } }
  const doc = new Node(), stick = new Node(doc), key = new Node(doc), { touch: T } = clock(), taps = []; T.listen({ first() {}, press() {}, tap: (x) => taps.push(x), zone: (el) => (el === stick ? { stick: true } : el === key ? { slot: 1 } : { sheet: true }) }, doc);
  const down = new Map(), tell = (k, id, el, x = 100) => { const t = { identifier: id, target: el, clientX: x, clientY: 200 }; if (k === 'touchstart') down.set(id, t); if (k === 'touchend') down.delete(id); const e = { changedTouches: [t], touches: [...down.values()], cancelable: true, preventDefault() {} }; if (el.isConnected) doc.hear(k, e); el.hear(k, e); };
  tell('touchstart', 1, stick); tell('touchmove', 1, stick, 150); assert.equal(T.l.m, 1); stick.isConnected = false; tell('touchmove', 1, stick, 60); assert.ok(T.l.x < 0, 'still steering'); tell('touchend', 1, stick); assert.equal(T.stick, null);
  tell('touchstart', 2, key); assert.ok(T.held.has(1)); key.isConnected = false; tell('touchend', 2, key); assert.ok(!T.held.has(1), 'not held for good'); assert.equal(T.take().done.length, 1, 'once');
  const page = new Node(doc); tell('touchstart', 3, page); page.isConnected = false; tell('touchend', 3, page, 101); assert.deepEqual(taps, [101], 'a tap on a panel counts, and only once'); assert.equal(T.sheets.size, 0);
  stick.isConnected = key.isConnected = page.isConnected = true; tell('touchstart', 4, stick); tell('touchstart', 5, page); down.clear(); tell('touchstart', 6, key); assert.equal(T.stick, null); assert.equal(T.sheets.size, 0); assert.ok(T.held.has(1)); tell('touchend', 6, key); tell('touchstart', 7, stick); assert.ok(T.stick, 'and the stick can be taken again');
});

test('a finger on a box to type in is left to the browser, wobble and all, or no keyboard would come up', () => {
  const on = [], doc = { addEventListener: (k, fn) => on.push([k, fn]) }, box = { isConnected: true, addEventListener() {} }, page = { isConnected: true, addEventListener() {} }, { touch: T } = clock(), taps = []; T.listen({ first() {}, press() {}, tap: (x) => taps.push(x), zone: (el) => (el === box ? { leave: true } : { stick: true }) }, doc);
  const tell = (k, id, el, x = 100) => { let stopped = false; const t = { identifier: id, target: el, clientX: x, clientY: 9 }, e = { changedTouches: [t], touches: k === 'touchend' ? [] : [t], cancelable: true, preventDefault() { stopped = true; } }; for (const [q, fn] of on) if (q === k) fn(e); return stopped; };
  assert.equal(tell('touchstart', 1, box), false); assert.equal(tell('touchmove', 1, box, 101), false, 'Safari tells of a wobble that is not even a pixel'); assert.equal(tell('touchend', 1, box, 101), false); assert.equal(T.free.size, 0); assert.equal(taps.length, 0); assert.ok(T.echo(), 'the mouse click that follows is known for what it is');
  assert.equal(tell('touchstart', 2, page), true); assert.equal(tell('touchmove', 2, page, 130), true, 'everything else is still ours'); tell('touchend', 2, page, 130); tell('touchstart', 3, box); tell('touchstart', 4, page); assert.equal(T.free.size, 0, 'and one that the phone forgot to mention is let go');
});

test('mouse events that a browser makes up after a touch are known for what they are', () => {
  const c = clock(); assert.equal(c.touch.echo(), false); c.touch.down(1, 5, 5); c.touch.up(1); c.t += 300; assert.ok(c.touch.echo()); c.t += 2000; assert.equal(c.touch.echo(), false, 'a real mouse works again soon after');
});

test('the stick walks the way it points on the screen, and the big button attacks the nearest monster by itself', () => {
  const G = open(start()), p = phone(G); p.T.down(1, 100, 300, { stick: true }); p.T.move(1, 160, 300); const c = p.look(); near(c.move.x, 0.707, 0.01); near(c.move.y, -0.707, 0.01); assert.ok(!c.held.some(Boolean)); p.T.up(1); assert.equal(p.look().move, null);
  const m = foe(G, 4, 0); foe(G, 8, 0); p.T.down(2, 600, 300, { slot: 0 }); const a = p.look(); assert.ok(a.held[0]); assert.equal(a.aim.target, m); assert.ok(p.look(500).held[0], 'for as long as it is held'); p.T.up(2); p.look(400); assert.ok(!p.look().held[0]);
});

test('a drag on a button that fires aims it, and the aim goes back to automatic after', () => {
  const G = open(start('marine', 'burst')), p = phone(G), m = foe(G, 3, 0), far = foe(G, -4, 0); p.T.down(1, 600, 300, { slot: 1 }); assert.ok(p.look().held[1], 'at once'); assert.equal(p.look().aim.target, m);
  const to = page.toPage(-1, 0), d = Math.hypot(to.x, to.y); p.T.move(1, 600 + (to.x / d) * 60, 300 + (to.y / d) * 60); const c = p.look(); assert.ok(c.held[1]); assert.ok(p.k.reticle); assert.ok(c.aim.x < G.p.x, 'the other way'); assert.ok(!c.aim.target || c.aim.target === far); p.T.up(1); p.look(400); assert.equal(p.look().aim.target, m); assert.equal(p.k.reticle, null);
});

test('a grenade waits until you let go, and lands where the drag pointed. Further is further', () => {
  const s = SKILLS.grenade; assert.equal(s.aim, 'point'); const G = open(start('marine', 'grenade')), at = (px) => { const p = phone(G); p.T.down(1, 500, 300, { slot: 1 }); assert.ok(!p.look().held[1]); p.T.move(1, 500 + px, 300); assert.ok(!p.look().held[1], 'not while it is being aimed'); assert.ok(p.k.reticle); p.T.up(1); const c = p.look(); assert.ok(c.held[1]); near(c.aim.x - G.p.x, -(c.aim.y - G.p.y), 0.01); return Math.hypot(c.aim.x - G.p.x, c.aim.y - G.p.y); };
  const a = at(40), b = at(TOUCH.full); assert.ok(a > 0.8 && a < b); near(b, s.range || 8, 0.01); near(at(300), b, 0.01);
});

test('a quick tap on it throws at the nearest monster, and sliding back to the button calls it off', () => {
  const G = open(start('marine', 'grenade')), p = phone(G), m = foe(G, 4, 1); p.T.down(1, 500, 300, { slot: 1 }); p.look(60); p.T.up(1); const c = p.look(); assert.ok(c.held[1]); assert.equal(c.aim.target, m); for (let i = 0; i < 40; i++) p.look();
  p.T.down(1, 500, 300, { slot: 1 }); p.T.move(1, 560, 300); p.look(); p.T.move(1, 503, 300); p.look(); assert.equal(p.k.reticle, null); p.T.up(1); assert.ok(!p.look().held[1]); assert.ok(!p.look().held[1]);
});

test('setting up a drone works with a hold, and the thumb on the stick cannot spoil it', () => {
  assert.ok(SKILLS.drone.setup && SKILLS.walker.setup); const G = open(start('engineer', 'drone')); G.p.energy = G.S.maxEnergy; const p = phone(G); p.T.down(1, 100, 300, { stick: true }); p.T.move(1, 160, 300); assert.ok(p.look().move); p.T.down(2, 500, 300, { slot: 1 }); assert.ok(p.look().move, 'not before it is clear that this is a hold');
  let stood = 0, moved = 0; const x = G.p.x, y = G.p.y, n = () => G.pets.length, was = n(); p.t += TOUCH.hold; for (let i = 0; i < 90 && n() === was; i++) { const c = p.look(33); if (c.move) moved++; else stood++; G.update(0.033, c); } assert.equal(moved, 0); assert.ok(stood > 10); assert.equal(n(), was + 1); near(G.p.x, x, 0.6); near(G.p.y, y, 0.6);
  p.T.up(2); p.look(400); assert.ok(p.look().move, 'and then it walks on');
});

test('a tap on the picture does what it lands on, and a tap on nothing does nothing', () => {
  const G = open(start()), it = rollItem({ ilvl: 3, rarity: 'magic', type: 'boots' }); G.scatter([{ kind: 'item', it }], G.p.x + 5, G.p.y); const g = G.level.items.at(-1); g.t = 1; g.x = G.p.x + 5; g.y = G.p.y; const q = page.toPage(g.x, g.y), look = { ...page, labels: [{ g, x: q.x, y: q.y - 40, w: 60, h: 19 }] }, p = phone(G, look), tap = (x, y) => { p.T.down(9, x, y); p.t += 60; p.T.up(9); return p.look(); };
  assert.equal(tap(q.x, q.y - 40 + 17).order?.g, g, 'a finger may be a little off'); const m = foe(G, 2, 4), o = page.toPage(m.x, m.y, 18 * m.def.size); assert.equal(tap(o.x + 20, o.y).order?.target, m); const b = page.toPage(G.p.x - 4, G.p.y - 4); const c = tap(b.x, b.y); assert.ok(!c.order && !c.move && !c.held.some(Boolean));
});

test('nothing gets through a panel or a death, and a thumb that was down when it opened is forgotten', () => {
  const G = open(start()), p = phone(G); foe(G, 3, 0); p.T.down(1, 100, 300, { stick: true }); p.T.move(1, 160, 300); p.T.down(2, 600, 300, { slot: 0 }); const c = p.look(16, true); assert.ok(!c.move && !c.held.some(Boolean)); assert.ok(!p.look().move); assert.ok(!p.look().held[0]); p.T.down(3, 600, 300, { slot: 0 }); p.look(); assert.ok(p.look().held[0], 'a new press works');
  G.p.dead = true; const d = p.look(); assert.ok(!d.move && !d.held.some(Boolean)); assert.equal(p.T.held.size, 0);
});

test('the big button says what it will do, and picks up only when nothing is close enough to bite', () => {
  assert.equal(verbFor(null), ''); assert.equal(verbFor({ uidG: 3 }), 'Pick up'); assert.equal(verbFor({ type: 'lift' }), 'Lift'); assert.equal(verbFor({ type: 'relief' }), 'Use'); assert.equal(verbFor({ r: 1 }), 'Disarm');
  const G = open(start()), it = rollItem({ ilvl: 3, rarity: 'magic', type: 'boots' }); G.scatter([{ kind: 'item', it }], G.p.x + 0.8, G.p.y); const g = G.level.items.at(-1); g.t = 1; const p = phone(G); p.look(); assert.equal(p.k.handy, g); const m = foe(G, 1.5, 0); p.look(); assert.equal(p.k.handy, null); m.life = 0; p.T.down(1, 600, 300, { slot: 0 }); const n = G.hero.inv.items.length; p.look(); assert.ok(g.gone || G.hero.inv.items.length > n || G.hero.equip.boots === it);
});

test('a controller is read exactly as before', () => {
  const G = open(start('marine', 'burst')), m = foe(G, 4, 0), pad = { on: true, l: { x: 1, y: 0, m: 1 }, r: { x: 0, y: 0, m: 0 }, held: new Array(17).fill(false), hit: new Array(17).fill(false) }; pad.held[PAD_SLOTS[1]] = true;
  const c = new Controls({ device: 'pad', pad, keys: new Set(), hits: new Set(), mouse: {} }, page).read(G, 1 / 60, false); near(c.move.x, 0.707, 0.01); assert.ok(c.held[1] && !c.held[0]); assert.equal(c.aim.target, m);
});

test('the squares of a bag are a fingertip wide on every phone held sideways', () => {
  for (const w of [667, 736, 812, 844, 896, 932]) assert.ok(gridScale(w - 14) * CELL >= 43.9 && gridScale(w - 14) * CELL <= 50, `${w}: ${gridScale(w - 14) * CELL}`);
});

test('a long list comes a page at a time: nothing is cut, lost or out of order, and a heading stays with what is under it', () => {
  const rows = (...h) => { let y = 0; return h.map((v) => { const head = v < 0, top = y; y += Math.abs(v) + 4; return [top, top + Math.abs(v), head]; }); };
  assert.deepEqual(paginate(rows(50, 50, 50), 400), [0, 0, 0], 'no pages if it all fits'); assert.deepEqual(paginate(rows(50, 50, 50, 50, 50), 170), [0, 0, 0, 1, 1]);
  assert.deepEqual(paginate(rows(50, 50, -20, 50, 50), 140), [0, 0, 1, 1, 1], 'the heading would have been alone at the bottom'); assert.deepEqual(paginate([[0, 50], [0, 70], [80, 130], [80, 100]], 100), [0, 0, 1, 1], 'two side by side');
  assert.deepEqual(paginate(rows(300, 50, 50), 120), [0, 1, 1], 'one that is too tall has a page to itself'); assert.deepEqual(paginate([], 100), []);
  for (let n = 0; n < 200; n++) { const list = rows(...Array.from({ length: 1 + (n % 23) }, (_, i) => (i * 7 + n) % 6 ? 30 + ((i * 13 + n * 5) % 40) : -18)), room = 90 + (n % 90), on = paginate(list, room); assert.equal(on[0], 0); on.forEach((p, i) => { if (i) assert.ok(p === on[i - 1] || p === on[i - 1] + 1); const of = list.filter((_, k) => on[k] === p); assert.ok(of.at(-1)[1] - of[0][0] <= room || of.filter((r) => !r[2]).length === 1); if (list[i][2] && i < list.length - 1) assert.equal(on[i + 1], p); }); }
});

test('every hint says something a thumb can do, and never names a key', () => {
  const G = start(); for (const h of HINTS) { const s = h.say(G, false, true); assert.ok(s.length > 20 && s.length < 175, `${h.id} ${s.length}`); assert.ok(!/undefined|NaN|\[|\bclick|\bpress \[|cursor|mouse|Shift/i.test(s), `${h.id}: ${s}`); }
  assert.deepEqual(slotNames({ touch: true }), ['Attack', '1', '2', '3', '4', '5']); assert.equal(slotNames({ pad: true })[0], 'A'); assert.equal(slotNames({})[0], 'LMB');
});

test('a phone starts with a lighter picture, and a computer with the same one as ever', () => {
  const w = (coarse, ua = '', n = 0, size = [0, 0]) => ({ matchMedia: () => ({ matches: coarse }), navigator: { maxTouchPoints: n, userAgent: ua }, screen: { width: size[0], height: size[1] } }), MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15'; assert.ok(handheld(w(false, MAC, 5)), 'an iPad with a keyboard says it is a Mac'); assert.ok(!handheld(w(false, MAC)), 'a Mac is one'); assert.ok(isTablet(w(true, MAC, 5, [820, 1180]))); assert.ok(!isTablet(w(true, 'iPhone', 5, [402, 874]))); assert.ok(!isTablet(w(false, MAC, 0, [1470, 956]))); assert.ok(handheld(w(true))); assert.ok(handheld(w(false, 'Mozilla/5.0 (Linux; Android 16)', 5))); assert.ok(!handheld(w(false, 'Windows NT 10.0', 10)), 'a laptop with a touch screen'); assert.ok(!handheld({}));
  const a = START(false), b = START(true); assert.equal(a.q, 'high'); assert.equal(a.cap, 2); const before = new Pace(), same = new Pace(a.room); assert.equal(same.room, before.room); const x = new Pace(b.room), px = (844 * 390 * 4) / 1e6; before.start(px, px); x.start(px, px); assert.ok(x.rung >= before.rung && x.rung < RUNGS.length - 1);
});

test('a slow phone gets a softer picture, but never one too small to see who is who', () => {
  const b = START(true), a = START(false), slow = (p) => { let worse = 0; p.start(0.3, 0.9); for (let i = 0; i < 900; i++) if (p.frame(i % 9 ? 34 : 70, 3) === 'worse') worse++; return worse; }; const p = new Pace(b.room, b.last), q = new Pace(a.room, a.last); assert.ok(slow(p) > 0, 'and then it asks for a simpler one'); assert.equal(p.rung, b.last); assert.ok(b.last >= 2 && b.last < 5); slow(q); assert.equal(q.rung, RUNGS.length - 1, 'a computer still has every step');
  p.start(50, 50); assert.equal(p.rung, b.last); p.start(1, 1, 7); assert.equal(p.rung, b.last, 'whatever was kept from before');
});
