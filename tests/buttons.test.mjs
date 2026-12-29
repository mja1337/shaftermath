// The right names and signs for the controller in your hands
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cap, kindOfPad, signs, usePad, BUTTONS } from '../src/ui/buttons.js';
import { settings } from '../src/core/save.js';

test('controllers are known by what each browser calls them', () => {
  for (const id of ['DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', '54c-ce6-DualSense Wireless Controller', '054c-0df2-DualSense Edge Wireless Controller', 'PS5 Controller']) assert.equal(kindOfPad(id), 'ps5', id);
  for (const id of ['DUALSHOCK 4 Wireless Controller Extended Gamepad', 'Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)', '54c-5c4-Wireless Controller', 'PS4 Controller']) assert.equal(kindOfPad(id), 'ps4', id);
  for (const id of ['Xbox 360 Controller (XInput STANDARD GAMEPAD)', 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', '45e-b13-Xbox Wireless Controller', 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', '', undefined]) assert.equal(kindOfPad(id), 'xbox', String(id));
});
test('names go by where a button sits, and the setting wins over the controller', () => {
  settings.buttons = 'auto'; assert.equal(usePad('Xbox Wireless Controller'), false); assert.equal(cap('A'), 'A'); assert.equal(cap('View'), 'View');
  assert.equal(usePad('54c-ce6-DualSense Wireless Controller'), true); assert.deepEqual(['A', 'B', 'X', 'Y', 'LB', 'RT', 'RS', 'View', 'Menu'].map(cap), ['✕', '○', '□', '△', 'L1', 'R2', 'R3', 'Create', 'Options']);
  usePad('54c-9cc-Wireless Controller'); assert.equal(cap('View'), 'Share'); settings.buttons = 'xbox'; assert.equal(cap('View'), 'View'); usePad(''); settings.buttons = 'ps5'; assert.equal(cap('A'), '✕'); assert.equal(cap('D-pad up'), 'D-pad up'); settings.buttons = 'nonsense'; assert.equal(cap('A'), 'A'); settings.buttons = 'auto'; assert.deepEqual(Object.keys(BUTTONS), ['auto', 'xbox', 'ps5']);
});
test('signs are drawn in the text and never inside a tag', () => {
  assert.equal(signs('<b>Press A</b>'), '<b>Press A</b>'); const s = signs('<button title="✕ buys">✕ buy</button>'); assert.ok(s.startsWith('<button title="✕ buys"><svg')); assert.match(s, /aria-label="cross"/); assert.equal((s.match(/<svg/g) || []).length, 1); assert.equal((signs('✕○□△').match(/<svg/g) || []).length, 4);
});
test('a sign is as big as the letters round it, also on a skill or in the window where you give a skill a button', () => {
  const css = ['style', 'touch'].map((f) => readFileSync(new URL(`../css/${f}.css`, import.meta.url), 'utf8')).join('\n');
  // A rule for every picture inside one of these would also stretch the sign on its tag, and hide the skill behind it
  for (const box of ['skill', 'bindbtn']) { assert.ok(!new RegExp(`\\.${box}(:[\\w-]+)* svg\\s*[{,]`).test(css), `.${box} sizes every picture in it`); assert.ok(css.includes(`.${box} > svg {`), `.${box} sizes its own picture`); }
});
