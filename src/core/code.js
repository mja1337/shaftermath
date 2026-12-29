// Things that travel as a link: a character on its way to another device, or an invitation to a game. Everything is in the part after the #,
// which browsers never send to a server, so the only people who see it are the ones it is given to.
import { slim, full } from '../net/slim.js';
const LINK = /#(hero|join|reply|back)=([zps])([\w-]+)/, MOST = 3e6;
/** Where the game is on the web. */
export const HOME = 'https://mja1337.github.io/shaftermath/';

const write64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const read64 = (t) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
/** Stops at MOST bytes, so that a small link cannot unpack into something that fills the memory. */
async function through(bytes, step) {
  const r = new Blob([bytes]).stream().pipeThrough(step).getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > MOST) { r.cancel().catch(() => {}); throw new Error('Too much in that link'); } parts.push(value); }
  const all = new Uint8Array(n); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; } return all;
}
/** @param kind 'hero', 'join', 'reply', or 'back' for what the host's computer said to somebody with a code. Returns the end of the link, from the # on. */
export async function pack(kind, data) {
  const least = slim(kind, data); if (least) return `#${kind}=s${write64(least)}`; const raw = new TextEncoder().encode(JSON.stringify(data)); let small = null; try { small = await through(raw, new CompressionStream('deflate-raw')); } catch { /* an older browser: it goes as it is, about three times as long */ }
  return `#${kind}=${small ? 'z' : 'p'}${write64(small || raw)}`;
}
/** Which kind of link this text has in it, if any. */
export const kindOf = (text) => LINK.exec(String(text))?.[1] || null;
/** What is in the first link in a text, as JSON. Mail and chat like to break long links into lines, so it is tried without the gaps too. */
export async function unpack(text) {
  let said = 'There is no game link in that'; for (const t of [String(text), String(text).replace(/\s+/g, '')]) {
    const m = LINK.exec(t); if (!m) continue;
    try { const raw = read64(m[3]); if (m[2] === 's') return { kind: m[1], json: JSON.stringify(full(m[1], raw)) }; const out = new TextDecoder().decode(m[2] === 'z' ? await through(raw, new DecompressionStream('deflate-raw')) : raw); JSON.parse(out); return { kind: m[1], json: out }; } catch { said = 'Part of that link is missing. Copy all of it and try again'; }
  }
  throw new Error(said);
}
/** The page a link should open. A copy of the game that runs on somebody's own computer is no use to another device, so those point at the public one. */
export const page = (l = globalThis.location) => (!l || /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[)/.test(l.hostname) || l.protocol === 'file:' ? HOME : `${l.origin}${l.pathname}`);

/** Puts text on the clipboard. Returns whether it worked. A page from a computer on the network is not a "secure" one, and has to do it the old way. */
export async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* the old way */ }
  const t = document.createElement('textarea'); t.value = text; t.readOnly = true; t.style.cssText = 'position:fixed;top:0;opacity:0'; document.body.append(t); t.select(); t.setSelectionRange(0, text.length); let ok = false; try { ok = document.execCommand('copy'); } catch { /* no */ } t.remove(); return ok;
}
