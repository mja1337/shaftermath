import test from 'node:test';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { createHero } from '../src/game/hero.js';
import { rollItem, makeChip } from '../src/game/items.js';
import { autoPlace } from '../src/game/grid.js';
import { sound } from '../src/game/check.js';
import { pack, unpack, kindOf, page } from '../src/core/code.js';
import { device, forgets, due, backedUp, ago, lastBackup, playing, cutOff, awake } from '../src/core/keep.js';
import { homeless, homeScreen, joinSteps, elsewhere, turned, thing } from '../src/ui/iphone.js';

const browser = () => { const m = new Map(); globalThis.localStorage = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => m.delete(k) }; return m; };
let n = 0; const load = () => import(`../src/core/save.js?keep${++n}`);
const kitted = (cls = 'marine', level = 30) => { const h = createHero('Vera', cls); Object.assign(h, { level, savedAt: 1000, credits: 5 }); for (const type of ['helm', 'chest', 'boots']) h.equip[type] = rollItem({ ilvl: 40, type, rarity: 'rare' }); for (let i = 0; i < 200; i++) autoPlace(h.inv, i % 4 ? rollItem({ ilvl: 45, type: 'implant', rarity: ['rare', 'unique', 'set', 'magic'][i % 4] }) : makeChip('VEX')); return h; };
const UA = { iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', iphoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0 Mobile/15E148 Safari/604.1', macSafari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15', chrome: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36', android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' };
const on = (ua, more = {}) => device({ navigator: { userAgent: UA[ua], maxTouchPoints: 0, ...more }, matchMedia: () => ({ matches: false }) });

test('a character goes into a link and comes out the same, with a full bag, and the link is short enough for a message', async () => {
  for (const cls of ['marine', 'psion', 'engineer']) {
    browser(); const S = await load(), h = kitted(cls), code = await pack('hero', S.forLink(h)), url = page({ hostname: 'mja1337.github.io', origin: 'https://mja1337.github.io', pathname: '/shaftermath/', protocol: 'https:' }) + code;
    assert.ok(h.inv.items.length > 20); assert.ok(url.length < 6000, `${url.length} characters`); assert.equal(kindOf(url), 'hero');
    const { kind, json } = await unpack(`Here you go: ${url}`); assert.equal(kind, 'hero'); assert.deepEqual(S.fromLink(json), JSON.parse(JSON.stringify(h)));
  }
});
test('a link survives being broken into lines, and one that is cut short says so', async () => {
  browser(); const S = await load(), code = await pack('hero', S.forLink(kitted())); assert.ok((await unpack(code.replace(/(.{70})/g, '$1\n'))).json);
  await assert.rejects(unpack(code.slice(0, code.length / 2)), /missing/); await assert.rejects(unpack('hello'), /no game link/);
  const bomb = await pack('hero', { a: 'x'.repeat(5e6) }); assert.ok(bomb.length < 10000); await assert.rejects(unpack(bomb));
});
test('a link from a copy of the game on somebody’s own computer opens the public page', () => {
  const at = (hostname, protocol = 'http:') => page({ hostname, protocol, origin: `${protocol}//${hostname}`, pathname: '/x/' }); for (const h of ['localhost', '127.0.0.1', '192.168.1.20', '10.0.0.4', '172.20.1.1']) assert.equal(at(h), 'https://mja1337.github.io/shaftermath/'); assert.equal(at('example.org', 'https:'), 'https://example.org/x/');
});
test('the copy played last wins, whichever way a character travels', async () => {
  browser(); const S = await load(), h = kitted(), later = { ...structuredClone(h), level: 31, savedAt: 2000 }; assert.equal(S.against(h), 'new'); assert.ok(S.takeIn(h)); assert.equal(S.against(h), 'older'); assert.equal(S.takeIn(h), false);
  assert.equal(S.against(later), 'newer'); assert.ok(S.takeIn(later)); assert.equal(S.loadHeroes()[0].level, 31); assert.equal(S.takeIn(h), false); assert.equal(S.loadHeroes().length, 1); assert.equal(S.loadHeroes()[0].savedAt, 2000, 'arriving is not playing');
});
test('nothing that arrives can put its own text on the page, stop the title screen or bring in things the game does not have', async () => {
  const good = kitted(); assert.ok(sound(good)); assert.ok(sound({ ...good, name: '<b>& "me"' }), 'a name is made safe where it is shown');
  const bad = { markup: (h) => { h.id = 'a"onfocus="x'; }, tags: (h) => { h.equip.helm.name = '<img src=x>'; }, deep: (h) => { h.news = [{ k: 'x', name: '<script>' }]; }, level: (h) => { h.level = '9'; }, high: (h) => { h.level = 400; }, endless: (h) => { h.credits = Infinity; }, cls: (h) => { h.cls = 'constructor'; }, base: (h) => { h.equip.weapon.base = 'nuke9'; }, chip: (h) => { h.inv.items.find((e) => e.it.chip).it.chip = 'Nope'; }, rarity: (h) => { h.equip.helm.rarity = 'toString'; }, skill: (h) => { h.skills.fly = 1; }, bag: (h) => { h.inv = { items: 5 }; }, run: (h) => { delete h.run; }, id: (h) => { h.id = '__proto__x!'; }, body: (h) => { h.run.corpses = [{ items: { weapon: { base: 'x' } } }]; } };
  for (const [k, f] of Object.entries(bad)) { const h = structuredClone(good); f(h); assert.equal(sound(h), false, k); } for (const x of [null, 5, 'x', [], {}]) assert.equal(sound(x), false);
  browser(); const S = await load(), evil = structuredClone(good); evil.cls = 'x'; assert.equal(S.importSave(JSON.stringify({ game: 'shaftermath', v: 1, heroes: { a: evil, b: good } })), 1); assert.equal(S.loadHeroes().length, 1); assert.throws(() => S.fromLink(JSON.stringify(S.forLink(evil))));
  assert.throws(() => S.importSave('null')); assert.throws(() => S.fromLink('null'));
});
test('Safari and every browser on an iPhone forget, unless the game is on the Home Screen', () => {
  assert.ok(forgets(on('iphone'))); assert.ok(forgets(on('iphoneChrome'))); assert.ok(forgets(on('macSafari'))); assert.ok(forgets(on('macSafari', { maxTouchPoints: 5 })), 'an iPad calls itself a Mac'); assert.ok(on('macSafari', { maxTouchPoints: 5 }).ios);
  for (const u of ['chrome', 'android']) assert.equal(forgets(on(u)), false, u); assert.equal(forgets(on('iphone', { standalone: true })), false);
});
test('a reminder comes when there is a good deal to lose, sooner where saves are forgotten, and stops after a backup', () => {
  browser(); const h = { id: 'a', level: 3, dead: false }, far = { id: 'b', level: 12, dead: false }; assert.equal(due([h], true), null); h.level = 4; assert.equal(due([h], true), h); assert.equal(due([h], false), null); assert.equal(due([h, far], false), far); assert.equal(due([{ ...far, dead: true }], true), null);
  assert.equal(lastBackup(), 0); backedUp([h, far], 777); assert.equal(lastBackup(), 777); assert.equal(due([h, far], true), null); far.level = 15; assert.equal(due([h, far], true), far); assert.equal(due([h, far], false), null);
  const noon = new Date(2026, 11, 27, 12).getTime(); assert.equal(ago(noon, noon), 'today'); assert.equal(ago(noon - 13 * 36e5, noon), 'yesterday'); assert.equal(ago(noon - 12 * 864e5, noon), '12 days ago');
});
test('a game the phone closed by itself is mentioned once, and one that was left in the usual way is not', () => {
  browser(); assert.equal(cutOff(), null); playing({ mins: 12.4, floor: 3, on: 'auto, medium now', team: 2 }); assert.deepEqual(cutOff(), { mins: 12, floor: 3, on: 'auto, medium now', team: 2, host: '', id: '', at: 0 }); assert.equal(cutOff(), null, 'once');
  playing({ mins: 1, floor: 1 }); playing(null); assert.equal(cutOff(), null); for (const odd of ['{', '5', 'null', '"x"']) { localStorage.setItem('shaftermath.open', odd); assert.equal(cutOff(), null, odd); }
});
test('an older iPhone gets the phone layout written out in full, and nothing in it needs a newer one', async () => {
  const { flat, oldSheet } = await import('../src/ui/iphone.js'), tidy = (s) => s.replace(/\s+/g, ' ').trim();
  assert.equal(tidy(flat('/* x { */ #a { top: 1px; } body.t { left: 0; .b, &.c .d:is(.e, .f) { top: 2px; i { top: 3px; } } @media (x) { .g { top: 4px } } .h::after { content: "};"; } } @keyframes k { from { top: 0; } }')), tidy('#a { top: 1px; } body.t { left: 0; } body.t .b, body.t.c .d:is(.e, .f) { top: 2px; } :is(body.t .b, body.t.c .d:is(.e, .f)) i { top: 3px; } @media (x) { body.t .g { top: 4px; } } body.t .h::after { content: "};"; } @keyframes k { from { top: 0; } }'));
  const css = await readFile(new URL('../css/touch.css', import.meta.url), 'utf8'), all = flat(css); assert.ok(!all.includes('&')); assert.ok(all.split('\n').length > 250); for (const l of all.split('\n').filter((l) => / \{ /.test(l))) assert.match(l, /^(@|:root|#thumbs, #aim, #turn, \.verb|:is\(body|body\[data-device="touch"\])/, l.slice(0, 90));
  const bare = [...css.replace(/\/\*[^]*?\*\//g, '').matchAll(/[{};]\s*([a-z][a-z0-9-]*[^{};]*)\{/g)].map((m) => m[1].trim()).filter((s) => !/^(body\[|from$|to$)/.test(s)); assert.deepEqual(bare, [], 'these need an & in front, or Safari 16.5 to 17.1 skips them');
  let asked = 0; const w = (yes) => ({ CSS: { supports: () => yes }, fetch: async () => { asked++; return { ok: true, text: async () => 'b { .c { top: 0; } }' }; }, document: { querySelector: () => link, createElement: () => ({}) } }), got = [], link = { href: 'x/touch.css', after: (s) => got.push(s.textContent), remove: () => got.push('gone') };
  assert.equal(await oldSheet(w(true)), false); assert.equal(asked, 0); assert.equal(await oldSheet(w(false)), true); assert.equal(tidy(got[0]), 'b .c { top: 0; }'); assert.equal(got[1], 'gone');
});
test('a phone stays on while others are waiting for it, and may sleep again afterwards', async () => {
  let on = 0, asked = 0; const lamp = () => ({ released: false, release: async function () { this.released = true; on--; } }), nav = { wakeLock: { request: async () => { asked++; on++; return lamp(); } } };
  await awake(true, nav); await awake(true, nav); assert.equal(asked, 1); assert.equal(on, 1); await awake(false, nav); assert.equal(on, 0); await awake(false, nav); await awake(true, {}); await awake(true, { wakeLock: { request: async () => { throw new Error('no'); } } }); await awake(true, nav); assert.equal(on, 1, 'it asks again after a no'); await awake(false, nav);
});
test('only an iPhone or iPad gets the Home Screen steps, and only until the game is started from there', () => {
  const phone = on('iphone'), home = { ...phone, app: true }, mac = on('macSafari'), ui = { joining: { by: {}, name: '<Ada>' } }, bare = { joining: null };
  assert.ok(homeless(phone)); assert.ok(!homeless(home)); assert.ok(!homeless(mac)); assert.equal(elsewhere(home), ''); assert.match(elsewhere(phone), /copyinvite/); assert.equal(joinSteps(mac), '');
  assert.match(joinSteps(home, 'iPhone'), /Do not tap it/); assert.doesNotMatch(joinSteps(phone, 'iPhone'), /Do not tap it/); assert.match(homeScreen(true, 'iPad'), /Add to Home Screen/); assert.match(homeScreen(true), /Saves/); assert.doesNotMatch(homeScreen(false), /Saves/);
  assert.match(turned(bare, phone, 'iPhone'), /Safari/); assert.doesNotMatch(turned(bare, home, 'iPhone'), /Safari/); assert.match(turned(ui, phone, 'iPhone'), /copyinvite/); assert.doesNotMatch(turned(ui, phone, 'iPhone'), /<Ada>/); assert.doesNotMatch(turned(ui, home, 'iPhone'), /copyinvite/); assert.match(turned(bare, mac), /Auto-rotate/); assert.doesNotMatch(turned(bare, mac) + turned(ui, mac), /Safari|copyinvite|<Ada>/); assert.match(turned(ui, mac), /&lt;Ada&gt; has invited you/);
  assert.equal(thing({ navigator: { userAgent: UA.iphone } }), 'iPhone'); assert.equal(thing({ navigator: { userAgent: UA.macSafari } }), 'iPad');
});
