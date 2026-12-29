// Runs duels from the host's computer: who was asked, who said yes, who is still standing, and who has won.
import { ARENA } from '../game/mapgen.js';
import { DUEL, news, nameOf } from '../game/duel.js';
import * as K from './pack.js';
import { SEATS } from './digits.js';

export class Referee {
  constructor(party) { this.party = party; this.bout = null; this.wins = {}; this.n = 0; }
  get G() { return this.party.G; }
  to(seat, ...m) { if (seat === 0) news(this.G, m); else { const a = this.party.team.get(seat); if (a) this.party.say(a, 'duel', ...m); } }
  everyone(...m) { for (const s of [...this.party.team.keys(), 0]) this.to(s, ...m); }

  hear(seat, [what, ...d]) {
    const b = this.bout;
    if (what === 'ask') this.ask(seat, d[0]);
    else if (!b || d[0] !== b.id) return;
    else if (what === 'answer' && b.phase === 'ask' && b.asked.includes(seat)) this.answer(seat, d[1] === true);
    else if (what === 'cancel' && b.phase === 'ask' && seat === b.by) this.call(`${nameOf(this.G, seat)} called off the duel`);
    else if (what === 'out' && b.phase === 'fight') this.out(seat, K.int(d[1], -1, SEATS - 1));
  }
  ask(by, seats) {
    if (this.bout) { this.to(by, 'waiting', 0, [], [], []); this.to(by, 'off', this.bout.phase === 'ask' ? 'Someone has already called a duel' : 'There is a duel on. Wait for it to finish'); return; }
    const asked = [...new Set(Array.isArray(seats) ? seats.map((s) => K.int(s, 0, SEATS - 1)) : [])].filter((s) => s !== by && (s === 0 || this.party.team.has(s))); if (!asked.length) return;
    this.bout = { id: ++this.n, by, asked, yes: [by], no: [], phase: 'ask', t: DUEL.ask + 1 }; this.tellAsker();
    for (const s of asked) this.to(s, 'asked', this.bout.id, by, asked);
  }
  tellAsker() { const b = this.bout; if (b) this.to(b.by, 'waiting', b.id, b.asked, b.yes, b.no); }
  answer(seat, yes) {
    const b = this.bout; if (b.yes.includes(seat) || b.no.includes(seat)) return; (yes ? b.yes : b.no).push(seat);
    if (yes) this.to(seat, 'waiting', b.id, b.asked, b.yes, b.no); this.tellAsker(); if (b.yes.length + b.no.length > b.asked.length) this.start();
  }
  /** Ends it before it began. */
  call(why) { const b = this.bout; this.bout = null; for (const s of new Set([b.by, ...b.asked])) this.to(s, 'off', why); }
  start() {
    const b = this.bout; if (b.yes.length < 2) { this.call('Nobody took up the challenge'); return; }
    Object.assign(b, { phase: 'fight', t: DUEL.count + 0.6 + DUEL.limit, up: new Set(b.yes) }); const seed = 1 + Math.floor(Math.random() * 2 ** 30);
    this.party.note(`Duel: ${b.yes.map((s) => nameOf(this.G, s)).join(', ')}`); this.party.views.delete(ARENA); this.everyone('start', b.id, b.yes, seed);
  }
  out(seat, by) { const b = this.bout; if (!b.up.delete(seat)) return; for (const s of b.yes) this.to(s, 'fell', seat, by); if (b.up.size < 2 && this.bout === b) this.finish([...b.up][0] ?? -1); }
  finish(seat, late = false) { this.party.note(`Duel over: ${seat >= 0 ? `${nameOf(this.G, seat)} won` : 'nobody won'}`); this.bout = null; if (seat >= 0) this.wins[seat] = (this.wins[seat] || 0) + 1; this.everyone('won', seat, this.wins[seat] || 0, late); }
  /** Someone left the game. */
  gone(seat) {
    const b = this.bout; delete this.wins[seat]; if (!b) return;
    if (b.phase === 'fight') this.out(seat, -1); else if (seat === b.by) this.call('The challenger left'); else { b.asked = b.asked.filter((s) => s !== seat); b.yes = b.yes.filter((s) => s !== seat); b.no = b.no.filter((s) => s !== seat); if (!b.asked.length || b.yes.length + b.no.length > b.asked.length) this.start(); else this.tellAsker(); }
  }
  tick(dt) {
    const b = this.bout; if (!b || (b.t -= dt) > 0) return; if (b.phase === 'ask') { this.start(); return; }
    const { G } = this, life = (s) => (s === 0 ? G.p.life / G.S.maxLife : this.party.team.get(s)?.p.life || 0), l = [...b.up].sort((x, y) => life(y) - life(x)); this.finish(Math.abs(life(l[0]) - life(l[1])) < 0.01 ? -1 : l[0], true);
  }
}
