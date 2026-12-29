// Joining with six digits. They say where the host's computer is on this network (digits.js), and that computer lets the two browsers find each other (tools/lan.mjs).
// A page from the web may not talk to another computer on the network. So a small window opens there, does the asking, and passes the answer back.
import { Link } from './link.js';
import { VERSION } from './pack.js';
import { connection, gathered } from './lobby.js';
import { PORT, SEATS, addressOf } from './digits.js';
import { Trace } from './trace.js';

const WAIT = 12000, AWAY = 'Nobody answered. Check the digits, and that you are both on the same Wi-Fi';
const said = (d) => { const i = d?.info || {}; return { name: String(i.name || 'Someone').slice(0, 14), level: Number(i.level) || 1, players: Math.min(SEATS, Number(i.players) || 1), hardcore: i.hardcore === true, version: i.version }; };

/** One try at getting in. It is made ready before the digits are typed, because the window has to open straight from the click. */
export class Knock {
  constructor() { this.pc = connection(); this.link = new Link(this.pc, false); this.trace = null; this.sdp = ''; this.ready = (async () => { await this.pc.setLocalDescription(await this.pc.createOffer()); await gathered(this.pc); this.sdp = this.pc.localDescription.sdp; })(); this.ready.catch(() => {}); }
  /**
   * Call this straight from a click. @param patient the window may not be able to pass anything back, so there is no hurry: the player may paste it, see paste()
   * @returns the game that answered, with the open line to it
   */
  go(code, patient = false) {
    const host = `http://${addressOf(code)}:${PORT}`, url = () => `${host}/knock.html#${encodeURIComponent(JSON.stringify({ from: location.origin, offer: this.sdp }))}`;
    const win = this.win = open(this.sdp ? url() : 'about:blank', 'shaftermath-join', 'popup,width=440,height=280'); if (!win && !patient) { this.close(); return Promise.reject(new Error('The browser blocked the small window that finds your friend. Allow pop-ups for this page, and try again')); }
    const answer = new Promise((ok, no) => {
      this.off = no; this.paste = ok; this.ears = (e) => { if (e.origin === host && e.data?.knock) ok(e.data.knock); }; addEventListener('message', this.ears);
      if (!this.sdp) this.ready.then(() => { win.location = url(); }).catch(no); if (!patient) this.timer = setTimeout(() => no(new Error(AWAY)), WAIT);
    });
    return answer.then((d) => this.enter(d)).catch((e) => { this.close(); throw e; }).finally(() => this.hush());
  }
  async enter(d) {
    this.hush(); if (typeof d?.answer !== 'string' || !d.answer.startsWith('v=0')) throw new Error(typeof d?.error === 'string' ? d.error.slice(0, 160) : AWAY);
    const game = said(d); if (game.version !== VERSION) throw new Error('That game is a different version. Both of you: close the game and open it again');
    const trace = this.trace = new Trace('friend', game.name); trace.direct = true; trace.watch(this.pc);
    await this.pc.setRemoteDescription({ type: 'answer', sdp: d.answer }); trace.heed();
    await this.link.soon().catch(async () => { await trace.poll(); throw trace.fail(new Error('Found the game, but could not connect to it. Stay off guest networks, and turn off any VPN')); }); trace.end(true, 'Connected');
    return { ...game, line: this.link };
  }
  /** Puts the window and everything that waited for it away. */
  hush() { clearTimeout(this.timer); if (this.ears) removeEventListener('message', this.ears); this.ears = null; try { this.win?.close(); } catch { /* it has gone already */ } this.win = null; }
  close() { this.hush(); this.link.close(); this.off?.(new Error('Closed')); }
}
