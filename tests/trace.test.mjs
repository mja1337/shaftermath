// The log of an attempt to connect: what it says on the screen for each way it can go, and what it leaves out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Trace, traces, report, here } from '../src/net/trace.js';
import { insist } from '../src/net/invite.js';

const NAME = '01234567-89ab-4cde-8f01-23456789abcd.local', sdp = (...at) => `v=0\r\n${at.map((a, i) => `a=candidate:${i + 1} 1 udp ${2000 - i} ${a} 50000 typ host\r\n`).join('')}`;
/** A made-up connection, and a clock that is turned by hand. */
function set(role, name, theirs, ours = ['192.168.1.20']) {
  const pc = { iceGatheringState: 'complete', iceConnectionState: 'new', connectionState: 'new', localDescription: { sdp: sdp(...ours) }, remoteDescription: null, stats: [], addEventListener() {}, getStats: async () => pc.stats }, t = new Trace(role, name); let now = 1e6; t.clock = () => now; t.began = now; t.watch(pc);
  if (theirs) { pc.remoteDescription = { sdp: sdp(...theirs) }; t.heed(); } const go = async (s, more = {}) => { for (let i = 0; i < s; i++) { now += 1000; Object.assign(pc, more); await t.poll(); } }; t.stop(); return { pc, t, go };
}
const tries = (sent, heard, asked, state = 'in-progress') => [{ type: 'candidate-pair', id: 'p', state, requestsSent: sent, responsesReceived: heard, requestsReceived: asked }];

