// Classic 2D on a slow computer: who paints, and with how many pixels
import test from 'node:test';
import assert from 'node:assert/strict';

const pen = () => new Proxy({ createRadialGradient: () => ({ addColorStop() {} }), measureText: () => ({ width: 10 }) }, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
const asked = [];
const sheet = () => { let g = null; return { width: 300, height: 150, style: {}, before(e) { this.ahead = e; }, getContext(t, o) { asked.push(o); return (g ||= pen()); } }; };
globalThis.document = { createElement: sheet };
globalThis.window = { innerWidth: 1920, innerHeight: 1080, devicePixelRatio: 1 };
const { FlatRenderer, SHARES, SWITCH } = await import('../src/render/flat.js');
const { makeCanvas } = await import('../src/render/iso.js');

/** Plays for so long on a computer that takes card ms a frame, or hand ms at full size when the processor paints. least: what never gets shorter. */
function play(r, ms, card, hand, least = 0) { for (let t = 0; t < ms;) { const v = Math.max(1000 / 60, r.byHand ? least + (hand - least) * r.share ** 2 : card * r.share ** 2); r.at = (r.at || 1) + v; t += v; r.balance(); } }
const make = (known = {}) => { const kept = {}, page = sheet(), r = new FlatRenderer(page, known, (k, v) => { kept[k] = v; r.known = { ...r.known, [k]: v }; }); return { r, page, kept }; };

test('A computer that keeps up is left alone', () => {
  const { r, page, kept } = make(); play(r, 60000, 9, 40);
  assert.equal(r.byHand, false); assert.equal(r.share, 1); assert.equal(page.width, 1920); assert.deepEqual(kept, {}); assert.equal(page.ahead, undefined);
});
test('So is one with a screen that shows 50 pictures a second', () => { const { r } = make(); play(r, 30000, 20, 40); assert.equal(r.byHand, false); assert.equal(r.share, 1); });
test('When the graphics card chokes, the processor takes over within a few seconds, and that is remembered', () => {
  const { r, page, kept } = make(); play(r, SWITCH.settle + SWITCH.wait * 2 + 700, 100, 12);
  assert.equal(r.byHand, true); assert.equal(r.canvas, page.ahead); assert.equal(r.canvas.hidden, false); assert.equal(page.width, 1, 'the empty canvas on top costs nothing');
  play(r, 12000, 100, 12); assert.equal(r.share, 1); assert.deepEqual(kept, { '2d 1920x1080@1': 0 });
  const again = make(kept).r; assert.equal(again.byHand, true, 'the next visit starts with it');
});
test('It then paints fewer pixels until it runs smoothly, but never less than half each way', () => {
  const { r, kept } = make(); play(r, 40000, 100, 26, 3); assert.equal(r.byHand, true); assert.ok(r.share < 1 && 3 + 23 * r.share ** 2 < 17, `share ${r.share}`); assert.equal(SHARES[kept[r.key]], r.share);
  const slow = make().r; play(slow, 60000, 300, 200); assert.equal(slow.share, SHARES.at(-1)); assert.equal(SHARES.at(-1), 0.5);
});
test('A hitch, a floor being built or a tab out of sight is not a slow computer', () => {
  const { r } = make(); for (const v of [900, 400, 5000, 700, 240, 30000]) { r.at = (r.at || 1) + v; r.balance(); play(r, 1700, 12, 40); } assert.equal(r.byHand, false); assert.equal(r.share, 1);
});
test('If the processor is no better, the card gets it back, with fewer pixels', () => {
  const { r, page } = make(); play(r, 40000, 40, 400); assert.equal(r.byHand, false); assert.equal(r.canvas, page); assert.equal(page.ahead.hidden, true); assert.ok(r.share < 1); assert.equal(page.width, Math.round(1920 * r.share));
});
test('Pictures are made for whoever paints, and 3D gets the page back as it was', () => {
  const { r } = make(); play(r, 6000, 100, 12); asked.length = 0; makeCanvas(5, 5); assert.equal(asked[0]?.willReadFrequently, true);
  r.leave(); assert.equal(r.sheet.hidden, true); asked.length = 0; makeCanvas(5, 5); assert.equal(asked.length, 0);
});
test('Another window size starts from what suited it, and the page keeps its size on the screen', () => {
  const { r } = make({ '2d 800x600@1': 2 }); assert.equal(r.byHand, false); Object.assign(window, { innerWidth: 800, innerHeight: 600 }); r.resize();
  assert.equal(r.byHand, true); assert.equal(r.share, SHARES[2]); assert.equal(r.w, 800); assert.equal(r.canvas.width, Math.round(800 * SHARES[2])); assert.deepEqual(r.toPage(0, 0), { x: (0 - r.cam.x) * r.zoom + 400, y: (0 - r.cam.y) * r.zoom + 300 });
  Object.assign(window, { innerWidth: 1920, innerHeight: 1080 });
});
