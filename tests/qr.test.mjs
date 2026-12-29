// Joining face to face: links small enough for a QR code, drawing one, reading one from a camera, and the screens around it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { qr, qrPicture, formOf, BIGGEST } from '../src/core/qr.js';
import { scan } from '../src/core/scan.js';
import { slim, full } from '../src/net/slim.js';
import { pack, unpack, kindOf, HOME } from '../src/core/code.js';
import { VERSION } from '../src/net/pack.js';
import { readInvite } from '../src/net/invite.js';

const PRINT = Array.from({ length: 32 }, (_, i) => ((i * 37 + 11) & 255).toString(16).toUpperCase().padStart(2, '0')).join(':');
const sdp = (ways, { user = 'Nhtv', pass = '9f8JcKdYVKe+sOVigyylN1T6', end = 'actpass', most = 262144 } = {}) => ['v=0', 'o=- 9021911619455689904 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0', 'a=extmap-allow-mixed', 'a=msid-semantic: WMS', 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0', ...ways, `a=ice-ufrag:${user}`, `a=ice-pwd:${pass}`, 'a=ice-options:trickle', `a=fingerprint:sha-256 ${PRINT}`, `a=setup:${end}`, 'a=mid:0', 'a=sctp-port:5000', `a=max-message-size:${most}`, ''].join('\r\n');
const NAME = '75d2b861-1a6a-4a67-a9ea-321638a55aec.local', HIDDEN = sdp([`a=candidate:3159445832 1 udp 2113937151 ${NAME} 65169 typ host generation 0 network-cost 999`]), info = { name: 'Zoë-Marie', level: 24, players: 2, hardcore: true }, invite = (s) => ({ v: VERSION, id: 'abcd1234', info, sdp: s });
const lines = (s, r) => [...s.matchAll(r)].map((m) => m[1]), WAYS = /^a=candidate:\S+ 1 udp \d+ (\S+ \d+) typ host/gm;
/** The code as a camera would see it: k spots a square, turned by some degrees, on a grey wall. */
function photo(q, { k = 5, turn = 0, W = 420, soft = 0, speck = 0, spoil = [] } = {}) {
  const g = new Uint8Array(W * W), c = Math.cos((turn * Math.PI) / 180), s = Math.sin((turn * Math.PI) / 180), dark = q.dark.slice(); for (const i of spoil) dark[i] ^= 1; let a = 5; const r = () => (a = (a * 48271) % 2147483647) / 2147483647;
  const at = (x, y) => { const X = Math.floor(((x - W / 2) * c + (y - W / 2) * s) / k + q.n / 2), Y = Math.floor(((y - W / 2) * c - (x - W / 2) * s) / k + q.n / 2); return X < -4 || Y < -4 || X >= q.n + 4 || Y >= q.n + 4 ? 120 : X < 0 || Y < 0 || X >= q.n || Y >= q.n || !dark[Y * q.n + X] ? 225 : 40; };
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) g[y * W + x] = Math.max(0, Math.min(255, (soft ? (at(x - soft, y) + at(x + soft, y) + at(x, y - soft) + at(x, y + soft) + at(x, y)) / 5 : at(x, y)) + (r() - 0.5) * speck)); return [g, W, W];
}

