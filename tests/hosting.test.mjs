// What a host sees, on a computer and on a phone. The real tests of this go through a browser. These only make sure that nothing goes missing.
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage ||= { getItem: () => null, setItem() {}, removeItem() {} }; globalThis.document ||= { fullscreenEnabled: false, fullscreenElement: null };
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: '', maxTouchPoints: 0, mediaDevices: { getUserMedia() {} } } }); globalThis.isSecureContext = true;
const { pauseScreen, friendsScreen, replyScreen } = await import('../src/ui/title.js');

const G = (more) => ({ hero: { name: 'Ada' }, party: null, ...more }), has = (html, act) => html.includes(`data-act="${act}"`);
const slots = (more) => [1, 2, 3, 4, 5].map((n) => ({ n, url: 'https://example.org/#join=abc', i: {}, ...more })), ui = (more) => ({ G: G(), touch: false, problem: '', found: { off: true }, ...more });

test('anybody who runs a game can ask friends in, on a phone too, and a guest cannot', () => {
  for (const touch of [false, true]) { assert.ok(has(pauseScreen(ui({ touch })), 'friends'), touch ? 'a phone' : 'a computer'); assert.ok(!has(pauseScreen(ui({ touch, G: G({ guest: true, party: { size: 2 } }) })), 'friends')); const root = friendsScreen(ui({ touch })); assert.ok(has(root, 'friendsonline') && has(root, 'friendslocal')); assert.ok(has(friendsScreen(ui({ touch, friendsMode: 'local' })), 'invite')); assert.ok(!has(friendsScreen(ui({ touch, friendsMode: 'local' })), 'host')); }
});
test('there is no code to scan until it says where this device is, unless the host goes on without a camera', () => {
  const at = (invite, more) => friendsScreen(ui({ touch: true, invite, ...more })), code = (html) => html.includes('<svg class="qr"') || /class="qr"/.test(html);
  let html = at({ slots: slots() }); assert.ok(!code(html)); for (const act of ['lens', 'bare', 'links']) assert.ok(has(html, act), act);
  html = at({ slots: slots() }, { eye: { state: 'on', ids: [] } }); assert.ok(!code(html), 'the one from before the camera was on is not shown'); assert.ok(code(at({ slots: slots({ near: true }) }, { eye: { state: 'on', ids: [] } })));
  assert.ok(code(at({ slots: slots(), bare: true })));
});
test('when it did not work, that comes first, with what may help and the details', () => {
  const last = { state: 'bad', said: 'Nothing comes back from <Bix>', tips: ['Do this'] }, html = friendsScreen(ui({ problem: 'No luck', invite: { slots: slots({ near: true }), last } }));
  assert.ok(html.indexOf('Nothing comes back from &lt;Bix&gt;') > 0 && html.indexOf('Nothing comes back') < html.indexOf('scans this')); assert.equal(html.split('No luck').length, 2); assert.ok(has(html, 'trail') && has(html, 'copytrail') && html.includes('Do this'));
  assert.ok(replyScreen(ui({ joining: { name: 'Ada' }, reply: { url: 'https://example.org/#reply=abc', trace: { ...last, state: 'wait', tips: [] } } })).includes('Nothing comes back'));
});
