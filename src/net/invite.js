// Two browsers on the same network find each other by hand: the host sends a link, the friend sends one back, and from then on they talk directly.
// Nothing in between knows about it. No server is asked for anything, so each side only finds its own address on this network, and it does not reach any further.
import { Link } from './link.js';
import { VERSION } from './pack.js';
import { SEATS } from './digits.js';
import { connection, gathered, greet } from './lobby.js';
import { reachable, isLocal } from './address.js';
import { pack } from '../core/code.js';
import { Trace } from './trace.js';

const LONGEST = 20000, sdpOf = (d) => { if (typeof d?.sdp !== 'string' || !d.sdp.startsWith('v=0') || d.sdp.length > LONGEST) throw new Error('That link is damaged. Ask for a new one'); return d.sdp; };

/**
 * Keeps looking. A browser tries an address for about 15 seconds, then forgets it for good, and the friend starts long before the host has read the reply. By then a firewall that only lets answers in has closed again.
 * Told about the same address under a new number, it starts over. While it is still trying, or is through, there is nothing to do.
 */
export function insist(link, sdp, every = 2000) {
  const { pc } = link, all = [...sdp.matchAll(/^a=candidate:\S+ 1 (udp) (\d+) (.+?)\s*$/gim)].slice(0, 8); let n = 0; if (!pc?.addIceCandidate) return () => {};
  const timer = setInterval(() => {
    if (link.closed || pc.connectionState === 'closed') { clearInterval(timer); return; } if (/^(checking|connected|completed)$/.test(pc.iceConnectionState)) return; n++;
    all.forEach(([, udp, rank_, rest], i) => { Promise.resolve(pc.addIceCandidate({ candidate: `candidate:${n * 10 + i} 1 ${udp} ${Math.max(1, rank_ - n)} ${rest}`, sdpMLineIndex: 0 })).catch(() => {}); });
  }, every); timer.unref?.(); const stop = () => clearInterval(timer); link.open?.then(stop, stop); return stop;
}
/** The host's half. Each invitation is for one person. info: as for the lobby. */
export class Invitation {
  constructor() { this.id = Math.random().toString(36).slice(2, 10); this.pc = connection(); this.link = new Link(this.pc, false); this.used = false; this.trace = new Trace('host').watch(this.pc); }
  async open() { await this.pc.setLocalDescription(await this.pc.createOffer()); await gathered(this.pc); return this; }
  /** What to put in the link. address: the host's own, if they typed it in because the hidden one did not work. */
  code(info, address = '') { const sdp = this.pc.localDescription.sdp; return pack('join', { v: VERSION, id: this.id, info, sdp: isLocal(address) ? reachable(sdp, [address.trim()]) : sdp }); }
  /** @param d what came back. Returns the open line. */
  async accept(d) {
    if (this.used) throw new Error('That reply has been used already. Make a new link for each friend'); const sdp = sdpOf(d); this.used = true;
    const { trace } = this; trace.note('Their reply is here'); try { await this.pc.setRemoteDescription({ type: 'answer', sdp }); } catch (e) { throw trace.fail(e); } trace.heed(); insist(this.link, sdp);
    return this.link.soon().then((l) => { trace.end(true, 'Connected'); return l; }, async () => { await trace.poll(); trace.end(false, 'Gave up: no connection'); this.close(); throw trace.fail(new Error('The two browsers could not reach each other')); });
  }
  close() { this.trace.end(false, 'Closed on this device'); this.link.close(); }
}
/** What an invitation says about the game, cleaned up, or an error in plain words. */
export function readInvite(d) {
  if (d?.v !== VERSION) throw new Error('That invitation is from another version of the game. Both of you: close the game, open it again, and then use a new code or link'); const i = d.info || {};
  return { name: String(i.name || 'Someone').slice(0, 14), level: Number(i.level) || 1, players: Math.min(SEATS, Number(i.players) || 1), hardcore: i.hardcore === true, by: { id: String(d.id).slice(0, 20), name: String(i.name || '').slice(0, 14), sdp: sdpOf(d) } };
}
/** Whoever opens the encrypted line gives up after about three minutes without an answer. So that is left to the host, who only starts once the reply is there, and the friend listens for as long as it takes. */
const listen = (sdp) => sdp.replace(/^a=setup:actpass/gm, 'a=setup:active');
/** The friend's half. Returns the code to send back, and joined(), which waits for as long as it takes the host to paste it in. */
export async function answer(by, hero) {
  const pc = connection(), link = new Link(pc, false), trace = new Trace('friend', by.name).watch(pc);
  try { await pc.setRemoteDescription({ type: 'offer', sdp: listen(by.sdp) }); await pc.setLocalDescription(await pc.createAnswer()); await gathered(pc); trace.heed(); insist(link, by.sdp); } catch (e) { link.close(); throw trace.fail(e); }
  const joined = async () => {
    try { await link.open; trace.safe = 'connected'; trace.note('The line is open. Asking to be let in'); const w = await greet(link, hero); trace.end(true, 'Let in'); return w; } catch (e) { trace.refused = trace.safe === 'connected' && !/did not answer/.test(e.message); throw trace.fail(e); }
  };
  return { code: await pack('reply', { id: by.id, sdp: pc.localDescription.sdp }), trace, joined, close: () => { trace.end(false, 'Stopped on this device'); link.close(); } };
}