test('while nothing is wrong it says what it is waiting for, and gives no advice', async () => {
  const { t, go, pc } = set('friend', 'Ada', ['192.168.1.5']); assert.equal(t.said, 'Looking for Ada’s device'); assert.equal(t.state, 'wait'); assert.deepEqual(t.tips, []);
  await go(2, { stats: tries(3, 3, 0, 'succeeded'), iceConnectionState: 'connected' }); assert.equal(t.said, 'Ada’s device answers. Waiting for Ada to scan your code or open your link'); assert.equal(t.state, 'good'); assert.deepEqual(t.tips, []);
  await go(200); assert.equal(t.state, 'good'); pc.stats = [...pc.stats, { type: 'transport', dtlsState: 'connected' }]; await go(1); assert.equal(t.said, 'Ada’s device answers. Connecting'); t.end(true, 'Let in'); assert.equal(t.said, 'Connected to Ada’s device'); assert.equal(t.state, 'good');
});
test('a host hears a friend knock before their code has been read', async () => {
  const { t, go } = set('host', '', null); assert.equal(t.said, 'Waiting for a reply from your friend'); await go(1, { stats: tries(0, 0, 4) }); assert.equal(t.said, 'Your friend’s device can reach this one. Now it needs the code from their screen'); assert.equal(t.state, 'good');
});
test('every way of failing has a sentence and steps of its own', async () => {
  const fails = {}; for (const [k, role, theirs, more, s] of [['hidden', 'friend', [NAME], {}, 8], ['blocked', 'friend', ['192.168.1.5'], { stats: tries(90, 0, 0) }, 12], ['stopped', 'host', ['192.168.1.5'], { stats: tries(90, 0, 0) }, 12], ['left', 'host', ['192.168.1.5'], { stats: tries(90, 0, 30) }, 12], ['dumb', 'host', ['192.168.1.5'], { stats: tries(9, 9, 9, 'succeeded') }, 20]]) {
    const { t, go } = set(role, role === 'host' ? 'Bix' : 'Ada', theirs); await go(3, more); assert.equal(t.state, 'wait', k); await go(s, more); assert.equal(t.state, 'bad', k); assert.ok(t.tips.length > 1, k); fails[k] = t.said; for (const l of [t.said, ...t.tips]) assert.doesNotMatch(l, /\b(ICE|mDNS|SDP|UDP|candidate|DTLS|STUN|peer)\b/i);
  }
  assert.deepEqual(fails, { hidden: 'The code from Ada does not say where their device is', blocked: 'Nothing comes back from Ada’s device yet. Something may be blocking it', stopped: 'Nothing comes back from Bix’s device. Something is blocking it', left: 'Bix’s device was there, and then stopped. The page was closed, or the screen went off', dumb: 'Bix’s device answers, but the game on it does not' });
});
test('somebody who keeps trying and gets no answer is still there, and what it was when it ended is what it stays', async () => {
  const { t, go } = set('host', 'Bix', ['192.168.1.5']); for (let i = 1; i < 14; i++) await go(1, { stats: tries(i * 9, 0, i * 5) }); const said = 'Bix’s device can be heard here, but it does not hear this one'; assert.equal(t.said, said); assert.equal(t.state, 'bad');
  t.end(false, 'Gave up'); await go(60); assert.equal(t.said, said); assert.ok(t.tips.length > 1);
});
test('a phone that lets nothing through is told where the switch is, and so is whoever plays with it', () => {
  const was = Object.getOwnPropertyDescriptor(globalThis, 'navigator'), as = (userAgent, role) => { Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent, maxTouchPoints: 5 } }); const { t } = set(role, 'Ada', ['192.168.1.5']); t.end(false, 'Gave up'); return t.tips; };
  try {
    const a = as('Mozilla/5.0 (Linux; Android 10; K) Chrome/159.0.0.0 Mobile Safari/537.36', 'friend'); assert.match(a[0], /^On this phone, open Settings, Apps, Chrome, Permissions, Nearby devices, and choose Allow$/); assert.match(a[1], /scan the code on Ada’s screen again/);
    const w = as('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/159.0.0.0 Safari/537.36', 'host'); assert.match(w[0], /Ada’s device first.*Nearby devices.*iPhone.*Local Network/); assert.match(w.join(' '), /Firewall/); assert.match(w.at(-1), /new code or link/);
    const APPLE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)', c = as(`${APPLE} CriOS/140.0 Mobile/15E148 Safari/604.1`, 'friend').join('. '), s = as(`${APPLE} Version/18.6 Mobile/15E148 Safari/604.1`, 'friend').join('. '); assert.match(c, /^On this iPhone, open Settings, Privacy & Security, Local Network, and switch on Chrome/); for (const l of [c, s]) { assert.match(l, /VPN or security app.*firewall/); assert.match(l, /Lockdown Mode is off/); assert.match(l, /Restart this iPhone/); assert.match(l, /Then it is Ada’s device/); } assert.doesNotMatch(s, /Local Network/, 'Safari has no such switch');
    const { t } = set('host', 'Bix', ['192.168.1.9']); t.keep(); t.end(true, 'In'); const p = as('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/159.0.0.0 Safari/537.36', 'host'); assert.match(p[0], /Somebody else got in.*something on Ada’s device/); assert.match(p[1], /iPhone.*Local Network.*VPN.*Lockdown/); assert.doesNotMatch(p.join(' '), /this Mac/i, 'nothing to change here'); assert.doesNotMatch(as('Mozilla/5.0 (Linux; Android 10; K) Chrome/159.0.0.0 Mobile Safari/537.36', 'friend')[0], /Somebody else/); traces.length = 0;
  } finally { if (was) Object.defineProperty(globalThis, 'navigator', was); else delete globalThis.navigator; }
});
test('what the game itself answered is what the screen says, and the reason comes with the error', () => {
  const { t } = set('friend', 'Ada', ['192.168.1.5']), e = new Error('That game is full. 6 can play.'); t.refused = true; assert.equal(t.fail(e), e); assert.equal(e.trace, t); assert.equal(t.said, e.message); t.end(true, 'later'); assert.equal(t.won, false, 'the first end counts');
});
test('the log has the times and the numbers, only when they change, and never an address the whole internet can see', async () => {
  const { t, go, pc } = set('friend', 'Ada', ['2001:db8::7', '203.0.113.9', '192.168.1.5', NAME], ['fd00::1', '2001:db8::8']); let told = 0; t.changed = () => { told++; }; await go(20, { stats: tries(5, 0, 0) }); assert.equal(t.text().match(/Tries sent/g).length, 1);
  pc.stats = tries(5, 1, 0); await go(1); assert.match(t.text(), /Tries sent 5, answered 1\. Tries heard from them 0/); assert.ok(told >= 2); const all = report(); assert.match(all, /Version \d+/); assert.match(all, /192\.168\.1\.5 port 50000/); assert.match(all, /a hidden name/); assert.match(all, /not shown/); assert.doesNotMatch(all, /2001:db8|203\.0\.113/);
  for (let i = 0; i < 9; i++) new Trace('friend', `N${i}`); assert.equal(traces.length, 6); assert.equal(traces.at(-1).name, 'N8'); const idle = new Trace('host'); assert.ok(!traces.includes(idle), 'an invitation nobody has answered does not push out one that failed');
});
test('it never gets in the way: no numbers, or a screen that fails', async () => {
  const { t, go, pc } = set('friend', '', ['192.168.1.5']); t.changed = () => { throw new Error('no'); }; pc.getStats = async () => { throw new Error('no'); }; await go(2); t.note('still here'); assert.match(t.text(), /still here/); assert.equal(t.said, 'Looking for your friend’s device');
});
test('advice names this browser the way its own settings do', () => {
  assert.deepEqual(here({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36' }), { app: 'Chrome', on: 'mac' }); assert.deepEqual(here({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/159.0 Mobile/15E148 Safari/604.1' }), { app: 'Chrome', on: 'ios' });
  assert.deepEqual(here({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36 Edg/159.0' }), { app: 'Edge', on: 'windows' }); assert.equal(here({ userAgent: 'Chrome/159 Safari Macintosh', brave: {} }).app, 'Brave');
});
test('it keeps looking once the browser has given up, under a new number each time, and stops when it is through', async () => {
  const added = [], pc = { iceConnectionState: 'checking', connectionState: 'new', addIceCandidate: async (c) => { added.push(c.candidate); } }; let ok; const link = { pc, closed: false, open: new Promise((r) => { ok = r; }) }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
  insist(link, sdp('192.168.1.5', NAME), 5); await wait(20); assert.equal(added.length, 0, 'not while it is still trying'); pc.iceConnectionState = 'disconnected'; await wait(30); assert.ok(added.length >= 4); assert.equal(new Set(added).size, added.length); assert.match(added[0], /^candidate:10 1 udp 1999 192\.168\.1\.5 50000 typ host$/); ok(link); await wait(10); const n = added.length; await wait(20); assert.equal(added.length, n);
});
