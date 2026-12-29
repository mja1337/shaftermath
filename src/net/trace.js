// What happened while two browsers looked for each other, line by line, and the same in one plain sentence for the screen.
// Nobody can see from outside why a connection fails, so this is what a player can read, act on and copy.
import { isLocal } from './address.js';
import { machine } from './journal.js';
import { VERSION } from './pack.js';

const KEEP = 160, OFTEN = 5000, two = (n) => String(n).padStart(2, '0');
/** How long to wait before saying that something is wrong, in milliseconds: with nowhere to look, and with nothing coming back. */
const LOST = 6000, SILENT = 9000;
/** Somebody who is still there keeps trying, so after this long without another try from them they have gone. */
const LEFT = 7000;
/** An address as it may be shown. One that the whole internet can see stays out of it: the player may pass this on. */
const kind = (a) => (/\.local$/i.test(a) ? 'hidden' : isLocal(a) || /^(fe80|f[cd]..):/i.test(a) || /^(100|127)\./.test(a) ? 'near' : 'wide');
const ways = (sdp) => [...String(sdp || '').matchAll(/^a=candidate:\S+ \d+ (udp|tcp) \d+ (\S+) (\d+) typ (\S+)/gim)].filter((m) => m[1].toLowerCase() === 'udp').map((m) => ({ kind: kind(m[2]), at: m[2], port: m[3] }));
const list = (l) => (l.length ? l.map((w) => ({ hidden: 'a hidden name', near: `${w.at} port ${w.port}`, wide: 'an address the internet can see (not shown)' })[w.kind]).join(', ') : 'none');

/** This browser and system, as their own settings call them. */
export function here(nav = globalThis.navigator) {
  const ua = nav?.userAgent || '', ios = /iPhone|iPad|iPod/.test(ua) || (/Mac/.test(ua) && nav?.maxTouchPoints > 1);
  const app = nav?.brave ? 'Brave' : /Edg/.test(ua) ? 'Edge' : /OPR/.test(ua) ? 'Opera' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /CriOS|Chrome/.test(ua) ? 'Chrome' : /Safari/.test(ua) || ios ? 'Safari' : 'the browser';
  return { app, on: ios ? 'ios' : /Android/.test(ua) ? 'android' : /Windows/.test(ua) ? 'windows' : /Mac/.test(ua) ? 'mac' : 'other' };
}
/** Since version 17 an Android browser needs a permission of its own for this. Without it nothing goes out or comes in, and nothing says so. It is what stopped the first real phone. */
const nearby = (app) => `open Settings, Apps, ${app}, Permissions, Nearby devices, and choose Allow`;
/** An iPhone or iPad has no firewall to switch off, but these do the same to a game. Safari is part of the system, so it has no switch of its own for the first. */
const APPLE = { net: 'open Settings, Privacy & Security, Local Network, and switch on', vpn: 'Turn off any VPN or security app. They work like a firewall', lock: 'Settings, Privacy & Security, Lockdown Mode' };
/** What to do about a block: a phone first, because that is where it usually is. proven: somebody else has got in from here, so it is not this device, nor the Wi-Fi. */
function unblock(them, back, proven) {
  const { app, on } = here(), l = [], thing = /iPhone/.test(globalThis.navigator?.userAgent || '') ? 'iPhone' : 'iPad';
  if (proven) return [`Somebody else got in, so this device and the Wi-Fi are fine. It is something on ${them}`, `On an iPhone or iPad, ${APPLE.net} the browser. Then turn off any VPN or security app, and check that Lockdown Mode is off`, `On Android, ${nearby('the browser')}`, `Restart that device, and ${back}`];
  if (on === 'ios') {
    if (app !== 'Safari') l.push(`On this ${thing}, ${APPLE.net} ${app}`); l.push(`${APPLE.vpn}. One from work or school may have rules of its own`, `Check that ${APPLE.lock} is off`, `Restart this ${thing}, join the same Wi-Fi, not a guest network, and ${back}`);
    l.push(`Still nothing? Then it is ${them}. On Android, ${nearby('the browser')}`); return l;
  }
  if (on === 'android') l.push(`On this phone, ${nearby(app)}`, `Close ${app} completely, open the game again, and ${back}`);
  const iphone = `On an iPhone, ${APPLE.net} the browser, and turn off any VPN or security app`; l.push(on === 'android' ? `If ${them} is an Android phone as well, do the same there. ${iphone}` : `Look on ${them} first. On Android, ${nearby('the browser')}. ${iphone}`);
  if (on === 'mac') { l.push(`On this Mac, quit ${app} completely with Cmd and Q, then open it again`); if (app !== 'Safari') l.push(`Then open System Settings, Privacy & Security, Local Network, and switch on every ${app} in the list`); }
  if (on === 'windows') l.push(`On this computer, open Allow an app through Windows Firewall, and tick both boxes for ${app}`);
  l.push('Put both on the same Wi-Fi. Not a guest network, and no VPN. If a phone shares its hotspot, switch that on before you open the game'); if (on !== 'android') l.push(`Then ${back}`); return l;
}

