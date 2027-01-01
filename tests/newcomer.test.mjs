// The first ten minutes: picking things up, putting them on, and being told what you need when you need it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/world.js';
import { goals } from '../src/game/goals.js';
import { createHero, placeFor, dull, equipItem, respec } from '../src/game/hero.js';
import { hurtPlayer } from '../src/game/combat.js';
import { makeMonster } from '../src/game/monsters.js';
import { rollItem, makeChip } from '../src/game/items.js';
import { BASES, SLOTS } from '../src/data/bases.js';
import { SKILLS } from '../src/data/classes.js';
import { CHIPS } from '../src/data/named.js';
import { Controls } from '../src/ui/controls.js';
import { HINTS, HINT, nextHint, calm } from '../src/ui/hints.js';
import { Host, Guest } from '../src/net/party.js';
import { pair } from '../src/net/link.js';
import * as K from '../src/net/pack.js';

const stub = () => { const said = []; return { said, banner() {}, message: (t) => said.push(t), rumble() {}, changed() {}, openPanel() {}, save() {}, died() {}, revived() {} }; };
const idle = (G) => ({ move: null, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } });
const run = (all, s) => { for (let t = 0; t < s; t += 1 / 30) for (const G of all) G.update(1 / 30, idle(G)); };
const start = (cls = 'marine', floor = 1) => { const G = new Game(createHero('New', cls), stub()); if (floor) G.enter(floor); G.level.mons = []; G.p.safe = 1e9; G.level.seen.fill(1); return G; };
const plain = (type, n = 1) => { const it = rollItem({ ilvl: 1, rarity: 'normal', type }); Object.assign(it, { base: type + n, sockets: 0, known: true }); if (BASES[it.base].armour) it.armour = BASES[it.base].armour[0]; if (BASES[it.base].dmg) it.dmg = [...BASES[it.base].dmg]; return it; };
const put = (G, it, dx = 0.4, dy = 0) => { G.scatter([{ kind: 'item', it }], G.p.x + dx, G.p.y + dy); const g = G.level.items.at(-1); g.t = 1; return g; };

test('new gear goes straight on if its place is empty, and nothing you wear is moved for it', () => {
  const G = start(), hat = plain('helm'), spare = plain('helm'), vest = G.hero.equip.chest;
  assert.ok(G.pickUp(put(G, hat))); assert.equal(G.hero.equip.helm, hat); assert.equal(G.hero.inv.items.length, 0); assert.ok(G.wore); assert.ok(G.ui.said.some((s) => /Now wearing/.test(s)));
  assert.ok(G.pickUp(put(G, spare))); assert.equal(G.hero.equip.helm, hat); assert.equal(G.hero.inv.items.length, 1); G.pickUp(put(G, plain('chest'))); assert.equal(G.hero.equip.chest, vest);
  for (const n of ['module1', 'module2']) { G.pickUp(put(G, plain('module'))); assert.ok(G.hero.equip[n]); }
});

test('what you do not know yet, cannot use or have no hand free for goes in the bag', () => {
  const G = start('marine'), put1 = (it) => { const n = G.hero.inv.items.length; assert.ok(G.pickUp(put(G, it))); assert.equal(G.hero.inv.items.length, n + 1); };
  const magic = rollItem({ ilvl: 3, rarity: 'magic', type: 'boots' }); assert.equal(magic.known, false); put1(magic); assert.equal(G.hero.equip.boots, null); put1(makeChip(CHIPS[0].id));
  const top = plain('belt', 4); if (placeFor(createHero('Low', 'psion'), G.S, top)) assert.fail('a level 1 character cannot wear the best belt'); put1(top);
  G.hero.inv.items.length = 0; const gun = plain('rifle'); G.hero.attrs.might = G.hero.attrs.reflex = 90; G.refresh(); assert.ok(equipItem(G.hero, G.S, gun).ok); G.refresh(); put1(plain('shield')); assert.equal(G.hero.equip.offhand, null); assert.equal(G.hero.equip.weapon, gun);
  G.hero.equip.weapon = null; G.hero.equip.offhand = plain('shield'); G.refresh(); assert.equal(placeFor(G.hero, G.S, plain('rifle')), null, 'both hands are needed'); assert.equal(placeFor(G.hero, G.S, plain('pistol')), 'weapon');
});

test('a full bag does not stop you putting something on', () => {
  const G = start(); while (G.pickUp(put(G, rollItem({ ilvl: 3, rarity: 'magic', type: 'helm' })))); assert.ok(G.full); const n = G.hero.inv.items.length, boots = plain('boots'); assert.ok(G.pickUp(put(G, boots))); assert.equal(G.hero.equip.boots, boots); assert.equal(G.hero.inv.items.length, n);
});

