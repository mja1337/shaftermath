import test from 'node:test';
import assert from 'node:assert/strict';
import { guess, firstGo, strong, TRUST } from '../src/render/guess.js';

const d3d = (maker, name) => `ANGLE (${maker}, ${name} Direct3D11 vs_5_0 ps_5_0, D3D11)`;
test('old graphics chips start on Low, whatever the browser and system call them', () => {
  for (const n of ['HD Graphics', 'HD Graphics 3000', 'HD Graphics 4000', 'HD Graphics 4600', 'HD Graphics Family', 'HD Graphics 5500', 'HD Graphics 500', 'HD Graphics P4000', 'UHD Graphics 600']) assert.equal(guess(d3d('Intel', `Intel(R) ${n}`)), 'low', n);
  for (const n of ['GeForce GT 640M', 'GeForce GT 630M', 'GeForce GTX 660M', 'GeForce 9400M', 'GeForce 320M', 'GeForce GT 710', 'GeForce 920MX']) assert.equal(guess(d3d('NVIDIA', `NVIDIA ${n}`)), 'low', n);
  for (const n of ['AMD Radeon HD 6750M', 'ATI Radeon HD 4850', 'AMD Radeon HD 8210', 'AMD Radeon R5 M230', 'AMD Radeon(TM) R4 Graphics', 'AMD Radeon HD 7670M']) assert.equal(guess(d3d('AMD', n)), 'low', n);
  for (const n of ['Mesa DRI Intel(R) Sandybridge Mobile', 'Mesa Intel(R) HD Graphics 4000 (IVB GT2)', 'Intel HD Graphics 4000 OpenGL Engine', 'ANGLE (NVIDIA Corporation, NVIDIA GeForce GT 640M OpenGL Engine, OpenGL 4.1)', 'Intel(R) HD Graphics, or similar']) assert.equal(guess(n), 'low', n);
});
test('newer chips, and names that say too little, are left for the frame rate to decide', () => {
  for (const n of ['ANGLE (Apple, ANGLE Metal Renderer: Apple M4, Unspecified Version)', 'Apple GPU', 'Intel(R) UHD Graphics 620', 'Intel(R) UHD Graphics', 'Intel(R) HD Graphics 620', 'Intel(R) HD Graphics 630', 'Intel(R) Iris(R) Xe Graphics', 'Intel(R) HD Graphics 400, or similar', 'NVIDIA GeForce GTX 1050', 'NVIDIA GeForce RTX 4090', 'NVIDIA GeForce RTX 3050 Laptop GPU', 'NVIDIA GeForce MX150', 'NVIDIA GeForce GTX 970M', 'NVIDIA GeForce GTX 780', 'GeForce GTX 480, or similar', 'AMD Radeon RX 580', 'AMD Radeon(TM) Graphics', 'AMD Radeon R9 200 Series', 'AMD Radeon Pro 5300M', 'Radeon HD 5850, or similar', 'AMD Radeon HD 7970', 'Adreno (TM) 740', 'Mali-G78', '', undefined]) assert.equal(guess(n), '', String(n));
});
test('strong graphics cards start on Ultra, and everything else where it always did', () => {
  const usual = { q: 'high', cap: 2, room: 3 }, go = (n) => firstGo(usual, null, () => n, 1e12);
  for (const n of [d3d('NVIDIA', 'NVIDIA GeForce RTX 4090 (0x00002684)'), 'NVIDIA GeForce RTX 3070 Ti', 'NVIDIA GeForce RTX 4060', 'NVIDIA GeForce RTX 5070 Ti', 'NVIDIA GeForce RTX 2080 SUPER', 'NVIDIA GeForce RTX 4080 Laptop GPU', 'AMD Radeon RX 6800 XT', 'AMD Radeon(TM) RX 7800 XT', 'AMD Radeon RX 9070 XT', 'Apple M4 Max', 'Apple M2 Ultra']) { assert.ok(strong(n), n); const g = go(n); assert.equal(g.q, 'ultra', n); assert.equal(g.cap, 3, n); assert.ok(g.room > usual.room); }
  for (const n of ['NVIDIA GeForce RTX 3060', 'NVIDIA GeForce RTX 2070', 'NVIDIA GeForce RTX 4050 Laptop GPU', 'NVIDIA GeForce RTX 4060 Laptop GPU', 'NVIDIA GeForce GTX 1080 Ti', 'NVIDIA GeForce GTX 980, or similar', 'NVIDIA GeForce RTX 3080, or similar', 'AMD Radeon RX 6600 XT', 'AMD Radeon RX 6800M', 'AMD Radeon RX 580', 'AMD Radeon(TM) Graphics', 'Apple M4', 'Apple M4 Pro', 'Apple M1 Max', 'Apple GPU', 'Adreno (TM) 740', '']) { assert.ok(!strong(n), n); assert.deepEqual(go(n), usual, n); }
  assert.equal(firstGo(usual, { q: 'high', at: 1e12 - 1000 }, () => 'NVIDIA GeForce RTX 4090', 1e12).q, 'high', 'what suited it last time comes first');
});
test('without a graphics chip it is Classic 2D from the start', () => { for (const n of ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', 'llvmpipe (LLVM 15.0.7, 256 bits)', d3d('Microsoft', 'Microsoft Basic Render Driver')]) assert.equal(guess(n), 'classic', n); });
test('Auto starts from what suited this computer last time, for a few days, and never climbs above it', () => {
  const usual = { q: 'high', cap: 2, room: 3 }, now = 1e12, none = () => { throw new Error('the chip should not be asked for'); }, at = now - 1000;
  assert.deepEqual(firstGo(usual, null, () => 'Apple GPU', now), usual); assert.deepEqual(firstGo(usual, null, () => 'Intel(R) HD Graphics 4000', now), { q: 'low', cap: 0, room: 3 });
  assert.deepEqual(firstGo(usual, { q: 'medium', at }, none, now), { q: 'medium', cap: 1, room: 3 }); assert.equal(firstGo(usual, { q: 'classic', at }, none, now).q, 'classic');
  for (const kept of [{ q: 'low', at: now - TRUST - 1 }, { q: 'low', at: now + 5000 }, { q: 'nonsense', at }, {}, { q: 'low' }]) assert.equal(firstGo(usual, kept, () => '', now).q, 'high', JSON.stringify(kept));
});
