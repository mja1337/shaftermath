// Finding each other on the same network, through the small server that also hands out the game (tools/lan.mjs).
import { Link } from './link.js';
import { VERSION, packLook } from './pack.js';
import { Journal } from './journal.js';
import { PORT, codesOf } from './digits.js';
import { Trace } from './trace.js';

/** The small server on this computer, for a host who plays on the web page. Browsers let a page talk to its own computer. */
export const HELPER = `http://localhost:${PORT}/`;
const post = async (what, data, last = false, at = '') => {
  const r = await fetch(`${at}lan/${what}`, { method: 'POST', keepalive: last, /* it still goes out if the page is closing */ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }), d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'The game’s local server did not answer');
  return d;
};
/** No outside help: the two browsers talk straight to each other over the local network. */
export const connection = () => { if (!globalThis.RTCPeerConnection) throw new Error(/iPhone|iPad|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 ? 'This browser may not connect to other players. If Lockdown Mode is on, under Settings, Privacy & Security, switch it off for this page or altogether.' : 'This browser cannot connect to other players. Try Chrome or Edge.'); return new RTCPeerConnection({ iceServers: [] }); };
export const gathered = (pc) => new Promise((ok) => { if (pc.iceGatheringState === 'complete') ok(); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') ok(); }); setTimeout(ok, 2500); });

/** Is a game open on this network, and could this computer open one? off: the page did not come from the game's local server, so neither. */
export async function findGames() {
  try {
    const r = await fetch('lan/games', { cache: 'no-store' }); if (!r.ok || !/json/.test(r.headers.get('content-type') || '')) return { off: true };
    const d = await r.json(), g = d.games?.[0]; return { host: d.host === true, game: g ? { name: String(g.name).slice(0, 14), level: Number(g.level) || 1, players: Number(g.players) || 1, hardcore: g.hardcore === true } : null };
  } catch { return { game: null }; } // the host is away. Keep looking
}

/** The host's side: keeps the game open to the network and hands each new link to the party. */
export class Lobby {
  /** @param at where the local server is, if it is not where this page came from */
  constructor(onLink, onClosed, at = '') { Object.assign(this, { onLink, onClosed, at, urls: [], codes: [], key: null, last: '' }); }
  async open(info) {
    const { at } = this, d = await post('open', { ...info, version: VERSION }, false, at).catch((e) => { if (at && e instanceof TypeError) throw Object.assign(new Error('The helper is not running on this computer yet'), { helper: true }); throw e; }); this.key = d.key; this.urls = d.urls; this.codes = codesOf(d.urls); this.log = d.log || null; this.journal = new Journal((lines) => post('log', { key: d.key, lines }, true, at));
    this.events = new EventSource(`${at}lan/listen?key=${encodeURIComponent(d.key)}`);
    this.events.onmessage = (e) => this.meet(JSON.parse(e.data));
    this.events.onerror = () => { if (this.events.readyState === 2) this.close(true); };
  }
  async meet({ id, offer }) {
    const pc = connection(), link = new Link(pc), trace = new Trace('host'); trace.direct = true; trace.watch(pc);
    try {
      await pc.setRemoteDescription({ type: 'offer', sdp: offer }); await pc.setLocalDescription(await pc.createAnswer()); await gathered(pc);
      await post('answer', { key: this.key, id, answer: pc.localDescription.sdp }, false, this.at); await link.open; trace.end(true, 'Connected');
      if (this.key) this.onLink(link); else link.close();
    } catch (e) { this.journal?.add(`Somebody tried to join, but the two computers could not connect: ${e?.message || e} (${pc.iceConnectionState}, ${pc.connectionState})`); trace.fail(e); for (const l of trace.text().split('\n')) this.journal?.add(`  ${l}`); link.close(); post('answer', { key: this.key, id }, false, this.at).catch(() => {}); }
  }
  /** Keeps the line on the join screen right: name, level and number of players. */
  tell(info) { const s = JSON.stringify(info); if (!this.key || s === this.last) return; this.last = s; post('info', { ...info, key: this.key, version: VERSION }, false, this.at).catch(() => {}); }
  close(gone = false) { if (!this.key) return; this.journal?.close(); this.events.close(); if (!gone) post('close', { key: this.key }, false, this.at).catch(() => {}); this.key = null; if (gone) this.onClosed(); }
}

/** Joins the open game. @returns the link and the host's welcome */
export async function joinGame(hero) {
  const pc = connection(), link = new Link(pc), trace = new Trace('friend'); trace.direct = true; trace.watch(pc);
  try {
    await pc.setLocalDescription(await pc.createOffer()); await gathered(pc);
    const { answer } = await post('join', { offer: pc.localDescription.sdp }); await pc.setRemoteDescription({ type: 'answer', sdp: answer });
    await link.open.catch(() => { throw new Error('Could not reach the host. Check that both computers are on the same Wi-Fi, and that no firewall is blocking the browser.'); });
    const w = await greet(link, hero); trace.end(true, 'Let in'); return w;
  } catch (e) { trace.fail(e); link.close(); throw e; }
}
/** Says who you are and waits to be let in. Closes the line if that does not work out. @returns the link and the host's welcome */
export async function greet(link, hero) {
  try {
    link.send([['hi', VERSION, packLook(hero)]]);
    for (let i = 0; i < 100; i++) {
      const l = link.drain(), at = l.findIndex((m) => m[0] === 'welcome' || m[0] === 'no');
      if (at >= 0) { const [kind, d] = l[at]; if (kind === 'no') throw new Error(typeof d === 'string' ? d.slice(0, 160) : 'The host said no'); link.inbox.unshift(...l.slice(at + 1)); return { link, welcome: d || {} }; }
      if (link.closed) break; await new Promise((ok) => setTimeout(ok, 100));
    }
    throw new Error('The host did not answer');
  } catch (e) { link.close(); throw e; }
}