test('while your gear is on a body, its places are kept for it', () => {
  const G = start(), vest = G.hero.equip.chest; G.p.safe = 0; hurtPlayer(G, { phys: 1e6 }, makeMonster('miner', 1, G.p.x + 1, G.p.y)); assert.ok(G.p.dead); G.respawn(); assert.equal(G.bodies.length, 1); G.enter(1); G.level.mons = [];
  G.pickUp(put(G, plain('chest'))); assert.equal(G.hero.equip.chest, null); assert.equal(G.hero.inv.items.length, 1);
  { const say = (Q) => goals(Q).find((e) => e.k === 'body')?.say, again = new Game(JSON.parse(JSON.stringify(G.hero)), G.ui); assert.match(say(G), /on this floor/, 'the list says where it is'); assert.match(say(again), /^Your body is next to the Mine Lift/); again.enter(1); assert.match(say(again), /in town, next to/); again.enter(0); again.recover(again.level.objs.find((o) => o.type === 'corpse')); assert.equal(say(again), undefined); assert.ok(again.hero.equip.chest); }
  const body = G.level.objs.find((o) => o.type === 'corpse'); G.recover(body); assert.equal(G.hero.equip.chest.uid, vest.uid); assert.equal(G.bodies.length, 0); G.pickUp(put(G, plain('gloves'))); assert.ok(G.hero.equip.gloves);
});

test('in co-op, a friend can throw you something and you catch it wearing it, once', () => {
  const H = new Game(createHero('Host', 'marine'), stub()); H.party = new Host(H); const hero = createHero('Friend', 'psion'), [a, b] = pair(); H.party.knock(a); b.send([['hi', K.VERSION, K.packLook(hero)]]); H.update(1 / 30, idle(H)); const G = new Game(hero, stub(), (g) => new Guest(g, b, b.drain().find((m) => m[0] === 'welcome')[1])); run([H, G], 0.3);
  const hat = plain('helm', 2); G.hero.attrs.might = G.hero.attrs.reflex = 60; G.hero.level = 20; G.refresh(); H.dropItem(hat); run([H, G], 0.3); const seen = G.level.items.find((g) => g.sid); assert.ok(seen);
  while (G.pickUp(put(G, makeChip(CHIPS[0].id)))); const n = G.hero.inv.items.length; // not even one place left in the bag
  G.pickUp(seen); run([H, G], 0.5); assert.equal(G.hero.equip.helm?.base, 'helm2'); assert.equal(G.hero.inv.items.length, n); assert.equal(H.hero.equip.helm, null); assert.ok(![...H.level.items, ...G.level.items].some((g) => g.sid));
});

const page = { zoom: 1, labels: [], toPage: (x, y, z = 0) => ({ x: (x - y) * 32, y: (x + y) * 16 - z }), toWorld: (x, y) => ({ x: x / 64 + y / 32, y: y / 32 - x / 64 }) };
const mouse = (at) => ({ device: 'mouse', keys: new Set(), hits: new Set(), pad: { on: false, held: [], hit: [], l: {}, r: {} }, mouse: { ...at, left: true, leftHit: true, right: false, shift: false }, walk: () => null, touch() {} });
const tag = (g) => { const q = page.toPage(g.x, g.y); return { g, x: q.x, y: q.y - 40, w: 60, h: 19 }; };

test('clicking the thing on the floor picks it up, the same as clicking its name', () => {
  const G = start(), g = put(G, plain('helm'), 3, 0.5), at = page.toPage(g.x, g.y), look = { ...page, labels: [tag(g)] };
  for (const [name, q, hit] of [['its name', { x: at.x, y: at.y - 40 }, true], ['the thing', at, true], ['its edge', { x: at.x + 15, y: at.y + 5 }, true], ['bare floor', { x: at.x + 60, y: at.y + 30 }, false]]) { const c = new Controls(mouse(q), look), ctl = c.read(G, 1 / 30, false); assert.equal(ctl.order.type, hit ? 'pick' : 'move', name); if (hit) assert.equal(ctl.order.g, g); }
});

test('a monster standing on loot is what you hit, and with the keys far loot never eats a shot', () => {
  const G = start(); G.level.objs = []; const g = put(G, plain('helm'), 4, 0), at = page.toPage(g.x, g.y), look = { ...page, labels: [tag(g)] }, c = new Controls(mouse(at), look); c.byKeys = true; assert.equal(c.hover(G), null); assert.equal((g.x = G.p.x + 1, c.input.mouse = { ...c.input.mouse, ...page.toPage(g.x, g.y) }, c.hover(G)), g);
  const m = makeMonster('miner', 1, g.x, g.y); m.state = 'chase'; G.level.mons.push(m); const q = page.toPage(m.x, m.y, 10); Object.assign(c.input.mouse, q); assert.equal(c.hover(G), m);
});

