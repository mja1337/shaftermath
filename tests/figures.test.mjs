// People and monsters on Ultra: what a place leaves on them, and the light that catches their edge.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { wear, fresh, edgeAt, dustOf, DUST, GONE, Figures } from '../src/render/gl/figures.js';
import { MODEL_FS, MODEL_VS } from '../src/render/gl/shaders.js';

const live = (w, s, o) => { for (let i = 0; i < s * 20; i++) wear(w, 0.05, o); return w; };
const fake = () => ({ gl: { activeTexture() {}, bindTexture() {}, createTexture: () => ({}), texStorage2D() {}, texParameteri() {}, texSubImage2D(...a) { this.sent = a; } }, par: null, program: () => ({ u: {}, p: {} }) });
const lamp = (x, y, c = [10, 6, 3], r = 6) => ({ x, y, z: 1.7, r, c });

test('water leaves a line as high as it came, and dries in a while', () => {
  const w = live(fresh(), 2, { depth: 1, tall: 0.4 }); assert.equal(w.wet, 1); assert.ok(Math.abs(w.line - 0.4) < 1e-9); live(w, 5, {}); assert.ok(w.wet > 0.8 && w.line === 0.4, 'still wet soon after'); live(w, GONE.wet, {}); assert.equal(w.wet, 0); live(w, 1, { depth: 0.5, tall: 0.4 }); assert.ok(Math.abs(w.line - 0.2) < 1e-9, 'a shallower wade later on leaves a lower line');
});
test('the coal seam blackens you, water washes it off, and town lets it go slowly', () => {
  const w = live(fresh(), 60, { air: DUST[3], moving: true }); assert.ok(w.dust > 0.5 && w.dust < 0.9, String(w.dust)); live(w, 120, { air: DUST[3] }); assert.ok(Math.abs(w.dust - 1) < 1e-6); assert.ok(w.dc.every((v, i) => Math.abs(v - DUST[3].c[i]) < 0.02), 'it is the colour of coal');
  const home = { ...w, dc: [...w.dc] }; live(home, 20, { air: DUST.town }); assert.ok(home.dust > 0.85, 'you come home as dirty as you were'); live(home, 230, { air: DUST.town }); assert.equal(home.dust, 0); live(w, 8, { depth: 1, air: DUST[1] }); assert.ok(w.dust < 0.3, 'a wade takes most of it off');
});
test('fire leaves soot that glows for a moment and dries you', () => {
  const w = live(fresh(), 1, { depth: 1 }); wear(w, 0.05, { heat: 0.55 }); assert.ok(w.soot > 0.5 && w.hot > 0.8 && w.wet < 0.7); live(w, 2, {}); assert.equal(w.hot, 0); assert.ok(w.soot > 0.45); live(w, GONE.soot, {}); assert.equal(w.soot, 0); for (let i = 0; i < 50; i++) wear(w, 0.05, { heat: 0.5 }); assert.ok(w.soot <= 1 && w.hot <= 1);
});
test('every kind of place has its own dust', () => { for (const L of [{ town: true }, { arena: true }, { slum: true, zone: 1 }, { zone: 1 }, { zone: 2 }, { zone: 3 }, { zone: 4 }, { zone: 9 }]) { const d = dustOf(L); assert.ok(d.cap >= 0 && d.cap <= 1 && d.time > 0 && d.c.length === 3); } assert.equal(dustOf({ town: true }).cap, 0); });

test('a monster in the dark gets no edge of light at all, while people always have a little', () => {
  const sky = [0.3, 0.4, 0.5], dark = edgeAt(5, 5, 0.6, [lamp(30, 30)], 0, sky), folk = edgeAt(5, 5, 0.6, [lamp(30, 30)], 0.8, sky); assert.deepEqual(dark.c, [0, 0, 0]); assert.equal(dark.k, 0); assert.ok(folk.c.every((v) => v > 0.1));
});
test('a lamp behind somebody counts for more than one in front, and none can blind you', () => {
  const back = edgeAt(5, 5, 0.6, [lamp(3.8, 3.8)], 0, [0, 0, 0]).c[0], front = edgeAt(5, 5, 0.6, [lamp(6.2, 6.2)], 0, [0, 0, 0]).c[0]; assert.ok(back > front * 1.5, `${back} ${front}`); const many = Array.from({ length: 60 }, () => lamp(4.9, 4.9, [90, 90, 90])), e = edgeAt(5, 5, 0.6, many, 0, [0, 0, 0]); assert.ok(e.c.every((v) => v < 1.2)); assert.ok(Math.abs(Math.hypot(...e.d) - 1) < 1e-9);
});

