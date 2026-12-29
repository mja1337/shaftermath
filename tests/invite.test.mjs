import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHero } from '../src/game/hero.js';
import { reachable, isLocal } from '../src/net/address.js';
import { Link } from '../src/net/link.js';
import { VERSION } from '../src/net/pack.js';
import { unpack, kindOf } from '../src/core/code.js';

const SDP = 'v=0\r\na=candidate:1 1 udp 2113937151 abc-1.local 50000 typ host generation 0\r\na=end-of-candidates\r\na=setup:actpass\r\n', pcs = [];
/** A stand-in for the browser's own connection. The two ends are joined as soon as both have heard from each other. */
class Pc {
  constructor(o) { Object.assign(this, { o, iceGatheringState: 'complete', connectionState: 'new', ch: [] }); pcs.push(this); }
  createDataChannel(name) { const c = { name, readyState: 'connecting', bufferedAmount: 0, send: (s) => setTimeout(() => this.peer?.ch.find((x) => x.name === name).onmessage?.({ data: s })) }; this.ch.push(c); return c; }
  addEventListener() {} removeEventListener() {}
  async createOffer() { return { type: 'offer', sdp: SDP }; } async createAnswer() { return { type: 'answer', sdp: SDP }; }
  async setLocalDescription(d) { this.localDescription = d; }
  async setRemoteDescription(d) { this.remote = d; if (d.type === 'answer' && this.partner) { this.peer = this.partner; this.partner.peer = this; for (const p of [this, this.peer]) for (const c of p.ch) { c.readyState = 'open'; c.onopen?.(); } } }
  close() { this.connectionState = 'closed'; }
}
globalThis.RTCPeerConnection = Pc;
const { Invitation, readInvite, answer } = await import('../src/net/invite.js');
const info = { name: 'Ada', level: 5, players: 1, hardcore: false }, read = async (c, kind) => { assert.equal(kindOf(c), kind); return JSON.parse((await unpack(c)).json); };

