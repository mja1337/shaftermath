// Writes the list of files that the loading screen fetches into index.html. Run it after adding or removing a file in src: npm run files
import fs from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), src = join(root, 'src'), page = join(root, 'index.html'), LIST = /FILES = '([^']*)'/;
/** Every file the game needs to start, in the order they are asked for, as "ui/title". */
export function needed(start = join(src, 'main.js')) {
  const all = [start]; for (const f of all) for (const [, to] of fs.readFileSync(f, 'utf8').matchAll(/^\s*(?:import|export)\b[^;'"`]*?['"](\.{1,2}\/[^'"]+)['"]/gm)) { const g = join(dirname(f), to); if (!all.includes(g)) all.push(g); }
  return all.map((f) => relative(src, f).split(sep).join('/').replace(/\.js$/, ''));
}
export const listed = () => LIST.exec(fs.readFileSync(page, 'utf8'))[1].split(' ');
if (process.argv[1] === fileURLToPath(import.meta.url)) { const l = needed(); fs.writeFileSync(page, fs.readFileSync(page, 'utf8').replace(LIST, `FILES = '${l.join(' ')}'`)); console.log(`index.html now lists ${l.length} files`); }
