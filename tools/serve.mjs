// Small server for local play. Browsers refuse to load modules from file://.
// Only this computer can reach it, until you pick "Play with friends" in the game: see lan.mjs.
// With --open it also opens the game in your browser. The double-click launchers use that.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Lan } from './lan.mjs';

const root = normalize(join(fileURLToPath(import.meta.url), '..', '..'));
const port = Number(process.env.PORT || 5173), url = `http://localhost:${port}`, wantOpen = process.argv.includes('--open');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };

async function serve(req, res, path) {
  const file = normalize(join(root, path.endsWith('/') ? `${path}index.html` : path));
  if (!file.startsWith(root.endsWith(sep) ? root : root + sep)) { res.writeHead(403).end(); return; }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  } catch { res.writeHead(404).end('Not found'); }
}
const lan = new Lan(serve, { port, logs: join(root, 'logs') });

/** Opens the game in the default browser. If that fails, the address is on screen anyway. */
function openGame() {
  const [cmd, args] = process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
  spawn(cmd, args, { stdio: 'ignore', windowsHide: true }).on('error', () => {});
}
function ready(again) {
  console.log(again ? `Shaftermath is already running at ${url}` : `Shaftermath running at ${url}`);
  if (!wantOpen) return;
  if (!again) console.log('\nKeep this window open while you play. Close it to stop the game.\nBest in Chrome or Edge. To play together: Menu, then Play with friends.');
  openGame();
}
/** The port never changes by itself: browsers keep saves per address, so on another one your characters would seem to be gone. */
async function taken() {
  const page = await fetch(url, { signal: AbortSignal.timeout(3000) }).then((r) => r.text()).catch(() => '');
  if (page.includes('<title>Shaftermath</title>')) { ready(true); return; }
  console.error(`Another program is using port ${port}, so Shaftermath cannot start. Close that program and try again.`); process.exitCode = 1;
}

createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.startsWith('/lan/')) await lan.handle(req, res, path, true); else await serve(req, res, path);
  } catch { if (!res.headersSent) res.writeHead(400); res.end(); }
}).on('error', (e) => { if (e.code === 'EADDRINUSE') taken(); else { console.error(`Shaftermath cannot start: ${e.message}`); process.exitCode = 1; } }).listen(port, '127.0.0.1', () => ready(false));