test('a link there and a link back, and two browsers are connected, with nobody else asked for anything', async () => {
  const i = await new Invitation().open(), at = readInvite(await read(await i.code(info), 'join')); assert.equal(at.name, 'Ada'); assert.equal(at.players, 1);
  const a = await answer(at.by, createHero('Bix', 'psion')), d = await read(a.code, 'reply'); assert.equal(d.id, i.id); assert.deepEqual(Object.keys(d).sort(), ['id', 'sdp']); i.pc.partner = pcs.at(-1); assert.match(pcs.at(-1).remote.sdp, /^a=setup:active\r$/m, 'the friend only listens, or it gives up after three minutes'); assert.match(i.pc.localDescription.sdp, /^a=setup:actpass\r$/m);
  const inside = a.joined(), link = await i.accept(d); await new Promise((ok) => setTimeout(ok, 30)); const [hi] = link.drain(); assert.equal(hi[0], 'hi'); assert.equal(hi[1], VERSION); link.send([['welcome', { seat: 1 }]]); assert.deepEqual((await inside).welcome, { seat: 1 });
  for (const p of pcs) assert.deepEqual(p.o, { iceServers: [] }, 'no outside service'); await assert.rejects(i.accept(d), /used already/);
  for (const f of ['invite', 'address', 'lobby', 'link']) assert.doesNotMatch(readFileSync(new URL(`../src/net/${f}.js`, import.meta.url), 'utf8'), /stun:|turn:|https?:\/\/(?!localhost)/, f);
});
test('an invitation from another version, a damaged one and a hostile one are refused or made harmless', () => {
  const good = { v: VERSION, id: 'abc', info, sdp: SDP }; assert.ok(readInvite(good)); assert.throws(() => readInvite({ ...good, v: VERSION + 1 }), /another version/); for (const x of [null, 5, {}, { ...good, sdp: 'x' }, { ...good, sdp: 5 }, { ...good, sdp: `v=0${'x'.repeat(30000)}` }]) assert.throws(() => readInvite(x));
  const odd = readInvite({ ...good, info: { name: 'A'.repeat(99), level: '<b>', players: 99, hardcore: 'yes' } }); assert.equal(odd.name.length, 14); assert.equal(odd.level, 1); assert.equal(odd.players, 6); assert.equal(odd.hardcore, false); assert.equal(readInvite({ ...good, info: null }).name, 'Someone');
});
test('a typed address goes into the link only if it is one on a home or office network', async () => {
  for (const ip of ['192.168.1.20', '10.0.0.4', '172.16.0.9', '172.31.0.9', ' 192.168.0.2 ']) assert.ok(isLocal(ip), ip); for (const ip of ['', '8.8.8.8', '172.32.0.1', '192.168.1', '192.168.1.300', '10.0.0.1\r\na=x', 'example.org', null]) assert.equal(isLocal(ip), false, String(ip));
  const i = await new Invitation().open(), sdp = async (a) => (await read(await i.code(info, a), 'join')).sdp; assert.ok((await sdp(' 192.168.1.20 ')).includes(' 192.168.1.20 50000 typ host')); assert.equal(await sdp('8.8.8.8'), SDP); assert.equal(await sdp(''), SDP); assert.equal(reachable(SDP, []), SDP); i.close();
});
test('while a friend is waiting to be pasted in, a failed try is not the end, but it is once they were connected', async () => {
  const pc = new Pc({}), l = new Link(pc, false), is = (s) => { pc.connectionState = s; pc.onconnectionstatechange(); }; is('failed'); assert.equal(l.closed, false); pc.ch[0].onopen(); await l.open; is('failed'); assert.equal(l.closed, true);
  const now = new Link(new Pc({})); now.pc.connectionState = 'failed'; now.pc.onconnectionstatechange(); assert.equal(now.closed, true); const given = new Link(new Pc({}), false); given.close(); await assert.rejects(given.open, /Closed/);
});
test('three friends each get a link of their own, a reply finds its place, and whoever leaves makes room again', async () => {
  globalThis.matchMedia ||= () => ({ matches: false, addEventListener() {} }); globalThis.location ||= { origin: 'http://x', pathname: '/', href: 'http://x/' };
  const { UI } = await import('../src/ui/ui.js'), sent = [], open = new Set(); let n = 0; const link = () => ({ closed: false }), team = new Map(), nap = () => new Promise((ok) => setTimeout(ok, 5));
  const ui = Object.assign(Object.create(UI.prototype), { G: { party: { team } }, screen: 'friends', invite: { slots: [{ n: 1 }, { n: 2 }, { n: 3 }] }, problem: '', toast: (t) => sent.push(t) });
  let fail = false; ui.hooks = { invite: async () => { const i = { id: `i${++n}` }; open.add(i.id); return i; }, sealed: async (i, address) => `#join=${i.id}${address || ''}`, waiting: (id) => open.has(id), letIn: async (d) => { open.delete(d.id); if (fail) throw new Error('No luck'); return link(); }, handOver: async () => 'taken' };
  const seat = (k) => ui.invite.slots[k - 1], comes = async (k, name) => { await ui.answered(JSON.stringify({ id: seat(k).i.id })); const a = { hero: { name }, link: seat(k).link, seat: k }; team.set(k, a); ui.fill(); return a; };
  ui.fill(); ui.fill(); await nap(); assert.equal(n, 3, 'one each, however often the screen is drawn'); assert.equal(new Set(ui.invite.slots.map((s) => s.url)).size, 3);
  const bix = await comes(2, 'Bix'); assert.equal(seat(2).who, bix); assert.ok(seat(1).i && seat(3).i, 'the other two links still stand'); await ui.answered(JSON.stringify({ id: 'i2' })); assert.match(ui.problem, /used already/);
  await comes(3, 'Cy'); await comes(1, 'Dee'); ui.fill(); await nap(); assert.equal(n, 3, 'nobody else can come'); assert.ok(ui.invite.slots.every((s) => s.who));
  team.delete(2); ui.fill(); await nap(); assert.equal(n, 4); assert.ok(seat(2).url && !seat(2).who); fail = true; await ui.answered(JSON.stringify({ id: seat(2).i.id })); assert.match(ui.problem, /friend 2/); assert.ok(ui.invite.help); ui.fill(); await nap(); assert.equal(seat(2).i.id, 'i5', 'a try that failed gets a new link');
  const tab = Object.assign(Object.create(UI.prototype), { G: null, screen: 'title', hooks: ui.hooks }); await tab.answered('{"id":"i5"}', 'http://x/#reply=abc'); assert.equal(tab.screen, 'passed'); assert.equal(tab.passed.said, 'taken'); assert.match(tab.passed.url, /#reply=abc$/);
});
test('once the camera is on there is a new code with an address anyone can read, and the first one still works', async () => {
  const { UI } = await import('../src/ui/ui.js'), open = new Set(), nap = () => new Promise((ok) => setTimeout(ok, 5)); let n = 0; const ui = Object.assign(Object.create(UI.prototype), { G: { party: { team: new Map() } }, screen: 'friends', invite: { slots: [{ n: 1 }, { n: 2 }] }, problem: '', eye: null, toast() {} });
  ui.hooks = { invite: async () => { const i = { id: `i${++n}` }; open.add(i.id); return i; }, sealed: async (i) => `#join=${i.id}`, waiting: (id) => open.has(id), letIn: async (d) => { open.delete(d.id); return { closed: false }; } };
  ui.fill(); await nap(); const [a, b] = ui.invite.slots, first = a.i.id; b.sent = true; ui.eye = { state: 'asking' }; ui.fill(); await nap(); assert.equal(n, 2, 'not before it is on'); ui.eye.state = 'on'; ui.fill(); assert.match(a.url, new RegExp(first), 'the old one stays up until the new one is there'); await nap(); ui.fill(); await nap();
  assert.equal(n, 3, 'once, and not for a link that has been sent'); assert.notEqual(a.i.id, first); assert.match(a.url, new RegExp(a.i.id)); await ui.answered(JSON.stringify({ id: first })); assert.ok(a.link); assert.equal(a.i, null); await ui.answered(JSON.stringify({ id: 'i3' })); assert.match(ui.problem, /used already/);
});
test('an invitation from another version stays on the screen, with a way to try again, and a full game does not send you for another link', async () => {
  const { UI } = await import('../src/ui/ui.js'), T = await import('../src/ui/title.js'), i = await new Invitation().open(), ui = Object.assign(Object.create(UI.prototype), { G: null, screen: 'title', problem: '', eye: null, input: { device: 'mouse' }, hooks: { ready() {} } });
  const { pack } = await import('../src/core/code.js'); await ui.arrive(await pack('join', { v: VERSION + 1, id: i.id, info, sdp: SDP })); assert.equal(ui.screen, 'joinin'); assert.match(ui.problem, /close the game, open it again/); assert.match(T.joinInScreen(ui), /class="problem"/);
  for (const [why, more] of [['That game is full. 6 can play.', false], ['The host did not answer', true]]) { ui.joining = { name: 'Ada', level: 5, players: 1, hardcore: false, by: {} }; ui.hooks.answer = async () => { throw new Error(why); }; ui.connect('x'); await new Promise((ok) => setTimeout(ok, 5)); assert.equal(ui.screen, 'join'); assert.equal(/scan the code that is on Ada’s screen/.test(ui.problem), more, ui.problem); assert.match(T.joinScreen(ui), /data-act="joinin"/); } i.close();
});
test('an invitation can be pasted under Join a friend, and anything else says what is wrong with it', async () => {
  const { UI } = await import('../src/ui/ui.js'), i = await new Invitation().open(), ui = Object.assign(Object.create(UI.prototype), { G: null, screen: 'joinin', problem: '' }); const code = await i.code(info);
  await ui.arrive('see you at eight, bring crisps'); assert.equal(ui.screen, 'joinin'); assert.match(ui.problem, /no game link/); await ui.arrive(code.slice(0, code.length - 40)); assert.match(ui.problem, /Copy all of it/);
  await ui.arrive(`Join me! http://x/${code} `); assert.equal(ui.screen, 'join'); assert.equal(ui.joining.name, 'Ada'); assert.equal(ui.problem, ''); i.close();
});