test('the table: a column each, never more than it holds, and nobody changes in it', () => {
  const F = new Figures(fake()), fx = { every() {}, part() {} }, L = { zone: 3 }, m = Object.freeze({ id: 7, x: 5, y: 5, def: Object.freeze({ look: 'hewer', size: 1 }) }); F.begin(L, 0.016, fx); assert.equal(F.add(m, 'foe'), 1); assert.equal(F.add({ x: 1, y: 1 }, 'player'), 2); const { uWho } = F.finish([lamp(4, 4)], [0.1, 0.1, 0.1]); assert.ok(uWho.tex); assert.ok(F.data.every(Number.isFinite));
  F.begin(L, 0.016, fx); for (let i = 0; i < 400; i++) { const c = F.add({ id: i, x: i, y: 0, def: { look: 'bug' } }, 'foe'); assert.ok(c <= 255); if (i >= 255) assert.equal(c, 0, 'the rest are drawn plainly'); } F.finish([], [0.1, 0.1, 0.1]);
});
test('fire reaches those near it, one frame later, and only once', () => {
  const F = new Figures(fake()), fx = { every() {}, part() {} }, a = { x: 5, y: 5 }, b = { x: 9, y: 5 }, go = () => { F.begin({ zone: 1 }, 0.016, fx); F.add(a, 'player'); F.add(b, 'player'); }; go(); F.burn(5.2, 5, 1.5, 0.5); go(); const s = F.worn.get(a).soot; assert.ok(s > 0.4); assert.equal(F.worn.get(b).soot, 0); go(); assert.ok(F.worn.get(a).soot <= s);
});
test('a figure\'s column and its other marks share one number without getting mixed up', () => {
  for (const fig of [0, 1, 100, 255]) for (const who of [0, 4]) for (const frost of [0, 0.5, 1]) { const v = Math.fround(frost + who + fig * 8), q = Math.floor(v * 0.125 + 0.001); assert.equal(q, fig); assert.ok(Math.abs(v - q * 8 - frost - who) < 1e-3); }
});
test('every other setting draws people exactly as before: all of this sits inside FIGURES', () => {
  const strip = (s) => { let on = 0, out = ''; for (const l of s.split('\n')) { if (l.startsWith('#ifdef FIGURES')) on = 1; else if (on && /^#if/.test(l)) on++; else if (on && l.startsWith('#endif')) { on--; continue; } if (!on) out += `${l}\n`; } return out; }; for (const s of [MODEL_FS, MODEL_VS]) assert.doesNotMatch(strip(s), /\bw[0-3]\b\.|uWho|uEdge|dusty|burnt/); const R = fs.readFileSync(new URL('../src/render/gl/renderer.js', import.meta.url), 'utf8'); assert.match(R, /this\.figures = (this\.\w+ = )*null/);
});
test('tiers 5 to 7: a place leaves its marks on people in them as on everybody, and ice is ice in every setting', async () => {
  const { M } = await import('../src/render/gl/sculpt.js'), { apex } = await import('../src/render/gl/apex.js'), { carve } = await import('../src/render/gl/sculpt.js');
  // How a corner says what it is made of: 64, 128 or 192 on top of its texture, which the shader takes off again in that order
  const kind = (t) => (t > 191 ? 'cold' : t > 127 ? 'fine' : t > 63 ? 'kept' : 'plain'); assert.deepEqual([0, 1, 2, 3].map((keep) => kind(M('#888888', 0.5, 0.9, { keep }).tex)), ['plain', 'kept', 'fine', 'cold']); assert.ok(MODEL_VS.indexOf('fL>191.') > 0 && MODEL_VS.indexOf('fL>191.') < MODEL_VS.indexOf('fL>127.') && MODEL_VS.indexOf('fL>127.') < MODEL_VS.indexOf('fL>63.'));
  const share = (n) => { const v = carve(apex[n][1], apex[n][0] * 2), b = new Uint8Array(v.data.buffer); let cold = 0; for (let i = 0; i < v.verts; i++) cold += b[i * 28 + 23] > 191; return cold / v.verts; };
  for (const c of ['mar', 'psi', 'engi', 'min']) for (const part of ['Chest', 'Helm', 'Pad', 'Fore']) { assert.equal(share(`${c}${part}5`), 0); assert.ok(share(`${c}${part}6`) > 0.2, `${c}${part}6: ${share(`${c}${part}6`)}`); assert.equal(share(`${c}${part}7`), 0); }
  const open = []; let ice = null; for (const l of MODEL_FS.split('\n')) { if (/^#if/.test(l)) open.push(l); else if (/^#endif/.test(l)) open.pop(); else if (l.includes('if(clear){')) ice = [...open]; } assert.deepEqual(ice, [], 'the ice is drawn whatever the setting, and in the pictures');
  assert.ok(MODEL_FS.indexOf('if(clear){') < MODEL_FS.indexOf('burnt='), 'soot, water and dust lie on top of it');
});
