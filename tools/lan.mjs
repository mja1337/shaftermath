// Lets other computers on the same network open the game and join it. Closed until the player picks "Play with friends",
// closed again when they stop. It only introduces the browsers to each other: the game itself never passes through here.
import { reachable } from '../src/net/address.js';
import { HOME } from '../src/core/code.js';
import { SEATS } from '../src/net/digits.js';
import { createServer } from 'node:http';
import { networkInterfaces, hostname } from 'node:os';
import { randomUUID } from 'node:crypto';
import { appendFile, mkdir, readdir, unlink } from 'node:fs/promises';
import { join } from 'node:path';

const PRIVATE = [/^192\.168\./, /^10\./, /^172\.(1[6-9]|2\d|3[01])\./], rank = (ip) => PRIVATE.findIndex((r) => r.test(ip));
/** This computer's addresses on home and office networks. VPN links (one address, no network) are left out. */
export const addresses = () => Object.values(networkInterfaces()).flat().filter((i) => i.family === 'IPv4' && !i.internal && rank(i.address) >= 0 && i.netmask !== '255.255.255.255').map((i) => i.address).sort((a, b) => rank(a) - rank(b));

/** What other computers may load: the game, and nothing else in the folder. */
/** The game on the web. Its page may ask this computer to open a game to the network, so that the host can play there, with the characters they have there. */
const SITE = new URL(HOME).origin;
export const SHARED = /^\/(index\.html|knock\.html|css\/[\w./-]+\.css|src\/[\w./-]+\.js|img\/[\w-]+\.webp)?$/;
const LIMIT = 64 * 1024, WAIT = 20000, GRACE = 5000;
/** The logs of co-op games: what they are called, how many are kept, and how big one may get. */
const LOG = /^co-op-\d{4}-\d{2}-\d{2}-\d{6}\.txt$/, LOGS = 20, LOG_SIZE = 20e6;
const logName = (d = new Date()) => { const two = (n) => String(n).padStart(2, '0'); return `co-op-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}.txt`; };
const word = (v, n) => (typeof v === 'string' ? v.slice(0, n) : ''), whole = (v, lo, hi) => (Number.isInteger(v) ? Math.min(hi, Math.max(lo, v)) : lo);
const plain = (ip = '') => ip.replace(/^::ffff:/, ''), loop = (ip) => ip === '::1' || ip.startsWith('127.');

export { reachable };

const reply = (res, code, data) => { if (res.writableEnded) return; res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); };
async function body(req) {
  if (!/^application\/json\b/.test(req.headers['content-type'] || '')) throw new Error('type');
  let size = 0; const parts = [];
  for await (const p of req) { size += p.length; if (size > LIMIT) throw new Error('size'); parts.push(p); }
  const d = JSON.parse(Buffer.concat(parts).toString('utf8')); if (!d || typeof d !== 'object') throw new Error('shape');
  return d;
}
const about = (d) => ({ name: word(d.name, 14) || 'Someone', level: whole(d.level, 1, 99), hardcore: d.hardcore === true, players: whole(d.players, 1, SEATS), version: whole(d.version, 0, 1e6) });

export class Lan {
  /** @param serve (req, res, path) sends a file. @param options port, a folder for logs, and ips for tests */
  constructor(serve, { port, ips = addresses, logs = null }) { Object.assign(this, { serve, port, ips, logs, game: null }); this.names = [hostname(), `${hostname().replace(/\.local$/i, '')}.local`].map((n) => n.toLowerCase()); }

  /** Refuses pages from anywhere else that try to talk to this server through someone's browser. */
  trusted(req, near) {
    const host = (req.headers.host || '').toLowerCase(), name = host.replace(/:\d+$/, ''), { origin } = req.headers;
    return (near ? ['localhost', '127.0.0.1', '[::1]'] : [...(this.game?.ips || []), ...this.names]).includes(name) && (!origin || origin.toLowerCase() === `http://${host}` || (near && origin === SITE));
  }

