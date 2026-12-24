import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { Lan, SHARED, reachable } from '../tools/lan.mjs';

const served = [];
const serve = async (req, res, path) => { served.push(path); res.writeHead(200).end('file'); };
/** Everything stays on this computer: the "network" side listens on 127.0.0.1 too, on another port. */
async function setup(t) {
  const lan = new Lan(serve, { port: 0, ips: () => ['127.0.0.1'] }), s = createServer((q, r) => lan.handle(q, r, new URL(q.url, 'http://x').pathname, true));
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok)); t.after(() => { lan.close(); s.closeAllConnections(); s.close(); });
  return { lan, near: `http://127.0.0.1:${s.address().port}` };
}
const post = (base, what, d, headers = {}) => fetch(`${base}/lan/${what}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: typeof d === 'string' ? d : JSON.stringify(d) });
const raw = (base, path, headers = {}) => new Promise((ok, no) => { const u = new URL(base), q = request({ host: u.hostname, port: u.port, path, headers }, (r) => { r.resume(); ok(r.statusCode); }); q.on('error', no); q.end(); });
const info = { name: 'Ilse', level: 7, players: 1, hardcore: false, version: 1 };

test('nothing is open to the network until the host asks, and it closes again', async (t) => {
  const { lan, near } = await setup(t); assert.deepEqual(await (await fetch(`${near}/lan/games`)).json(), { host: true, games: [] }); assert.equal(lan.game, null);
  const d = await (await post(near, 'open', info)).json(); assert.equal(d.urls.length, 1); const far = d.urls[0]; assert.deepEqual(await (await fetch(`${far}/lan/games`)).json(), { host: false, games: [info] });
  assert.equal((await post(near, 'close', { key: d.key })).status, 200); await assert.rejects(fetch(`${far}/lan/games`));
});

test('the network side gives out the game and nothing else', async (t) => {
  const { near } = await setup(t), { urls: [far] } = await (await post(near, 'open', info)).json();
  for (const p of ['/', '/index.html', '/css/style.css', '/src/main.js', '/src/render/gl/swarm.js', '/img/items.webp']) assert.equal(await raw(far, p), 200, p);
  for (const p of ['/package.json', '/DESIGN.md', '/tools/serve.mjs', '/.claude/launch.json', '/src/', '/src', '/%2e%2e/%2e%2e/etc/passwd', '/src/%2e%2e/tools/serve.mjs', '/src/..%2ftools/serve.js', '/%', '/src/%ZZ.js']) assert.notEqual(await raw(far, p), 200, p);
  assert.ok(served.every((p) => SHARED.test(p) && !p.includes('..')));
  for (const w of ['open', 'close', 'answer', 'info']) assert.equal((await post(far, w, info)).status, 404, `${w} is for the host's own computer`); assert.notEqual(await raw(far, '/lan/listen'), 200);
});

test('other websites and garbage are refused', async (t) => {
  const { lan, near } = await setup(t); assert.equal((await post(near, 'open', info, { Origin: 'http://evil.example' })).status, 403); assert.equal(await raw(near, '/lan/games', { Host: 'evil.example' }), 403);
  assert.equal((await fetch(`${near}/lan/open`, { method: 'POST', body: '{}' })).status, 400); assert.equal((await post(near, 'open', '{oops')).status, 400); assert.equal((await post(near, 'open', 'null')).status, 400); assert.equal((await post(near, 'open', { name: 'x'.repeat(99999) }).catch(() => ({ status: 400 }))).status, 400); assert.equal(lan.game, null);
  await post(near, 'open', { name: 5, level: 'a', players: 99, version: 1.5 }); assert.deepEqual(lan.game.info, { name: 'Someone', level: 1, hardcore: false, players: 4, version: 0 }); assert.equal((await post(near, 'info', { key: 'guess' })).status, 409);
});

test('a join request reaches the host and the answer comes back, with real addresses added', async (t) => {
  const { near } = await setup(t), d = await (await post(near, 'open', info)).json(), far = d.urls[0], sdp = 'v=0\r\na=candidate:1 1 udp 2113937151 abc-1.local 50000 typ host generation 0\r\na=end-of-candidates\r\n';
  assert.equal((await post(far, 'join', { offer: sdp })).status, 409, 'nobody is listening yet');
  const stream = (await fetch(`${near}/lan/listen?key=${d.key}`)).body.getReader(), read = async () => { let s = ''; while (!s.includes('data: ')) s += new TextDecoder().decode((await stream.read()).value); return JSON.parse(s.split('data: ')[1]); };
  const wait = post(far, 'join', { offer: sdp }), ask = await read(); assert.ok(ask.offer.includes('abc-1.local 50000')); assert.ok(ask.offer.includes(' 127.0.0.1 50000 typ host'));
  await post(near, 'answer', { key: d.key, id: ask.id, answer: sdp }); const { answer } = await (await wait).json(); assert.ok(answer.includes(' 127.0.0.1 50000 typ host'));
  await post(near, 'info', { ...info, key: d.key, players: 4 }); assert.match((await (await post(far, 'join', { offer: sdp })).json()).error, /full/); await stream.cancel();
});

test('only hidden names are rewritten', () => { const s = 'v=0\r\na=candidate:1 1 udp 5 10.0.0.2 5 typ host\r\na=x abc.local\r\n'; assert.equal(reachable(s, ['1.2.3.4']), s); });

test('the log of a game goes to a file here, only from the host, and old ones make room', async (t) => {
  const { mkdtemp, writeFile, readdir, readFile, rm } = await import('node:fs/promises'), { tmpdir } = await import('node:os'), { join } = await import('node:path'), dir = await mkdtemp(join(tmpdir(), 'logs-')); t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(join(dir, 'mine.txt'), 'keep'); for (let i = 10; i < 40; i++) await writeFile(join(dir, `co-op-2020-01-${i}-000000.txt`), 'old');
  const { lan, near } = await setup(t); lan.logs = dir; const { key, urls, log } = await (await post(near, 'open', info)).json(); assert.match(log, /^co-op-\d{4}-\d\d-\d\d-\d{6}\.txt$/);
  assert.equal((await post(near, 'log', { key, lines: ['one', 'two\nthree', 5, null] })).status, 200); assert.equal(await readFile(join(dir, log), 'utf8'), 'one\ntwo three\n');
  assert.equal((await post(near, 'log', { key: 'wrong', lines: ['x'] })).status, 409); assert.equal((await post(urls[0], 'log', { key, lines: ['x'] })).status, 404, 'not from the network'); assert.equal(await raw(urls[0], `/logs/${log}`), 404, 'nor handed out to it');
  await post(near, 'close', { key }); assert.equal((await post(near, 'log', { key, lines: ['last words'] })).status, 200); assert.match(await readFile(join(dir, log), 'utf8'), /last words\n$/);
  const left = await readdir(dir); assert.ok(left.includes('mine.txt'), 'other files are left alone'); assert.equal(left.filter((f) => f.startsWith('co-op-')).length, 20); assert.ok(!left.includes('co-op-2020-01-10-000000.txt'));
});
