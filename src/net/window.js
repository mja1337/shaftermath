// Runs in the small window that a friend's game opens on the host's computer (knock.html). It asks for a way in, passes the answer back, and closes.
import { HOME, copy, pack } from '../core/code.js';

const say = (t) => { document.getElementById('say').textContent = t; }, button = document.getElementById('copy');
/** The answer only goes to the game itself: the public page, or a copy on somebody's own computer. */
const known = (from) => from === new URL(HOME).origin || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(from) || from === location.origin;

let asked = {}; try { asked = JSON.parse(decodeURIComponent(location.hash.slice(1))); } catch { /* opened by hand */ }
history.replaceState(null, '', location.pathname);
if (!known(asked.from) || typeof asked.offer !== 'string') say('This page only works from inside the game. Open Shaftermath and choose Join a friend.');
else {
  const d = await fetch('lan/join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ offer: asked.offer }) }).then((r) => r.json()).catch(() => ({ error: 'Your friend’s computer did not answer' }));
  if (globalThis.opener) { globalThis.opener.postMessage({ knock: d }, asked.from); say('Done. You can go back to the game.'); setTimeout(() => close(), 150); } else if (d.error) say(`${d.error}.`);
  else { // from a phone's Home Screen the two may not know about each other, so the player carries it over
    const t = await pack('back', d); say('Nearly there. Copy this, go back to the game, and tap Paste.'); button.hidden = false; button.onclick = async () => { say(await copy(t) ? 'Copied. Now go back to the game and tap Paste.' : 'This browser would not copy it. Ask your friend for a link instead.'); };
  }
}