test('gear you have no use for is dim and comes last, but sockets, upgrades and empty places never are', () => {
  const G = start(), h = G.hero; assert.equal(dull(h, G.S, plain('helm')), false); assert.equal(dull(h, G.S, plain('chest')), true); const holes = plain('chest'); holes.sockets = 2; assert.equal(dull(h, G.S, holes), false); const thick = plain('chest'); thick.armour = h.equip.chest.armour + 20; assert.equal(dull(h, G.S, thick), false);
  assert.equal(dull(h, G.S, plain('pistol')), false, 'a Marine has another hand for it'); h.equip.offhand = plain('shield'); G.refresh(); assert.equal(dull(h, G.S, plain('pistol')), true); const hot = plain('pistol'); hot.dmg = [20, 40]; assert.equal(dull(h, G.S, hot), false); assert.equal(dull(h, G.S, rollItem({ ilvl: 3, rarity: 'magic', type: 'chest' })), false); assert.equal(dull(h, G.S, makeChip(CHIPS[0].id)), false);
  G.level.objs = []; const junk = put(G, plain('chest'), 0.2), good = put(G, rollItem({ ilvl: 3, rarity: 'rare', type: 'chest' }), 1.1); assert.equal(new Controls({}, page).near(G), good); good.gone = true; G.level.items = [junk]; assert.equal(new Controls({}, page).near(G), junk);
});

test('an Engineer starts with a turret as well as a drone, and nobody loses a point over it', () => {
  for (const [cls, n] of [['marine', 1], ['psion', 1], ['engineer', 2]]) { const h = createHero('A', cls), ids = Object.keys(h.skills); assert.equal(ids.length, n); assert.equal(h.skillPoints, 0); assert.ok(ids.every((id) => h.slots.includes(id) && SKILLS[id].cls === cls)); respec(h); assert.equal(h.skillPoints, n); }
});

const ui = (o) => ({ still: 0, here: 0, ...o }), ids = (G, told = {}, u = ui(), quiet = true) => nextHint(G, u, told, quiet)?.id;
test('hints come one at a time, when they are needed, and only once', () => {
  const G = start(), told = {}; G.level.objs = []; assert.equal(ids(G, told, ui({ still: 1 })), undefined, 'somebody who is moving needs no help'); // a shrine near the way in has a hint of its own assert.equal(ids(G, told, ui({ still: 6 })), 'move'); told.move = true; assert.equal(ids(G, told, ui({ still: 6 })), undefined);
  const g = put(G, rollItem({ ilvl: 3, rarity: 'magic', type: 'boots' }), 2); assert.equal(ids(G, told), 'loot'); G.pickUp(g); G.level.items = [put(G, plain('chest'), 1)]; assert.equal(ids(G, told), 'scan', 'somebody who has picked something up knows how'); G.level.items = []; told.loot = true; told.scan = true;
  G.hero.level = 2; G.hero.attrPoints = 5; assert.equal(ids(G, told), 'points'); told.points = true; G.full = true; assert.equal(ids(G, told, ui(), false), 'full', 'even while it keeps saying there is no room'); G.full = false; assert.equal(ids(G, told), 'saved'); G.hero.attrPoints = 0; assert.equal(ids(G, told), undefined);
  G.full = true; assert.equal(ids(G, told), 'full'); told.full = true; G.wore = true; assert.equal(ids(G, told, ui(), false), undefined, 'not on top of something else'); assert.equal(ids(G, told), 'wear');
});

test('nobody has to read in a fight, except how to stay alive', () => {
  const G = start(), m = makeMonster('miner', 1, G.p.x + 3, G.p.y); m.state = 'chase'; G.level.mons.push(m); assert.equal(calm(G), false); assert.equal(ids(G, {}, ui({ still: 9 }), false), 'fight'); const told = { fight: true }; put(G, plain('helm'), 1); assert.equal(ids(G, told), undefined);
  G.p.life = G.S.maxLife * 0.3; assert.equal(ids(G, told, ui(), false), 'heal'); told.heal = true; assert.equal(ids(G, told, ui(), false), undefined); G.hero.stims = 0; assert.equal(ids(G, told, ui(), false), 'retreat'); G.p.dead = true; assert.equal(ids(G, told), undefined);
});

test('people who know the game are left alone', () => {
  const G = start(); G.hero.level = 20; G.p.life = 1; G.full = G.wore = true; put(G, plain('helm'), 1); assert.equal(ids(G, {}, ui({ still: 99 })), undefined);
});

test('every hint makes sense with keys and with a controller, and names keys that exist', () => {
  const G = start(); assert.equal(new Set(HINTS.map((h) => h.id)).size, HINTS.length); assert.ok(HINT.gap > HINT.show);
  for (const h of HINTS) for (const pad of [false, true]) { const s = h.say(G, pad); assert.ok(s.length > 20 && s.length < 175, `${h.id} ${s.length}`); assert.ok(!/undefined|NaN/.test(s)); for (const [, k] of s.matchAll(/\[(.+?)\]/g)) assert.ok((pad ? ['A', 'X', 'LB', 'View', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right'] : ['V', 'Enter', 'Q', 'T', 'F', 'I', 'C', 'K', 'X', 'L', 'W', 'A', 'S', 'D', 'Space', 'Shift', 'Esc']).includes(k), `${h.id}: ${k}`); }
  assert.ok(SLOTS.length === 10);
});