  /** Answers a /lan/ request. near: it came in on the address only this computer can reach. */
  async handle(req, res, path, near) {
    const at = `${req.method} ${path.slice(5)}`, { game } = this;
    if (!this.trusted(req, near)) { reply(res, 403, { error: 'Not allowed' }); return; }
    if (req.headers.origin === SITE) { res.setHeader('Access-Control-Allow-Origin', SITE); res.setHeader('Vary', 'Origin'); if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Private-Network': 'true' }).end(); return; } }
    if (at === 'GET games') { reply(res, 200, { host: near, games: game ? [game.info] : [] }); return; }
    if (at === 'GET listen' && near) { this.listen(req, res); return; }
    let d; try { if (req.method !== 'POST') throw new Error('method'); d = await body(req); } catch { reply(res, 400, { error: 'That request could not be read' }); return; }
    if (at === 'POST join') { this.join(req, res, d); return; }
    if (!near) { reply(res, 404, { error: 'Not here' }); return; }
    if (at === 'POST open') { await this.open(res, d); return; }
    if (at === 'POST log') { const g = [game, this.past].find((q) => q && q.key === d.key); reply(res, g && await this.record(g, d.lines) ? 200 : 409, {}); return; } // the last lines may arrive just after the game has closed
    if (!game || d.key !== game.key) { reply(res, 409, { error: 'That game is closed' }); return; }
    if (at === 'POST info') { game.info = about(d); reply(res, 200, {}); } else if (at === 'POST answer') {
      const g = game.guests.get(d.id); game.guests.delete(d.id); if (g) { clearTimeout(g.timer); if (d.answer) reply(g.res, 200, { answer: reachable(word(d.answer, LIMIT), g.host), info: game.info }); else reply(g.res, 409, { error: 'The host could not take you in' }); } reply(res, 200, {});
    } else if (at === 'POST close') { this.close(); reply(res, 200, {}); } else reply(res, 404, { error: 'Not here' });
  }

  async open(res, d) {
    this.close();
    const ips = this.ips(), game = this.game = { key: randomUUID(), info: about(d), guests: new Map(), servers: [], ips: [], urls: [], stream: null, timer: null, log: logName(), logged: 0 };
    for (const ip of ips) { const s = await this.bind(ip); if (this.game !== game) { s?.close(); reply(res, 409, { error: 'Opened twice' }); return; } if (s) { game.servers.push(s); game.ips.push(ip); game.urls.push(`http://${ip}:${s.address().port}`); } }
    if (!game.urls.length) { this.close(); reply(res, 503, { error: ips.length ? 'This computer would not open the game to the network' : 'This computer is not on a Wi-Fi or wired network' }); return; }
    this.leave(game); reply(res, 200, { key: game.key, urls: game.urls, log: this.logs ? game.log : null });
  }
  /** Adds lines from the host's page to this game's log. Nobody else can write to it, and it is never handed out to the network. */
  async record(game, lines) {
    if (!this.logs || !Array.isArray(lines) || game.logged > LOG_SIZE) return false;
    const s = lines.slice(0, 500).filter((l) => typeof l === 'string').map((l) => `${l.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 1000)}\n`).join('');
    try {
      if (!game.logged) { // the first line of a new log. Old ones make room, and nothing else in the folder is touched
        await mkdir(this.logs, { recursive: true }); const old = (await readdir(this.logs)).filter((f) => LOG.test(f)).sort(); for (const f of old.slice(0, Math.max(0, old.length - LOGS + 1))) await unlink(join(this.logs, f));
      }
      await appendFile(join(this.logs, game.log), s); game.logged = (game.logged || 0) + s.length; return true;
    } catch { return false; }
  }
  bind(ip) {
    const start = (port) => new Promise((ok) => {
      const s = createServer((req, res) => this.outside(req, res)); s.requestTimeout = 30000; s.maxConnections = 200;
      s.once('error', () => ok(null)); s.listen(port, ip, () => { s.on('error', () => {}); ok(s); });
    });
    return start(this.port).then((s) => s || start(0));
  }
  /** Anything arriving from the network. */
  async outside(req, res) {
    try {
      const path = new URL(req.url, 'http://x').pathname;
      if (path.startsWith('/lan/')) await this.handle(req, res, path, false);
      else if (req.method === 'GET' && SHARED.test(path) && this.trusted(req, false)) await this.serve(req, res, path);
      else res.writeHead(404).end('Not found');
    } catch { if (!res.headersSent) res.writeHead(400); res.end(); }
  }

  /** The host's page keeps this open to hear about people who want to join. If it goes away, so does the game. */
  listen(req, res) {
    const { game } = this; if (!game || new URL(req.url, 'http://x').searchParams.get('key') !== game.key) { reply(res, 409, { error: 'That game is closed' }); return; }
    clearTimeout(game.timer); game.stream?.end(); game.stream = res;
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' }); res.write(': hello\n\n');
    const beat = setInterval(() => res.write(': still here\n\n'), 15000);
    res.on('close', () => { clearInterval(beat); if (game.stream === res) { game.stream = null; this.leave(game); } });
  }
  leave(game) { clearTimeout(game.timer); game.timer = setTimeout(() => { if (this.game === game && !game.stream) this.close(); }, GRACE); }

  join(req, res, d) {
    const { game } = this, offer = word(d.offer, LIMIT);
    if (!game?.stream) { reply(res, 409, { error: 'That game is closed' }); return; }
    if (game.info.players >= SEATS) { reply(res, 409, { error: 'That game is full' }); return; }
    if (!offer.startsWith('v=0') || game.guests.size >= 8) { reply(res, 400, { error: 'Try again in a moment' }); return; }
    const id = randomUUID(), them = plain(req.socket.remoteAddress), us = plain(req.socket.localAddress), timer = setTimeout(() => { game.guests.delete(id); reply(res, 504, { error: 'The host did not answer' }); }, WAIT);
    game.guests.set(id, { res, timer, host: loop(us) ? game.ips : [us] }); res.on('close', () => { clearTimeout(timer); game.guests.delete(id); });
    game.stream.write(`data: ${JSON.stringify({ id, offer: reachable(offer, loop(them) ? game.ips : [them]) })}\n\n`);
  }

  close() {
    const { game } = this; if (!game) return; this.game = null; this.past = game; clearTimeout(game.timer); game.stream?.end();
    for (const g of game.guests.values()) { clearTimeout(g.timer); reply(g.res, 409, { error: 'That game is closed' }); }
    for (const s of game.servers) { s.close(); setTimeout(() => s.closeAllConnections(), 500).unref(); }
  }
}
