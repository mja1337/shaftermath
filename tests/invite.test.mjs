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
  const odd = readInvite({ ...good, info: { name: 'A'.repeat(99), level: '<b>', players: 99, hardcore: 'yes' } }); assert.equal(odd.name.length, 14); assert.equal(odd.level, 1); assert.equal(odd.players, 4); assert.equal(odd.hardcore, false); assert.equal(readInvite({ ...good, info: null }).name, 'Someone');
});
test('a typed address goes into the link only if it is one on a home or office network', async () => {
  for (const ip of ['192.168.1.20', '10.0.0.4', '172.16.0.9', '172.31.0.9', ' 192.168.0.2 ']) assert.ok(isLocal(ip), ip); for (const ip of ['', '8.8.8.8', '172.32.0.1', '192.168.1', '192.168.1.300', '10.0.0.1\r\na=x', 'example.org', null]) assert.equal(isLocal(ip), false, String(ip));
  const i = await new Invitation().open(), sdp = async (a) => (await read(await i.code(info, a), 'join')).sdp; assert.ok((await sdp(' 192.168.1.20 ')).includes(' 192.168.1.20 50000 typ host')); assert.equal(await sdp('8.8.8.8'), SDP); assert.equal(await sdp(''), SDP); assert.equal(reachable(SDP, []), SDP); i.close();
});
test('while a friend is waiting to be pasted in, a failed try is not the end, but it is once they were connected', async () => {
  const pc = new Pc({}), l = new Link(pc, false), is = (s) => { pc.connectionState = s; pc.onconnectionstatechange(); }; is('failed'); assert.equal(l.closed, false); pc.ch[0].onopen(); await l.open; is('failed'); assert.equal(l.closed, true);
  const now = new Link(new Pc({})); now.pc.connectionState = 'failed'; now.pc.onconnectionstatechange(); assert.equal(now.closed, true); const given = new Link(new Pc({}), false); given.close(); await assert.rejects(given.open, /Closed/);
});