/** The latest attempts, newest last. */
export const traces = [];
/** Everything there is to copy. */
export const report = () => [`Shaftermath, connection details. Version ${VERSION}`, machine(), ...traces.map((t) => t.text())].join('\n\n');

export class Trace {
  /** @param role 'host' or 'friend' @param name the other player, if known. direct: nobody has to pass anything on, as with six digits */
  constructor(role, name = '') {
    Object.assign(this, { role, name, direct: false, lines: [], changed: null, clock: () => Date.now(), ours: [], theirs: [], ice: 'new', conn: 'new', safe: '', doors: '', pairs: 0, sent: 0, heard: 0, asked: 0, askedAt: 0, overAt: 0, seen: new Map(), known: 0, lostAt: 0, tally: '', tallyAt: 0, over: '', won: false, last: '' });
    this.began = this.clock(); if (role === 'friend') this.keep(); this.note(role === 'host' ? 'Making an invitation' : 'Answering an invitation');
  }
  /** A host has an invitation ready for everybody who may still come. Those only count once somebody has answered. */
  keep() { if (traces.includes(this)) return; traces.push(this); if (traces.length > 6) traces.shift(); }
  get who() { return this.name ? `${this.name}’s device` : 'your friend’s device'; }
  get them() { return this.name || 'your friend'; }
  note(text) {
    const now = this.clock(), d = new Date(now); this.lines.push(`${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}  +${Math.round((now - this.began) / 1000)}s  ${String(text).replace(/\s+/g, ' ').slice(0, 400)}`);
    if (this.lines.length > KEEP) this.lines.splice(KEEP / 2, 1); this.tell();
  }
  tell() { try { this.changed?.(); } catch { /* the screen is not our problem */ } }
  text() { return [`${this.role === 'host' ? 'Hosting' : 'Joining'}${this.name ? `, with ${this.name}` : ''}: ${this.said}`, ...this.lines].join('\n'); }

  watch(pc) {
    if (!pc || this.pc) return this; this.pc = pc;
    for (const e of ['icegatheringstatechange', 'iceconnectionstatechange', 'connectionstatechange', 'signalingstatechange']) pc.addEventListener?.(e, () => this.heed());
    let n = 0; this.timer = setInterval(() => { if (this.known || n++ % 3 === 0) this.poll(); }, 1000); this.timer.unref?.(); this.heed();
    Promise.resolve(globalThis.navigator?.userAgentData?.getHighEntropyValues?.(['platformVersion'])).then((v) => { if (v?.platformVersion) this.note(`System: ${v.platform || ''} ${v.platformVersion}`); }).catch(() => {}); return this; // a browser says Android 10 for every phone, unless it is asked like this
  }
  /** Notes what has changed since the last look. */
  heed() {
    const { pc } = this; if (!pc || this.over) return;
    try {
      if (!this.ours.length && pc.iceGatheringState === 'complete' && pc.localDescription) { this.ours = ways(pc.localDescription.sdp); this.gathered = true; this.note(`This device can be found at: ${list(this.ours)}`); }
      if (!this.known && pc.remoteDescription?.sdp) { this.known = this.clock(); this.keep(); this.theirs = ways(pc.remoteDescription.sdp); this.note(`Their code says: ${list(this.theirs)}`); }
      const ice = pc.iceConnectionState || 'new', conn = pc.connectionState || 'new';
      if (ice !== this.ice) { this.ice = ice; if (/connected|completed/.test(ice) && ice !== 'disconnected') { this.lostAt = 0; this.heard ||= 1; } else if (/disconnected|failed/.test(ice)) this.lostAt ||= this.clock(); this.note(`Looking for a way: ${ice}`); }
      if (conn !== this.conn) { this.conn = conn; this.note(`Connection: ${conn}`); if (conn === 'closed') this.end(false, 'Closed on this device'); }
    } catch { /* an older browser may not have all of it */ }
  }
  /** A look at the numbers. The browser forgets a try that has failed, so they are added up here. */
  async poll() {
    if (this.over || !this.pc) return; this.heed(); let all; try { all = await this.pc.getStats(); } catch { return; } if (this.over) return;
    try {
      const doors = []; let safe = this.safe;
      all.forEach((s) => {
        if (s.type === 'candidate-pair') { const up = s.state === 'succeeded' ? 1 : 0; this.seen.set(s.id, [Number(s.requestsSent ?? 1), Number(s.responsesReceived ?? up), Number(s.requestsReceived ?? 0)]); }
        if (s.type === 'transport' && s.dtlsState) safe = s.dtlsState; if (s.type === 'data-channel') doors.push(`${s.label} ${s.state}`);
      });
      const sum = (i) => [...this.seen.values()].reduce((n, v) => n + v[i], 0), first = [this.heard, this.asked].map((n) => !n); this.pairs = this.seen.size; this.sent = sum(0); this.heard = Math.max(this.heard, sum(1)); const asked = sum(2); if (asked > this.asked) this.askedAt = this.clock(); this.asked = asked;
      const tally = `Tries sent ${this.sent}, answered ${this.heard}. Tries heard from them ${this.asked}`, now = this.clock(), news = (first[0] && this.heard) || (first[1] && this.asked);
      if (this.pairs && tally !== this.tally && (news || now - this.tallyAt >= OFTEN * (now - this.began > 60000 ? 4 : 1))) { this.tally = tally; this.tallyAt = now; this.note(tally); }
      if (safe !== this.safe) { this.safe = safe; this.note(`Encrypted line: ${safe}`); } const d = doors.sort().join(', '); if (d !== this.doors) { this.doors = d; this.note(`Channels: ${d}`); }
      if (this.said !== this.last) { this.last = this.said; this.tell(); }
    } catch { /* never in the way of the game */ }
  }
  /** It is over, one way or the other. */
  end(won, why) { if (this.over) return; this.won = won; this.overAt = this.clock(); this.over = why; this.stop(); this.note(why); if (!won) this.note(`In short: ${this.said}`); }
  /** Did not get in, for the reason in e. Gives e back with this log on it. */
  fail(e) { this.keep(); this.end(false, e?.message || String(e)); if (e && typeof e === 'object') e.trace = this; return e; }
  stop() { clearInterval(this.timer); }

