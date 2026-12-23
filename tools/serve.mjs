// Small server for local play. Browsers refuse to load modules from file://.
// Only this computer can reach it, until you pick "Play with friends" in the game: see lan.mjs.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Lan } from './lan.mjs';

const root = normalize(join(fileURLToPath(import.meta.url), '..', '..'));
const port = Number(process.env.PORT || 5173);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };

async function serve(req, res, path) {
  const file = normalize(join(root, path.endsWith('/') ? `${path}index.html` : path));
  if (!file.startsWith(root.endsWith(sep) ? root : root + sep)) { res.writeHead(403).end(); return; }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  } catch { res.writeHead(404).end('Not found'); }
}
const lan = new Lan(serve, { port });

createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.startsWith('/lan/')) await lan.handle(req, res, path, true); else await serve(req, res, path);
  } catch { if (!res.headersSent) res.writeHead(400); res.end(); }
}).listen(port, '127.0.0.1', () => console.log(`Shaftermath running at http://localhost:${port}`));