test('an invitation and a reply fit in a small QR code, and say the same as before', async () => {
  const j = await pack('join', invite(HIDDEN)), r = await pack('reply', { id: 'abcd1234', sdp: HIDDEN.replace('actpass', 'active') }); assert.equal(kindOf(j), 'join'); assert.match(j, /^#join=s/); assert.ok(HOME.length + j.length < 214, `${HOME.length + j.length}`); assert.ok(qr(HOME + j).v <= 10); assert.ok(qr(HOME + r).v <= 8, 'the one a webcam has to read is smaller still');
  const d = JSON.parse((await unpack(`Here! ${HOME}${j} `)).json); assert.deepEqual(d.info, info); assert.equal(d.id, 'abcd1234'); assert.equal(readInvite(d).name, 'Zoë-Marie'); assert.deepEqual(lines(d.sdp, WAYS), [`${NAME} 65169`]);
  for (const l of ['a=ice-ufrag:Nhtv', 'a=ice-pwd:9f8JcKdYVKe+sOVigyylN1T6', `a=fingerprint:sha-256 ${PRINT}`, 'a=setup:actpass', 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144', 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel']) assert.ok(d.sdp.split('\r\n').includes(l), l);
});
test('every kind of address gets through, the likeliest first, and the ones that are no use are left out', () => {
  const s = sdp(['a=candidate:1 1 udp 2122194687 192.168.1.20 56752 typ host generation 0', 'a=candidate:2 1 udp 2122265343 fd00:1234:5678:9abc:def0:1234:5678:9abc 53304 typ host generation 0', 'a=candidate:3 1 UDP 2100000000 fe80::1:2 9000 typ host', 'a=candidate:4 1 tcp 1518214911 192.168.1.20 9 typ host tcptype active'], { user: '3f2a9c01', pass: 'c0ffee00c0ffee00c0ffee00c0ffee00', most: 1073741823 }), b = slim('join', invite(s)), d = full('join', b);
  assert.deepEqual(lines(d.sdp, WAYS), ['fd00:1234:5678:9abc:def0:1234:5678:9abc 53304', '192.168.1.20 56752', 'fe80:0000:0000:0000:0000:0000:0001:0002 9000']); assert.match(d.sdp, /a=max-message-size:1073741823/); assert.match(d.sdp, /a=ice-ufrag:3f2a9c01/); const many = Array.from({ length: 9 }, (_, i) => `a=candidate:${i} 1 udp ${2000 - i} 10.0.0.${i} 5000 typ host`); assert.equal(lines(full('reply', slim('reply', { id: 'a', sdp: sdp(many) })).sdp, WAYS).length, 6);
});
test('the address the whole internet can see stays out of a code, unless there is no other', () => {
  const pub = 'a=candidate:2 1 udp 2122265343 2001:db8:1:2:3:4:5:6 53304 typ host generation 0', home = 'a=candidate:1 1 udp 2122194687 192.168.1.20 56752 typ host generation 0', own = 'a=candidate:3 1 udp 2122000000 fd00::1 53305 typ host generation 0', ways = (l) => lines(full('join', slim('join', invite(sdp(l)))).sdp, WAYS).map((w) => w.split(' ')[0]);
  assert.deepEqual(ways([pub, home, own]), ['192.168.1.20', 'fd00:0000:0000:0000:0000:0000:0000:0001']); assert.equal(ways([pub]).length, 1);
});
test('whatever is unusual goes the long way, and a damaged link is never half believed', async () => {
  for (const odd of [HIDDEN.replace('sha-256', 'sha-512'), HIDDEN.replace('a=mid:0', 'a=mid:data'), HIDDEN.replace('5000', '5001'), HIDDEN.replace(NAME, 'my-computer.local'), sdp([]), 'v=0\r\n']) { assert.equal(slim('join', invite(odd)), null); const l = await pack('join', invite(odd)); assert.match(l, /=[zp]/); assert.equal(JSON.parse((await unpack(l)).json).sdp, odd); } assert.equal(slim('hero', invite(HIDDEN)), null);
  const b = slim('reply', { id: 'abcd1234', sdp: HIDDEN }); for (let i = 0; i < b.length; i++) assert.throws(() => full('reply', b.subarray(0, i)), `cut at ${i}`); assert.throws(() => full('reply', Uint8Array.from([...b, 1]))); await assert.rejects(unpack((await pack('join', invite(HIDDEN))).slice(0, -30)), /Copy all of it/);
  const evil = [...b], at = evil.indexOf('N'.charCodeAt(0)); evil[at] = 13; assert.throws(() => full('reply', Uint8Array.from(evil)), 'nobody can slip a line of their own in'); let made = 0; for (let k = 0; k < 400; k++) { const q = Uint8Array.from(b); q[(k * 7) % q.length] ^= 1 + (k % 255); try { const { sdp: s } = full('reply', q); made++; assert.ok(s.split('\r\n').every((l) => /^[vostmca]=[ -~]*$/.test(l) || !l)); } catch { /* refused */ } } assert.ok(made > 50);
});
test('a code of every size is read back, at any angle', () => {
  assert.equal(formOf('L', 0), 0x77c4); assert.equal(formOf('M', 0), 0x5412); // as printed in the standard
  const sizes = new Set(); for (let len = 1; len < 860; len = Math.ceil(len * 1.17) + 3) { const text = Array.from({ length: len }, (_, i) => 'aZ09#=/-_é'[(i * 7 + (i >> 3)) % 9]).join(''), q = qr(text); sizes.add(q.v); assert.equal(scan(...photo(q, { k: 4, W: 440 })), text, `size ${q.v}`); } assert.ok(sizes.size > 15); assert.equal(qr('x'.repeat(900)), null); assert.equal(BIGGEST, 20);
  const text = `${HOME}#reply=sCGFiY2QxMjM0AQ${'x7_'.repeat(38)}`, q = qr(text); for (let turn = 0; turn < 360; turn += 24) assert.equal(scan(...photo(q, { turn })), text, `turned ${turn}`); assert.equal(scan(...photo(q, { turn: 9, soft: 1, speck: 60 })), text, 'soft and speckled');
});
test('it is still read with some of it covered, and nothing is made up when it cannot be', () => {
  const text = `${HOME}#reply=sCGFiY2QxMjM0AQ${'x7_'.repeat(38)}`, q = qr(text), blot = (w) => Array.from({ length: w * w }, (_, i) => (20 + Math.floor(i / w)) * q.n + 20 + (i % w)); assert.equal(scan(...photo(q, { spoil: blot(5) })), text); assert.equal(scan(...photo(q, { spoil: blot(24) })), null);
  const W = 720; let a = 3; const fog = Uint8Array.from({ length: W * W }, () => (a = (a * 48271) % 2147483647) & 255), t = performance.now(); assert.equal(scan(fog, W, W), null); assert.equal(scan(new Uint8Array(W * W), W, W), null); assert.ok(performance.now() - t < 2500); assert.match(qrPicture(text, 'Hi'), /^<svg class="qr"[^>]*aria-label="Hi"/); assert.equal(qrPicture('x'.repeat(900), ''), '');
});
test('the host shows a code for the next friend, and the camera reads the reply', async () => {
  globalThis.matchMedia ||= () => ({ matches: false, addEventListener() {} }); globalThis.location ||= { origin: 'http://x', pathname: '/', href: 'http://x/' }; globalThis.isSecureContext = true; Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaDevices: { getUserMedia() {} } } });
  const { UI } = await import('../src/ui/ui.js'), T = await import('../src/ui/title.js'), said = [], ui = Object.assign(Object.create(UI.prototype), { G: { party: null, hero: {} }, input: { device: 'mouse' }, screen: 'friends', problem: '', eye: null, arrive: (t) => said.push(t), invite: { slots: [{ n: 1, near: true, url: `${HOME}#join=sAAA` }, { n: 2, near: true, url: `${HOME}#join=sBBB` }] } });
  const first = T.friendsScreen(ui); assert.ok(first.includes(qrPicture(`${HOME}#join=sAAA`, 'Invitation, as a QR code'))); assert.match(first, /data-act="lens"/); assert.match(first, /Send links instead/); ui.invite.slots[0].busy = true; assert.ok(T.friendsScreen(ui).includes(qrPicture(`${HOME}#join=sBBB`, 'Invitation, as a QR code')), 'then the next one');
  ui.eye = { state: 'on', ids: ['a', 'b'] }; assert.match(T.friendsScreen(ui), /<canvas data-eye/); assert.match(T.friendsScreen(ui), /Use another camera/); ui.invite.links = true; assert.doesNotMatch(T.friendsScreen(ui), /data-eye|class="qr"/); assert.match(T.friendsScreen(ui), /Use QR codes instead/);
  ui.seen('WIFI:S:home;;'); assert.match(ui.problem, /not from this game/); assert.equal(said.length, 0); ui.seen(`${HOME}#reply=sAAA`); assert.equal(said.length, 1);
  ui.joining = { name: 'Ada' }; ui.reply = { url: `${HOME}#reply=sCCC` }; ui.tall = true; assert.equal(ui.upright, true); ui.screen = 'reply'; assert.equal(ui.upright, false, 'a code can be shown with the phone upright'); assert.match(T.replyScreen(ui), /class="qr"/);
  globalThis.isSecureContext = false; ui.invite.links = false; assert.doesNotMatch(T.friendsScreen(ui), /data-act="lens"|class="qr"/, 'no camera on a page from another computer, so links as before'); globalThis.isSecureContext = true;
});
