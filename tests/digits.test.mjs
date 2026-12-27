import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { PORT, addressOf, codeFor, codesOf, spaced } from '../src/net/digits.js';
import { HOME, kindOf, pack, unpack } from '../src/core/code.js';
import { Lan } from '../tools/lan.mjs';

const SITE = new URL(HOME).origin;

test('six digits say where a computer is on a home network, and back', () => {
  const seen = new Set(), nets = ['192.168', '10.0', '172.20', '172.16', '10.42']; let n = 0;
  for (const net of nets) for (let c = 0; c < 256; c += 3) for (let d = 0; d < 256; d++) { const ip = `${net}.${c}.${d}`, code = codeFor(ip); assert.match(code, /^\d{6}$/); assert.equal(addressOf(code), ip); seen.add(code); n++; }
  assert.equal(seen.size, n, 'no two computers share a code'); assert.equal(addressOf(spaced(codeFor('192.168.1.20'))), '192.168.1.20', 'typed as it is shown'); assert.equal(addressOf(` ${codeFor('10.0.0.7').slice(0, 3)}-${codeFor('10.0.0.7').slice(3)} `), '10.0.0.7');
});

test('what is no code is said to be none, and never leads off the home network', () => {
  for (const bad of ['', '12345', '1234567', 'abcdef', '999999', '983040', null, undefined, '12 34']) assert.equal(addressOf(bad), '', String(bad)); for (const ip of ['8.8.8.8', '100.64.0.1', '192.168.1', '192.168.1.300', '192.168.1.x', '', 'localhost']) assert.equal(codeFor(ip), '', ip);
  for (let i = 0; i < 983040; i += 97) assert.match(addressOf(String(i).padStart(6, '0')), /^(192\.168|10\.\d+|172\.(1[6-9]|2\d|3[01]))\.\d+\.\d+$/);
});

test('a game on another port has no code, because the code cannot say so', () => {
  assert.deepEqual(codesOf([`http://192.168.1.20:${PORT}`, `http://10.0.0.4:${PORT}`]), [codeFor('192.168.1.20'), codeFor('10.0.0.4')]); assert.deepEqual(codesOf(['http://192.168.1.20:50123', `http://100.1.2.3:${PORT}`]), []);
});

test('the game on the web may open a game through this computer, and no other page may', async (t) => {
  const lan = new Lan(async (q, r) => r.writeHead(200).end('file'), { port: 0, ips: () => ['127.0.0.1'] }), s = createServer((q, r) => lan.handle(q, r, new URL(q.url, 'http://x').pathname, true)); await new Promise((ok) => s.listen(0, '127.0.0.1', ok)); t.after(() => { lan.close(); s.closeAllConnections(); s.close(); });
  const near = `http://127.0.0.1:${s.address().port}/lan`, info = { name: 'Ilse', level: 7, players: 1, hardcore: true, version: 3 }, ask = (at, what, Origin, method = 'POST') => fetch(`${at}/${what}`, { method, headers: { Origin, ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}) }, body: method === 'POST' ? JSON.stringify(info) : undefined });
  const first = await ask(near, 'open', SITE, 'OPTIONS'); assert.equal(first.status, 204); assert.equal(first.headers.get('access-control-allow-origin'), SITE); assert.match(first.headers.get('access-control-allow-headers'), /content-type/i);
  for (const other of ['https://evil.example', 'http://mja1337.github.io', `${SITE}.evil.example`, 'null']) { assert.equal((await ask(near, 'open', other)).status, 403, other); assert.equal((await ask(near, 'open', other, 'OPTIONS')).headers.get('access-control-allow-origin'), null); } assert.equal(lan.game, null);
  const r = await ask(near, 'open', SITE); assert.equal(r.status, 200); assert.equal(r.headers.get('access-control-allow-origin'), SITE); const { urls: [far], key } = await r.json();
  assert.equal((await fetch(`${far}/knock.html`)).status, 200); assert.equal((await ask(`${far}/lan`, 'join', SITE)).status, 403, 'from the network, only through the window'); assert.equal((await ask(`${far}/lan`, 'open', SITE)).status, 403);
  const listen = await fetch(`${near}/listen?key=${key}`, { headers: { Origin: SITE } }), stream = listen.body.getReader(); assert.equal(listen.headers.get('access-control-allow-origin'), SITE); let got = ''; const wait = fetch(`${far}/lan/join`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ offer: 'v=0\r\n' }) });
  while (!got.includes('data: ')) got += new TextDecoder().decode((await stream.read()).value); const { id } = JSON.parse(got.split('data: ')[1]); await fetch(`${near}/answer`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: SITE }, body: JSON.stringify({ key, id, answer: 'v=0\r\n' }) });
  assert.deepEqual(await (await wait).json(), { answer: 'v=0\r\n', info }, 'whoever knocks hears which game it is'); await stream.cancel();
});

test('what the window says can also be carried over by hand', async () => { const d = { answer: 'v=0', info: { name: 'Ilse' } }, t = await pack('back', d); assert.equal(kindOf(t), 'back'); assert.deepEqual(JSON.parse((await unpack(` ${t}\n`)).json), d); });
