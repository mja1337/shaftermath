// Two browsers on the same network find each other by hand: the host sends a link, the friend sends one back, and from then on they talk directly.
// Nothing in between knows about it. No server is asked for anything, so each side only finds its own address on this network, and it does not reach any further.
import { Link } from './link.js';
import { VERSION } from './pack.js';
import { SEATS } from './digits.js';
import { connection, gathered, greet } from './lobby.js';
import { reachable, isLocal } from './address.js';
import { pack } from '../core/code.js';

const LONGEST = 20000, sdpOf = (d) => { if (typeof d?.sdp !== 'string' || !d.sdp.startsWith('v=0') || d.sdp.length > LONGEST) throw new Error('That link is damaged. Ask for a new one'); return d.sdp; };

/** The host's half. Each invitation is for one person. info: as for the lobby. */
export class Invitation {
  constructor() { this.id = Math.random().toString(36).slice(2, 10); this.pc = connection(); this.link = new Link(this.pc, false); this.used = false; }
  async open() { await this.pc.setLocalDescription(await this.pc.createOffer()); await gathered(this.pc); return this; }
  /** What to put in the link. address: the host's own, if they typed it in because the hidden one did not work. */
  code(info, address = '') { const sdp = this.pc.localDescription.sdp; return pack('join', { v: VERSION, id: this.id, info, sdp: isLocal(address) ? reachable(sdp, [address.trim()]) : sdp }); }
  /** @param d what came back. Returns the open line. */
  async accept(d) {
    if (this.used) throw new Error('That reply has been used already. Make a new link for each friend'); const sdp = sdpOf(d); this.used = true;
    await this.pc.setRemoteDescription({ type: 'answer', sdp }); return this.link.soon().catch(() => { this.close(); throw new Error('The two browsers could not reach each other'); });
  }
  close() { this.link.close(); }
}
/** What an invitation says about the game, cleaned up, or an error in plain words. */
export function readInvite(d) {
  if (d?.v !== VERSION) throw new Error('That invitation is from another version of the game. Both of you: close the game, open it again, and then use a new code or link'); const i = d.info || {};
  return { name: String(i.name || 'Someone').slice(0, 14), level: Number(i.level) || 1, players: Math.min(SEATS, Number(i.players) || 1), hardcore: i.hardcore === true, by: { id: String(d.id).slice(0, 20), sdp: sdpOf(d) } };
}
/** Whoever opens the encrypted line gives up after about three minutes without an answer. So that is left to the host, who only starts once the reply is there, and the friend listens for as long as it takes. */
const listen = (sdp) => sdp.replace(/^a=setup:actpass/gm, 'a=setup:active');
/** The friend's half. Returns the code to send back, and joined(), which waits for as long as it takes the host to paste it in. */
export async function answer(by, hero) {
  const pc = connection(), link = new Link(pc, false);
  try { await pc.setRemoteDescription({ type: 'offer', sdp: listen(by.sdp) }); await pc.setLocalDescription(await pc.createAnswer()); await gathered(pc); } catch (e) { link.close(); throw e; }
  return { code: await pack('reply', { id: by.id, sdp: pc.localDescription.sdp }), joined: async () => { await link.open; return greet(link, hero); }, close: () => link.close() };
}