  /** Which of the ways it can go this is. It stays what it was when it ended. */
  get case() {
    const now = this.overAt || this.clock(); if (this.won) return 'in'; const t = this.known ? now - this.known : 0, over = Boolean(this.over), up = this.safe === 'connected' || /a open/.test(this.doors);
    if (this.refused) return 'refused'; if (this.gathered && !this.ours.length) return 'nowhere';
    if (!this.known) return this.asked ? 'found' : this.gathered ? 'ready' : 'start';
    if (up) return over ? 'dumb' : 'talk'; if (this.lostAt && this.heard && (over || now - this.lostAt > LOST)) return 'gone';
    if (this.heard) return this.role === 'friend' && !this.direct ? 'reached' : over || t > 15000 ? 'dumb' : 'talk';
    if (this.asked) return !over && t <= SILENT ? 'look' : now - this.askedAt > LEFT ? 'left' : 'oneway'; if (!this.pairs && this.theirs.length && this.theirs.every((w) => w.kind === 'hidden')) return over || t > LOST ? 'hidden' : 'look';
    return over || t > SILENT ? 'blocked' : 'look';
  }
  /** Somebody else has got in since this page was opened. */
  get proven() { return this.role === 'host' && traces.some((t) => t !== this && t.won); }
  get state() { return { in: 'good', reached: 'good', found: 'good', start: 'wait', ready: 'wait', look: 'wait', talk: 'wait' }[this.case] || 'bad'; }
  get said() {
    const { who, them } = this, Who = who[0].toUpperCase() + who.slice(1), Them = them[0].toUpperCase() + them.slice(1), waiting = this.role === 'friend' && !this.direct && !this.over;
    return { in: `Connected to ${who}`, start: 'Getting ready', ready: this.role === 'host' ? `Waiting for a reply from ${them}` : `Waiting for ${them}`, found: `${Who} can reach this one. Now it needs the code from their screen`, look: `Looking for ${who}`, talk: `${Who} answers. Connecting`,
      reached: `${Who} answers. Waiting for ${them} to scan your code or open your link`, dumb: `${Who} answers, but the game on it does not`, gone: `${Who} answered, and then stopped`, refused: this.over, nowhere: 'This device is not on a network',
      left: `${Who} was there, and then stopped. The page was closed, or the screen went off`, oneway: `${Who} can be heard here, but it does not hear this one`, hidden: `The code from ${them} does not say where their device is`, blocked: waiting ? `Nothing comes back from ${who} yet. Something may be blocking it` : `Nothing comes back from ${who}. Something is blocking it` }[this.case].replace(/^Your friend’s device/, Them === 'Your friend' ? 'Your friend’s device' : Who);
  }
  get tips() {
    const { who, them, role } = this, back = role === 'friend' && !this.direct ? `scan the code on ${this.name ? `${them}’s` : 'their'} screen again` : 'use a new code or link'; if (this.state !== 'bad') return [];
    return { left: [`Ask ${them} to keep the page open and the screen on`, role === 'friend' ? 'Then scan the code on their screen again' : 'Then let them scan the new code'], nowhere: ['Join the Wi-Fi on this device, then try again'], refused: [], gone: [`Check that the game is still open on ${who}, and that its screen is on`, role === 'friend' ? `Then scan the code that is on the screen of ${them} now` : 'Then let them scan the new code'],
      hidden: role === 'host' ? ['Turn on the camera on this screen first', 'Then let them scan the new code. It says where this device is'] : [`Ask ${them} to turn on the camera, under Play with friends`, 'Then scan the new code on their screen. The old one will not work'],
      dumb: ['Close the game on both devices and open it again', 'Then use a new code or link'], oneway: unblock(who, back, this.proven), blocked: unblock(who, back, this.proven) }[this.case];
  }
}
