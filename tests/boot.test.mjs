// The loading screen: it has to be there before anything else, and know every file the game needs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { needed, listed } from '../tools/files.mjs';

const page = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('the loading screen asks for every file the game needs, and no others', () => {
  const all = needed(); assert.ok(all.length > 60 && all[0] === 'main' && all.includes('render/gl/renderer') && all.includes('data/story'));
  assert.deepEqual(listed(), all, 'a file was added or removed in src: run "npm run files"'); for (const f of all) assert.ok(fs.existsSync(new URL(`../src/${f}.js`, import.meta.url)), f);
});

test('it comes before the style sheet and the game, so it shows first', () => {
  const at = (s) => { const i = page.indexOf(s); assert.ok(i > 0, s); return i; };
  assert.ok(at('<div id="boot">') < at('modulepreload') && at('modulepreload') < at('css/style.css') && at('css/style.css') < at('src="src/main.js"')); assert.ok(at('#boot {') < at('<body'));
  assert.match(page, /<div id="ui" inert>/, 'nothing under it can be pressed'); assert.match(page, /src="src\/main\.js" onerror=/, 'a missing file is noticed'); assert.match(page, /<noscript>/);
});
