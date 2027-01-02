// Co-op. Everyone runs their own character in their own browser, so moving, aiming and menus never wait for anyone.
// The host's browser also runs the monsters, on every floor that has a player on it, and passes messages between the others.
import { AIDS, blinded, stood } from '../game/forms.js';
import { makeRoom } from '../game/arrive.js';
import { FOLK } from '../data/folk.js';
import { nth, DEEPEST, floorLabel, FIRST } from '../data/depth.js';
import { sumOn } from '../data/overtime.js';
import { owing } from '../game/overtime.js';
import * as FX from '../game/fx.js';
import { shoot, lob, blastPlayers, surge, hurtPlayer, hurtPet, wound } from '../game/combat.js';
import { switchOff, SWITCHES } from '../game/traps.js';
import { setClock, keepTime } from '../game/office.js';
import { stamped, pass } from '../game/staff.js';
import { CYCLE, MOTIONS, VOTE } from '../data/office.js';
import { swarm, showMonsters, heedMonster } from '../game/monsters.js';
import { hear } from '../game/senses.js';
import { tickJob, heedJob, wanted } from '../game/contract.js';
import { LOUDEST } from '../data/senses.js';
import { rollDrops } from '../game/loot.js';
import { autoPlace } from '../game/grid.js';
import { itemName, itemColor } from '../game/items.js';
import { cleanDead } from '../game/hero.js';
import { FLOORS, ARENA } from '../game/mapgen.js';
import { news, struck, giveBack, goHome } from '../game/duel.js';
import { Referee } from './referee.js';
import { SEATS } from './digits.js';
import { SCENERY } from '../data/scenery.js';
import { nearestFree } from '../game/path.js';
import { HEARD } from '../game/world.js';
import { outdated, training } from '../game/skully.js';
import { creak, dugOut, land, slump, raise, standing } from '../game/seam.js';
import { clearFall, letGo, loosen, paid } from '../game/hewer.js';
import { BRING, HEWER, HOOK } from '../data/hewer.js';
import { bless } from '../game/shrines.js';
import { blow, pull } from '../game/memos.js';
import { boils, heedSteam, passed, vent } from '../game/kettle.js';
import { VALVE } from '../data/kettle.js';
import { KINDS } from '../game/traps.js';
import { fitted } from '../game/stokers.js';
import { sfx } from '../core/audio.js';
import { angleDiff, clamp } from '../core/util.js';
import { MOTES, TALK } from '../data/motes.js';
import { hears, may, show } from '../game/talk.js';
import * as K from './pack.js';

/** Seconds between position updates, how long a move between two of them takes, and how long a silent player is kept. */
/** Everybody's number: the host is 0. */
const PLACES = Array.from({ length: SEATS }, (_, i) => i);
const TICK = 0.05, GLIDE = 0.065, SILENT = 300, LAST = 1.5; // SILENT: seconds a player may be away (e.g. phone backgrounded) before removal; LAST: seconds with everybody down before a Hardcore team is lost
/** Seconds between looks at whether everyone sees the same floor, how many looks in a row have to find the same difference, and how soon a floor may be sent again. */
const LOOK = 4, SURE = 3, MEND = 20;
/** Seconds between lines in the log about how the connection is doing. */
const REPORT = 10;

/** A floor's name in the middle of a sentence. */
const lower = (f) => (nth(f) ? floorLabel(f) : `floor ${f}`);
/** Scenery that a teammate's shots can break. */
const breaks = (o) => o.breakable || Boolean(SCENERY[o.type]);
/** What a player does to a floor that stays done. */
const LASTING = ['broke', 'opened', 'shrine', 'off', 'fuse', 'valve'];

const step = (o, dt) => {
  if (o.tx === undefined) return;
  const k = Math.min(1, dt / Math.max(dt, o.due)); o.due -= dt;
  o.x += (o.tx - o.x) * k; o.y += (o.ty - o.y) * k; o.face += angleDiff(o.face, o.tface) * k; o.walk += (o.twalk - o.walk) * k;
};

class Party {
  constructor(G, me) {
    this.G = G; this.me = me; this.team = new Map(); this.stream = []; this.clock = 0; this.lookT = 0; this.look = '';
    this.wire = (...e) => { if (this.team.size) this.stream.push(K.neat(e)); };
  }
  get size() { return this.team.size + 1; }
  /** How long frames took since the last time this was asked: usual and worst, in milliseconds. main.js counts them. */
  pace() { const q = this.G.pace; if (!q?.n) return [0, 0]; const l = [Math.round(q.sum / q.n), Math.round(q.worst)]; this.G.pace = null; return l; }
  wireFor() { return this.wire; }
  setAlly(seat, look) {
    const old = this.team.get(seat), was = old?.hero.level, a = old || { seat, floor: -1, sub: 0, quiet: 0, q: [], pets: [], p: { x: 0, y: 0, r: 0.3, face: 0, walk: 0, moving: false, act: null, hurt: 0, barrier: 0, barrierMax: 1, dead: false, life: 1, rv: 0, lit: 0, glow: 1, shown: 0, seat } };
    this.team.set(seat, Object.assign(a, look)); if (!old && this.G.level) this.G.gates(); if (!old) this.G.message(`${a.hero.name} joined the shift`, '#9fe8ff'); else if (a.hero.level > was) this.rose(a);
    return a;
  }
  /** Somebody else reached a new level. You hear it wherever they are, and see it if they are on your floor. */
  rose(a) { if (a.floor === this.G.level.floor && !a.p.dead) FX.glory(this.G, a.p); this.G.message(`${a.hero.name} reached level ${a.hero.level}`, '#ffe45c'); sfx('rise_far'); }
  /** A teammate does one of the gestures on the ring, or says something. */
  moted(seat, i, n) { const a = this.team.get(seat); if (a && Number.isInteger(i) && MOTES[i]) show(this.G, a, i, K.int(n, 0, 99), a.floor); }
  said(seat, v) { const a = this.team.get(seat), text = K.line(v); if (a && text) hears(this.G, a, text, a.floor); }
  dropAlly(seat) { const a = this.team.get(seat); if (!a) return; this.team.delete(seat); delete this.G.portals[seat]; this.G.gates(); this.settle(); this.G.message(`${a.hero.name} left`, '#ffcf8a'); }
  settle() { this.G.allies = [...this.team.values()].filter((a) => a.floor === this.G.level.floor); }
  arrived() { this.settle(); }
  glide(dt) {
    for (const a of this.team.values()) {
      step(a.p, dt); a.p.hurt = Math.max(0, a.p.hurt - dt); a.p.glow = clamp(a.p.glow + (a.p.lit > 0 ? dt : -dt) * 4, 0, 1); if (a.p.act) a.p.act.t += dt;
      for (const t of a.pets) { step(t, dt); t.flash = Math.max(0, t.flash - dt); t.shot = Math.max(0, (t.shot || 0) - dt); }
    }
  }
  /** True when your own gear or level looks different from what the others last saw. */
  newLook(dt) {
    if ((this.lookT -= dt) > 0) return null; this.lookT = 0.5;
    const look = K.packLook(this.G.hero), s = JSON.stringify(look); if (s === this.look) return null; this.look = s; return look;
  }
  monster(id) { return id ? this.G.level.mons.find((m) => m.id === id) || null : null; }

  /** Shows what a teammate or the swarm just did on this floor. */
  play(batch) {
    const { G } = this, L = G.level;
    for (const e of Array.isArray(batch) ? batch.slice(0, 2000) : []) {
      if (!Array.isArray(e)) continue;
      const [k, ...a] = e;
      if (Object.hasOwn(K.EFFECTS, k)) { if (G.fx.length < 700) FX[k](G, ...K.EFFECTS[k](...a)); continue; }
      switch (k) {
        case 'sfx': { if (HEARD.test(a[0])) sfx(a[0], a[1] === null ? undefined : K.num(a[1], 0, 1), 0.8, { x: K.num(a[2], 0, 200), y: K.num(a[3], 0, 200) }); break; }
        case 'shoot': shoot(G, { ...K.cleanShot(a[0]), team: a[0]?.dmg ? 'm' : 'x', dmg: K.cleanDmg(a[0]?.dmg), src: this.monster(a[0]?.id) }); if (L.arena) { const b = L.projs.at(-1); for (const m of L.mons) if (Math.hypot(m.x - b.x, m.y - b.y) < 1.1) b.hits.add(m); } break; // in a duel, it starts inside whoever fired it
        case 'lob': lob(G, { ...K.cleanLob(a[0]), land() {} }); break;
        case 'area': L.areas.push(K.cleanArea(a[0])); break;
        case 'blast': blastPlayers(G, K.num(a[0]), K.num(a[1]), K.num(a[2], 0, 6), K.cleanDmg(a[3]), this.monster(a[4])); break;
        case 'surge': surge(G, K.cleanDmg(a[0]), this.monster(a[1]), true); break;
        case 'tide': if (!G.auth) { L.tide = K.int(a[0], 0, 2); L.mapDirty = true; } break;
        case 'clock': if (!G.auth && L.clock >= 0) setClock(G, K.num(a[0], 0, CYCLE - 0.001), a[1] === true); break;
        case 'stamp': if (a[0] === this.me) stamped(G); break;
        case 'motion': if (!G.auth && Object.hasOwn(MOTIONS, a[0]) && a[1]) pass(G, a[0], K.num(a[1], 0, VOTE.last)); break;
        case 'sop': outdated(G, K.int(a[0], 1, 2), this.monster(a[1])); break;
        case 'train': if (!G.auth) training(G, K.num(a[0], 0, 200), K.num(a[1], 0, 200), K.num(a[2], 0.5, 6, 1.35), K.num(a[3], 0.5, 6), this.monster(a[4])); break;
        case 'banner': G.banner(K.text(a[0], 40) || null, K.text(a[1], 80), K.hue(a[2])); break;
        case 'alert': { const m = this.monster(a[0]); if (m) m.alertT = G.time; break; }
        case 'shake': G.shake = Math.max(G.shake, K.num(a[0], 0, 20)); break;
        case 'aid': if (!G.p.dead && !G.duel && Math.hypot(K.num(a[0]) - G.p.x, K.num(a[1]) - G.p.y) < K.num(a[2], 0, 12)) { if (a[3] === 'rally') stood(G, K.num(a[4], 1, 60), K.cleanStats(a[5])); else if (typeof a[3] === 'string' && Object.hasOwn(AIDS, a[3])) G.buff(a[3], K.num(a[4], 0.1, 2), K.cleanStats(a[5])); } break;
        case 'grit': if (Array.isArray(a[0])) blinded(G, a[0].slice(0, 16).map((id) => this.monster(id)), true); break; // a Hewer has kicked stones in their eyes
        case 'broke': { const o = L.objs.find((x) => x.i === a[0] && breaks(x)), was = o?.type; if (o) { G.clearProp(o); if (was === 'crate') G.scatter(rollDrops('crate', L.mlvl, G.luck()), o.x, o.y); else G.spoils(was, o); } break; }
        case 'dent': { const o = L.objs.find((x) => x.i === a[0] && SCENERY[x.type]); if (o) { o.hp = K.num(a[1], 0.01, 20, 1); o.hitT = G.time; } break; }
        case 'task': if (!G.auth) heedJob(G, a.map((v) => (typeof v === 'boolean' ? v : K.num(v, 0, 1e3)))); break;
        case 'creak': if (!G.auth) creak(G, K.num(a[0], 0, 200), K.num(a[1], 0, 200), K.num(a[2], 0.5, 4, 2), false, K.num(a[3], 0.3, 4, 1.35), K.int(a[4], 0, 3)); break;
        case 'fall': if (!G.auth && Array.isArray(a[3])) land(G, { x: K.num(a[0], 0, 200), y: K.num(a[1], 0, 200), r: K.num(a[2], 0.5, 4, 2), by: K.int(a[5], 0, 3) }, a[3].slice(0, 40).filter((i) => Number.isInteger(i) && i >= 0 && i < L.w * L.h), K.int(a[4], 0, 1e9), a[6] === 1); break;
        case 'slump': { const q = !G.auth && L.piles.find((o) => standing(o) && (o.y | 0) * L.w + (o.x | 0) === a[0]); if (q) slump(G, q); break; }
        case 'raise': { const o = !G.auth && L.objs.find((x) => x.i === a[0]); if (o) raise(G, o); break; }
        case 'loose': loosen(G, this.monster(a[0]), true); break; // a Hewer has opened its armour
        case 'off': if (Number.isInteger(a[0])) switchOff(G, L.traps[a[0]]); break; // an Engineer has seen to a trap
        case 'opened': { const o = L.objs.find((x) => x.i === a[0] && x.type === 'chest' && !x.open); if (o) G.openChest(o); break; }
        case 'shrine': { const o = L.objs.find((x) => x.i === a[0] && x.type === 'shrine'); if (o) bless(G, o); break; }
        case 'psi': if (!G.auth) heedSteam(G, K.num(a[0], 0, 100), K.num(a[1], 0, 60), K.num(a[2], 0, 60)); break;
        case 'valve': { const o = L.objs.find((x) => x.i === a[0] && x.type === 'relief'); if (o) vent(G, o); break; }
        case 'show': if (!G.auth && Number.isInteger(a[0])) passed(G, a[0]); break;
        case 'fitted': if (!G.auth && boils(L)) for (const q of Array.isArray(a[0]) ? a[0].slice(0, 12) : []) if (Array.isArray(q) && KINDS[q[0]] && L.traps.length < 80) fitted(G, { kind: KINDS[q[0]], x: K.num(q[1], 0, L.w), y: K.num(q[2], 0, L.h), r: K.num(q[3], 0.2, 3, 1), beat: K.num(q[4], 0, 1), read: true }); break;
        case 'fuse': { const o = L.objs.find((x) => x.i === a[0] && x.type === 'fusebox'); if (o) pull(G, o); break; }
        default:
      }
    }
  }

  // ---------- things dropped from a bag ----------
  show(sid, it, x, y) { this.G.scatter([{ kind: 'item', it }], x, y, { sid }); }
  hide(sid) { const L = this.G.level; for (const g of L.items) if (g.sid === sid) g.gone = true; L.items = L.items.filter((g) => g.sid !== sid); }
  gain(it) {
    const { G } = this;
    if (!G.wear(it)) { if (!autoPlace(G.hero.inv, it)) { this.drop(it, G.p.x, G.p.y); G.bagFull(); return; } G.got(it); G.message(`Picked up ${itemName(it)}`, itemColor(it)); sfx('pickup'); }
    G.ui.changed?.(); G.save();
  }
}

// ---------- the host ----------

export class Host extends Party {
  constructor(G) { super(G, 0); this.views = new Map(); this.was = new Map(); this.callers = []; this.ref = new Referee(this); this.journal = null; this.reportT = REPORT; }
  /** Writes a line in the log, if one is being kept. */
  note(text) { this.journal?.add(text); }
  oops(e) { this.note(`ERROR on the host's computer: ${e?.stack || e}`); }
  /** What you do about a duel goes to the referee, and hits go to whoever they landed on. */
  duel(...m) { this.ref.hear(0, m); }
  smack(seat, ...hit) { this.pass(0, seat, hit); }
  pass(from, to, hit) { if (this.ref.bout?.phase !== 'fight') return; if (to === 0) struck(this.G, [from, K.int(hit[0], 0, 1e9), hit[1], hit[2], hit[3]]); else { const a = this.team.get(to); if (a) this.say(a, 'smack', from, ...K.neat(hit)); } }
  /** Someone has connected and is about to say who they are. */
  knock(link) { this.callers.push({ link, t: 0 }); }
  wireFor(v) { return v === this.G ? this.wire : v.out; }
  say(a, ...m) { a.q.push(m); }
  all(m, except) { for (const a of this.team.values()) if (a !== except) a.q.push(m); }
  on(floor, m, except) { for (const a of this.team.values()) if (a.sub === floor && a !== except) a.q.push(m); }
  tell(kind, d) { if (kind === 'beacon') this.all(['beacon', 0, d]); else this.all([kind, d]); }
  mote(i, n) { this.all(['mote', 0, i, n]); }
  chat(text) { this.all(['chat', 0, text]); }
  /** Sends someone the floor they are on again, as it is now. */
  resend(a) { const L = this.view(a.sub).level; this.say(a, 'mend', K.packFloor(L, true), [...(L.ground || [])].map(([sid, g]) => [sid, g.it, g.x, g.y]), K.packRun(this.G.run)); }

  /** A floor as the rules see it. For one without the host on it, a stand-in that has no player of its own. */
  view(floor) {
    const { G } = this; if (floor === G.level.floor) return G;
    let v = this.views.get(floor);
    if (!v) {
      v = Object.assign(Object.create(G), { level: G.floorAt(floor), here: false, p: { dead: true, x: -99, y: -99, r: 0.3 }, pets: [], fx: [], floats: [], timers: [], allies: [], crew: [], shake: 0, flow: null, flowAt: '', lastHit: null, spot: { x: 0, y: 0 }, stream: [], banner() {}, message() {}, rumble() {} });
      v.out = (...e) => v.stream.push(K.neat(e)); this.views.set(floor, v);
    }
    return v;
  }
  within(v, fn) { v.live(true); try { fn(); } finally { v.live(false); } }

  welcome(c, [kind, version, d]) {
    const { G } = this, look = kind === 'hi' && K.cleanLook(d);
    for (const a of [...this.team.values()]) if (look && a.quiet > 1.5 && a.hero.name === look.hero.name && a.hero.cls === look.hero.cls) this.lose(a, 'came back, so their old place was cleared'); // back after a crash, so what is left of them makes way
    const was = look && this.was.get(`${look.hero.name}|${look.hero.cls}`), seat = was && !this.team.has(was.seat) ? was.seat : PLACES.slice(1).find((s) => !this.team.has(s));
    const no = version !== K.VERSION ? 'That game is a different version. Both of you: close the game and open it again.' : G.wiped ? 'That whole team was lost to the mine.' : !look ? 'That character could not be read.' : !seat || this.size >= SEATS ? `That game is full. ${SEATS} can play.` : look.hero.hardcore !== Boolean(G.hero.hardcore) ? `That is a ${G.hero.hardcore ? 'Hardcore' : 'normal'} game, so you need a ${G.hero.hardcore ? 'Hardcore' : 'normal'} character.` : null;
    if (no) { this.note(`Turned ${look ? look.hero.name : 'somebody'} away: ${no}`); c.link.send([['no', no]]); setTimeout(() => c.link.close(), 500); return; }
    const q = was && was.run === G.run.seed ? was.q : null; if (q) G.portals[seat] = q; // a phone that dropped out gets its colour and its open beacon back
    c.link.send([['welcome', { seat, run: K.packRun(G.run), team: [[0, K.packLook(G.hero)], ...[...this.team.values()].map((a) => [a.seat, K.packLook(a.hero)])], portals: K.neat(G.portals) }]]);
    this.all(['ally', seat, K.packLook(look.hero)]); if (q) { G.setPortal(seat, q); this.all(['beacon', seat, q]); } Object.assign(this.setAlly(seat, look), { link: c.link, owed: new Map(), gap: 0, rtt: 0, off: null, same: null, mended: -99 }); c.link.heavy = (kind, size) => this.note(`ERROR: a '${kind}' message to ${look.hero.name} is ${Math.round(size / 1024)} KB, which is far too big`); this.note(`${look.hero.name} joined: level ${look.hero.level} ${look.hero.cls}, seat ${seat}. ${this.size} playing`);
  }
  lose(a, why = 'removed') {
    if (!this.team.has(a.seat)) return; if (!a.p.dead) this.spared = true; this.note(`${a.hero.name} is out of the game: ${why}. They were ${a.sub ? `on ${lower(a.sub)}` : 'in town'}`); a.link.close(); this.was.set(`${a.hero.name}|${a.hero.cls}`, { seat: a.seat, q: this.G.portals[a.seat], run: this.G.run.seed }); this.dropAlly(a.seat); this.all(['left', a.seat]); this.ref.gone(a.seat);
    for (const { it, floor, x, y } of a.owed.values()) if (this.G.levels[floor]) this.place(floor, it, x, y); // they never got it, so it goes back where it was
  }

  receive() {
    for (const c of this.callers) { const l = c.link.drain(); if (l.length) { c.done = true; this.welcome(c, l[0]); if (l.length > 1) c.link.inbox.unshift(...l.slice(1)); } }
    this.callers = this.callers.filter((c) => !c.done && !c.link.closed && (c.t += 1) < 18000); // about five minutes, for somebody who has a character to pick or to make
    for (const a of [...this.team.values()]) {
      for (const m of a.link.drain()) { a.gap = Math.max(a.gap, a.quiet); a.quiet = 0; try { this.hear(a, m); } catch (e) { console.error(e); this.note(`ERROR at '${m[0]}' from ${a.hero.name}: ${e?.stack || e}`); if (m[0] === 'go') this.say(a, 'shut'); } if (!this.team.has(a.seat)) break; } // one bad message must not lose the rest
      if (a.link.closed || a.quiet > SILENT) this.lose(a, a.link.closed ? 'the connection closed' : `nothing heard for ${SILENT} seconds`);
    }
  }
  hear(a, [kind, ...d]) {
    const { G } = this;
    switch (kind) {
      case 'now': if (d[0]?.f === a.sub && Array.isArray(d[0].b)) { const was = a.p.dead; K.heedBody(a, d[0].b, GLIDE, a.floor !== a.sub); a.body = d[0].b; a.floor = a.sub; if (a.p.dead !== was && a.sub !== ARENA) this.note(`${a.hero.name} is ${was ? 'back up' : 'down'}, on ${a.sub ? lower(a.sub) : 'town'}`); if (a.p.dead && !was && a.sub !== ARENA && G.run.daily && !G.run.finish) G.run.deaths++; } break;
      case 'look': { const look = K.cleanLook(d[0]); if (look) { this.setAlly(a.seat, look); this.all(['ally', a.seat, K.packLook(look.hero)], a); } break; }
      case 'go': {
        const f = K.floor(d[0]), gaveUp = a.p.dead && nth(a.sub) && !f; if (f !== ARENA && !G.reachable(f)) { this.note(`${a.hero.name} wanted ${lower(f)}, but it is shut`); this.say(a, 'shut'); if (a.sub && a.sub !== ARENA) this.resend(a); /* they have not been listening while they waited */ break; }
        const L = G.floorAt(f), via = Array.isArray(d[2]) ? { x: K.num(d[2][0], 1, L.w), y: K.num(d[2][1], 1, L.h) } : d[2]; a.p.stamped = 0; if (f && f !== ARENA) makeRoom(L, via, this.who(f, a), G.time); this.note(`${a.hero.name} goes ${f === ARENA ? 'to a duel' : f ? `to ${lower(f)}` : 'to town'}`); a.sub = f; a.floor = -1; a.off = a.same = null; this.settle(); if (gaveUp) G.fallen(a.seat);
        this.say(a, 'floor', f && f !== ARENA ? K.packFloor(L, d[1] === true) : { floor: 0 }, [...(L.ground || [])].map(([sid, g]) => [sid, g.it, g.x, g.y])); break; }
      case 'fx': {
        const batch = Array.isArray(d[0]) ? d[0] : [];
        if (a.sub === G.level.floor) this.play(batch); else for (const e of batch) if (Array.isArray(e) && e[0] === 'area' && e[1]?.foe > 0) this.view(a.sub).level.areas.push(K.cleanArea(e[1])); /* fire that burns monsters */ else if (Array.isArray(e) && LASTING.includes(e[0])) { const v = this.view(a.sub); if (e[0] === 'off') { const q = Number.isInteger(e[1]) && v.level.traps[e[1]]; if (q && SWITCHES.includes(q.kind)) q.off = true; continue; } const o = v.level.objs.find((x) => x.i === e[1]); if (o && e[0] === 'broke' && breaks(o)) v.clearProp(o); else if (o?.type === 'fusebox') pull(v, o); else if (o?.type === 'relief') vent(v, o); /* and everybody there hears what it did to the pressure */ else if (o?.type === 'chest' || o?.type === 'shrine') o.open = true; }
        this.on(a.sub, ['fx', batch], a); break;
      }
      case 'hurt': {
        if (!a.sub) break; const v = this.view(a.sub), m = v.level.mons.find((x) => x.id === d[0]); if (!m) break;
        this.within(v, () => { v.spot = m; wound(v, m, K.num(d[1], 0), { stun: K.num(d[2], 0, 10), freeze: K.num(d[3], 0, 10), slow: K.num(d[4], 0, 10), knock: d[7] ? { x: K.num(d[5], -1, 1), y: K.num(d[6], -1, 1), d: K.num(d[7], 0, 2) } : null, pull: d[8] && Math.hypot(K.num(d[8]) - m.x, K.num(d[9]) - m.y) < HOOK.range + 3 ? { x: K.num(d[8]), y: K.num(d[9]) } : null }, a.seat); }); break;
      }
      case 'noise': { // only from somewhere near them
        const e = Array.isArray(d[0]) ? d[0] : [], x = K.num(e[0], 0, 200), y = K.num(e[1], 0, 200); if (!a.sub || a.sub === ARENA || Math.hypot(x - a.p.x, y - a.p.y) > 18) break;
        const v = this.view(a.sub); this.within(v, () => hear(v, x, y, K.num(e[2], 0, LOUDEST))); break;
      }
      case 'dig': { // a Hewer has cleared what came down: only stones they are standing at, and a fall is worth something once
        if (!a.sub || a.sub === ARENA || a.hero.cls !== HEWER) break; const v = this.view(a.sub), q = v.level.piles.find((o) => o.f === d[0] && d[0] > 0 && standing(o) && Math.hypot(o.x - a.p.x, o.y - a.p.y) < 3); if (!q) break;
        let xp = 0; this.within(v, () => { xp = clearFall(v, q.f); }); this.say(a, 'dug', q.x, q.y, K.neat(xp)); break;
      }
      case 'bring': { // a Hewer pulls down a piece of roof: only close to them, and no more often than the skill allows
        const e = Array.isArray(d[0]) ? d[0] : [], x = K.num(e[0], 0, 200), y = K.num(e[1], 0, 200); if (!a.sub || a.sub === ARENA || a.hero.cls !== HEWER || Math.hypot(x - a.p.x, y - a.p.y) > BRING.range + 3 || !may(a.brought ||= [], G.time, 2, 5)) break;
        const v = this.view(a.sub); this.within(v, () => letGo(v, x, y, K.int(e[2], 0, 2))); break;
      }
      case 'ram': { // a Hewer ran through a stone: only one they are at
        if (!a.sub || a.sub === ARENA || a.hero.cls !== HEWER) break; const v = this.view(a.sub), q = v.level.piles.find((o) => standing(o) && (o.y | 0) * v.level.w + (o.x | 0) === d[0] && Math.hypot(o.x - a.p.x, o.y - a.p.y) < 5); if (q) this.within(v, () => dugOut(v, q)); break;
      }
      case 'job': { // they started a pump or took a box: only if they are standing at it
        if (!a.sub || a.sub === ARENA) break; const T = this.view(a.sub).level.task, o = T?.at; if (!o || T.done || o.i !== d[0] || !wanted(o) || Math.hypot(o.x - a.p.x, o.y - a.p.y) > 4) break;
        T.ask = true; break;
      }
      case 'saved': { // they reached somebody who was walled in: only if they are standing there
        if (!a.sub || a.sub === ARENA) break; const o = this.view(a.sub).level.objs.find((q) => q.lost && q.npc === d[0]); if (!o || Math.hypot(o.x - a.p.x, o.y - a.p.y) > 4) break;
        G.saved(o.npc); this.all(['saved', o.npc], a); break;
      }
      case 'lift': { const f = K.int(d[0], 1, DEEPEST); if (!G.reachable(f)) break; if (!G.run.lifts.includes(f)) { G.run.lifts.push(f); G.message(`${a.hero.name} unlocked the lift on ${lower(f)}`, '#9fe8ff'); G.save(); } this.all(['lift', f], a); break; }
      case 'beacon': { const q = d[0] ? { ...K.cleanPoint(d[0]), name: a.hero.name } : null; if (q && q.floor !== a.sub) break; /* from before a new shift */ G.setPortal(a.seat, q); this.all(['beacon', a.seat, q], a); break; }
      case 'drop': { const it = K.cleanItem(d[0]), f = K.floor(d[3] ?? a.sub); if (it) this.place(this.G.levels[f] ? f : a.sub, it, K.num(d[1], 0, 200), K.num(d[2], 0, 200)); this.say(a, 'landed'); break; }
      case 'got': a.owed.delete(d[0]); break;
      case 'pong': a.rtt = K.num(performance.now() - d[0], 0, 6e4); break;
      case 'about': this.note(`${a.hero.name}'s computer: ${K.text(d[0], 200)}`); break;
      case 'oops': this.note(`ERROR on ${a.hero.name}'s computer: ${K.text(d[0], 800)}`); break;
      case 'sum': this.check(a, d); break;
      case 'claim': this.grant(a, d[0]); break;
      case 'duel': this.ref.hear(a.seat, d); break;
      case 'smack': this.pass(a.seat, K.int(d[0], 0, SEATS - 1), d.slice(1)); break;
      case 'bye': this.lose(a, 'they left'); break;
      // Passed on to everyone, on every floor. A little more often than people can send them themselves, as the connection may hold a few up. What is said is not written in the log
      case 'mote': if (Number.isInteger(d[0]) && MOTES[d[0]] && may(a.moted ||= [], G.time, 2, TALK.gap * 1.5)) { const n = K.int(d[1], 0, 99); this.moted(a.seat, d[0], n); this.all(['mote', a.seat, d[0], n], a); } break;
      case 'chat': { const text = K.line(d[0]); if (text && may(a.spoke ||= [], G.time, TALK.many + 2, TALK.over)) { this.said(a.seat, text); this.all(['chat', a.seat, text], a); } break; }
      default:
    }
  }
  /**
   * Compares the floor a player sees with the real one. The same difference several times running is not a message on its way but a mistake, so they get the floor again.
   * @param d their floor, its digest, and how fast their frames are
   */
  check(a, [floor, sums, pace]) {
    a.pace = [K.num(pace?.[0], 0, 1e5), Math.max(a.pace?.[1] || 0, K.num(pace?.[1], 0, 1e5))]; if (!Array.isArray(sums) || !a.sub || a.sub === ARENA || floor !== a.sub) { a.off = a.same = null; return; }
    if (this.clockS - (a.looked ?? -99) < LOOK * 0.6) return; a.looked = this.clockS; // after a stall several arrive at once, all from before the news reached them
    const L = this.view(a.sub).level, off = K.digest(L, this.G.run, (L.ground || new Map()).keys()).map((n, i) => (n - K.int(sums[i], 0, 2 ** 32)) >>> 0); a.same = off.map((n, i) => (n && n === a.off?.[i] ? a.same[i] + 1 : n ? 1 : 0)); a.off = off;
    const wrong = K.SAME.filter((_, i) => a.same[i] >= SURE); if (!wrong.length || this.clockS - a.mended < MEND) return; a.mended = this.clockS; a.off = a.same = null;
    this.note(`OUT OF STEP: ${a.hero.name} on ${lower(a.sub)} did not match the host on ${wrong.join(', ')}. Sent them the floor again`); this.mends = (this.mends || 0) + 1;
    this.resend(a);
  }
  /** One line about everyone: where they are, how the connection is, and how smoothly it runs. */
  report() {
    const { G } = this, where = (f) => (f === ARENA ? 'the arena' : f ? lower(f) : 'town'), pct = (p, k = 1) => `${Math.round((p.life / k) * 100)}% life`, [usual, worst] = this.pace(); let sent = 0; for (const a of this.team.values()) { const s = a.link.sent || 0; sent += s - (a.told || 0); a.told = s; }
    this.note(`${G.hero.name} (host) in ${where(G.level.floor)}, ${pct(G.p, G.S.maxLife)}, ${usual} ms a frame, worst ${worst}${[...this.team.values()].map((a) => ` | ${a.hero.name} in ${where(a.sub)}, ${pct(a.p)}, ${Math.round(a.rtt)} ms there and back, longest silence ${a.gap.toFixed(1)} s, ${a.pace?.[0] || 0} ms a frame, worst ${a.pace?.[1] || 0}`).join('')} | ${Math.round(sent / 1024 / REPORT)} KB/s out`);
    for (const a of this.team.values()) { a.gap = 0; a.pace = null; }
  }

  // Called by the rules
  strike(t, dmg, m, o = {}) { const a = this.team.get(t.seat); if (a) this.say(a, 'hit', K.neat(dmg), m?.id || 0, t.pid || 0, o.dot ? 2 : o.area ? 1 : o.rush ? 3 : 0); }
  /** A monster must never leave a floor without everyone there hearing of it, whatever took it. Whoever killMonster or leave() did not announce, or announced on another floor, is announced here. */
  sweep(L) { for (const m of L.mons) if (!(m.life > 0) && m.told !== L.floor) { this.note(`STRAY: ${m.key} ${m.id} on ${lower(L.floor)} went without a word (life ${m.life}, ${m.state}, ${m.told === undefined ? 'never announced' : `announced on ${lower(m.told)}`})`); this.gone(L, m); } }
  slain(L, m, by) { m.told = L.floor; this.on(L.floor, ['dead', m.id, by, ...K.neat([m.x, m.y]), Boolean(m.noLoot)]); }
  gone(L, m) { m.told = L.floor; this.on(L.floor, ['gone', m.id]); }
  born(L, mons) { this.on(L.floor, ['born', mons.map(K.packMonster)]); }
  /** @param again the floors that are dug again, if the mine is the same one */
  newRun(again = null) { const { run } = this.G; this.note(`New ${again ? 'contract in the same mine' : 'shift'}: Threat Level ${run.tier}, seed ${run.seed}${run.rules.length ? `, rules ${run.rules.join(', ')}` : ''}${run.job ? `, contract ${run.job.id}` : ''}${run.daily ? `, daily ${run.daily}` : ''}${run.over ? ', Overtime' : ''}`); this.views.clear(); for (const a of this.team.values()) { a.sub = 0; a.floor = -1; this.say(a, 'run', K.packRun(this.G.run), again); } }
  /** Where the players already on a floor are, when somebody else arrives. @param a who that is, or nobody if it is the host */
  who(f, a = null) { const { G } = this, l = [...this.team.values()].filter((o) => o !== a && o.sub === f).map((o) => (o.floor === f ? o.p : { x: -99, y: -99 })); return a && G.level.floor === f ? [G.p, ...l] : l; }
  leaving() { if (this.stream.length) { this.on(this.G.level.floor, ['fx', this.stream]); this.stream = []; } }
  arrived() { const f = this.G.level.floor, v = this.views.get(f); this.note(`${this.G.hero.name} (host) goes ${f === ARENA ? 'to a duel' : f ? `to ${lower(f)}` : 'to town'}`); if (v?.stream.length) this.on(f, ['fx', v.stream]); this.views.delete(f); this.settle(); }

  place(floor, it, x, y) { this.note(`On the ground in ${floor ? lower(floor) : 'town'}: ${itemName(it)}`); const L = this.G.floorAt(floor), sid = ++this.G.ids.n; (L.ground ||= new Map()).set(sid, { it, x, y }); this.on(floor, ['ground', sid, it, ...K.neat([x, y])]); if (floor === this.G.level.floor) this.show(sid, it, x, y); }
  drop(it, x, y) { this.place(this.G.level.floor, it, x, y); }
  /** First to ask gets it. */
  grant(a, sid) {
    const floor = a ? a.sub : this.G.level.floor, L = this.G.floorAt(floor), g = L.ground?.get(sid); if (!g) return;
    L.ground.delete(sid); this.on(floor, ['taken', sid]); if (floor === this.G.level.floor) this.hide(sid);
    this.note(`${itemName(g.it)} goes to ${a ? a.hero.name : this.G.hero.name}`); if (a) { a.owed.set(sid, { ...g, floor }); this.say(a, 'give', g.it, sid); } else this.gain(g.it);
  }
  claim(g) { this.grant(null, g.sid); }

  /**
   * Hardcore: once everybody is down, nobody can get anybody up, and the whole team is lost. It takes a moment, because somebody may just have been brought round.
   * It has to be the mine that did it. If the last one standing leaves or drops out, the others stay down, and can still be helped by whoever joins.
   */
  lastStand(dt) {
    const { G } = this; if (!G.hero.hardcore || G.wiped) return;
    if ((!G.p.dead || G.level.arena) || [...this.team.values()].some((a) => !a.p.dead || a.sub === ARENA)) { this.fallen = 0; this.spared = false; return; }
    if (this.spared || !this.team.size || (this.fallen = (this.fallen || 0) + dt) < LAST) return;
    this.note('Everybody is down, so the whole Hardcore team is lost'); this.all(['wipe']); G.wipe();
  }
  tick(dt) {
    const { G } = this; this.glide(dt); this.settle(); this.lastStand(dt); this.ref.tick(dt); this.clockS = (this.clockS || 0) + dt; this.journal?.tick(dt); if (G.p.dead !== this.fell) { if (this.fell !== undefined) this.note(`${G.hero.name} (host) is ${G.p.dead ? 'down' : 'back up'}`); this.fell = G.p.dead; }
    if ((this.reportT -= dt) <= 0) { this.reportT = REPORT; if (this.team.size) { this.report(); this.all(['ping', Math.round(performance.now())]); } }
    const floors = new Map(); for (const a of this.team.values()) { a.quiet += dt; if (a.floor > 0 && a.floor !== ARENA && a.floor !== G.level.floor) floors.set(a.floor, [...(floors.get(a.floor) || []), a]); }
    for (const f of this.views.keys()) if (![...this.team.values()].some((a) => a.sub === f)) this.views.delete(f);
    for (const [f, allies] of floors) {
      const v = this.view(f); v.allies = allies; let step = false;
      this.within(v, () => { for (const t of v.timers) if ((t.t -= dt) <= 0) t.fn(); v.timers = v.timers.filter((t) => t.t > 0); swarm(v, dt); step = tickJob(v, dt); }); if (step) G.jobDone(f); if (v.level.quota && !owing(v.level)) G.quotaMet(f);
      v.fx = []; v.floats = []; v.level.projs = []; v.level.areas = v.level.areas.filter((a) => (a.foe || a.foam) && (a.t -= dt) > 0); // burning trails stay, because monsters walk into them, and so does foam, because nothing burns in it
    }
    for (const [f, v] of this.views) if (v.stream.length) { this.on(f, ['fx', v.stream]); v.stream = []; }
    this.leaving();
    const look = this.newLook(dt); if (look) this.all(['ally', 0, look]);
    const { cleared } = G.run, dead = Object.keys(cleared).join(); if (dead !== this.won) { if (this.won !== undefined && dead) { this.all(['cleared', cleared]); this.note(`Bosses beaten on this shift: ${dead}`); } this.won = dead; } // whoever was not there to see it has to know that the way down is open
    if ((this.clock += dt) >= TICK) {
      this.clock %= TICK; this.n = (this.n || 0) + 1; const mine = [0, G.level.floor, K.packBody(G)], seen = new Map();
      for (const a of this.team.values()) {
        if (a.sub && a.sub !== ARENA && !seen.has(a.sub)) seen.set(a.sub, K.neat(showMonsters(this.view(a.sub).level)));
        a.link.fast({ n: this.n, f: a.sub, b: [mine, ...[...this.team.values()].filter((o) => o !== a && o.body).map((o) => [o.seat, o.floor, o.body])], m: seen.get(a.sub) || [], t: this.timeOn(a.sub), p: this.steamOn(a.sub), c: G.run.daily ? K.neat(G.run.clock) : undefined });
      }
    }
    for (const a of this.team.values()) if (a.q.length && a.link.send(a.q) !== false) a.q = [];
  }
  /** The office clock on a floor, for those who fell behind. */
  timeOn(floor) { const c = floor && floor !== ARENA ? this.view(floor).level.clock : -1; return c >= 0 ? K.neat(c) : undefined; }
  /** The same for the pressure. */
  steamOn(floor) { const L = floor && floor !== ARENA && this.view(floor).level; return L && boils(L) && !(L.whistle > 0) && !(L.steam > 0) ? K.neat(L.psi) : undefined; }
  /** Stops sharing the game. You carry on alone from where you stand. */
  close() {
    this.note('The host closed the game'); if (this.G.duel) goHome(this.G); this.G.dare = this.G.wait = null; this.ref.bout = null;
    for (const a of this.team.values()) { a.link.send([['bye']]); setTimeout(() => a.link.close(), 400); }
    for (const c of this.callers) c.link.close();
    this.journal?.close(); this.team.clear(); this.G.party = null; this.G.allies = []; for (const k of PLACES.slice(1)) delete this.G.portals[k]; this.G.gates();
    for (const L of Object.values(this.G.levels)) for (const g of L.items) delete g.sid;
  }
}

// ---------- someone who joined ----------

export class Guest extends Party {
  /** @param w the host's welcome */
  constructor(G, link, w) {
    super(G, K.int(w.seat, 1, SEATS - 1)); this.link = link; this.q = []; this.run = K.cleanRun(w.run); this.going = null; this.asked = 0; this.thrown = []; this.last = 0; this.quiet = 0; this.over = false; this.did = []; this.lookAt = LOOK; this.errors = 0;
    G.auth = false; G.me = this.me; const message = G.message; G.message = () => {};
    for (const e of Array.isArray(w.team) ? w.team : []) { const look = K.cleanLook(e?.[1]); if (look) this.setAlly(K.int(e[0], 0, SEATS - 1), look); }
    G.message = message;
    for (const k of PLACES) if (w.portals?.[k]) G.portals[k] = { ...K.cleanPoint(w.portals[k]), name: K.text(w.portals[k].name, 14) };
  }
  /** Tells the host about a fault here, for the log. Not every time, if it keeps happening. */
  oops(e) { if (this.errors++ < 20) this.q.push(['oops', String(e?.stack || e).replace(/\s*\n\s*/g, ' < ').slice(0, 800)]); }
  tell(kind, d) { if (kind !== 'noise' || !this.going) this.q.push([kind, K.neat(d)]); }
  duel(...m) { this.q.push(['duel', ...m]); }
  mote(i, n) { this.q.push(['mote', i, n]); }
  chat(text) { this.q.push(['chat', text]); }
  smack(seat, ...hit) { this.q.push(['smack', seat, ...K.neat(hit)]); }
  hurt(m, total, b) { this.q.push(['hurt', m.id, ...K.neat([total, b.stun || 0, b.freeze || 0, b.slow || 0, b.knock?.x || 0, b.knock?.y || 0, b.knock?.d || 0, b.pull?.x || 0, b.pull?.y || 0])]); }
  /** What you do while waiting for the next floor stays with you: the host already has you down as being there, and would break things on it. */
  leaving() {
    if (!this.stream.length) return; const t = this.G.time, told = !this.going, l = this.stream.filter((e) => LASTING.includes(e[0])); if (told) this.q.push(['fx', this.stream]); this.stream = [];
    if (l.length) this.did = [...this.did.filter((d) => t - d.t < SILENT), ...l.map(([k, i]) => ({ t, k, i, told }))];
  }
  /** A repaired floor is how the host had it when it was sent. What you did here since then may not have reached them yet, so it is done again. */
  redo() {
    const { G } = this, L = G.level;
    for (const { t, k, i } of this.did) { if (k === 'off') { if (L.traps[i]) L.traps[i].off = true; continue; } const o = L.objs.find((q) => q.i === i); if (!o) continue; if (k === 'fuse') { if (!o.open) blow(L, o); } else if (k === 'valve') o.cool = Math.max(o.cool || 0, VALVE.cool - (G.time - t)); else if (k !== 'broke') o.open = true; else if (breaks(o)) G.clearProp(o); }
  }
  drop(it, x, y) { this.thrown.push(it); this.q.push(['drop', it, ...K.neat([x, y]), this.G.level.floor]); }
  claim(g) { if (g.asked && this.G.time - g.asked < 1) return; g.asked = this.G.time; this.q.push(['claim', g.sid]); }
  /** Town is the same for everyone, so you are there at once. A mine floor comes from the host. */
  travel(floor, via) {
    const here = !floor || floor === ARENA; this.leaving(); if (!here && this.going) return;
    this.going = here ? null : { floor, via }; this.asked++; this.q.push(['go', floor, Boolean(this.G.levels[floor]), via?.x ? K.neat([via.x, via.y]) : via]);
    if (here) this.G.arrive(floor, via);
  }

  receive() {
    for (const m of this.link.drain()) { this.quiet = 0; try { this.hear(m); } catch (e) { console.error(e); this.oops(e); } if (this.over) return; }
    if (this.link.closed || this.quiet > SILENT) this.end('lost');
  }
  /** @param why 'ended' by the host, 'removed' by the host, or the connection was 'lost' */
  end(why) { if (this.over) return; this.over = true; this.link.close(); giveBack(this.G); for (const it of this.thrown) autoPlace(this.G.hero.inv, it); this.thrown = []; /* the host never saw these */ this.G.ui.hostGone?.(why); }
  /**
   * Every request to change floor gets one answer, a 'floor' or a 'shut'. Until the last of them is in, whatever the host says about a floor is about one you have left.
   */
  hear([kind, ...d]) {
    const { G } = this, L = G.level; if (kind === 'floor' || kind === 'shut') this.asked = Math.max(0, this.asked - 1);
    if (this.asked && ['fx', 'born', 'ground', 'floor', 'shut'].includes(kind)) return;
    switch (kind) {
      case 'now': {
        const s = d[0]; if (!s || !(s.n > this.last)) break; this.last = s.n;
        for (const e of Array.isArray(s.b) ? s.b.slice(0, SEATS) : []) { const a = Array.isArray(e) && this.team.get(e[0]); if (!a || !Array.isArray(e[2])) continue; const f = e[1] === ARENA ? ARENA : K.int(e[1], -1, DEEPEST), far = a.floor !== f; a.floor = f; K.heedBody(a, e[2], GLIDE, far); }
        if (this.run.daily && !this.run.finish && s.c) this.run.clock = K.num(s.c, 0, 1e6);
        if (s.f === L.floor && !this.asked && Array.isArray(s.m)) {
          if (L.clock >= 0 && typeof s.t === 'number') keepTime(L, K.num(s.t, 0, CYCLE - 0.001)); if (boils(L) && typeof s.p === 'number' && !(L.whistle > 0) && !(L.steam > 0)) L.psi = K.num(s.p, 0, 100);
           const by = new Map(L.mons.map((m) => [m.id, m])); for (const e of s.m) { const m = Array.isArray(e) && by.get(e[0]); if (m && e.every((v) => typeof v === 'number')) heedMonster(m, e, GLIDE); } }
        break;
      }
      case 'fx': this.play(d[0]); break;
      case 'hit': { if (this.asked && !this.going) break; /* you got away */ const dmg = K.cleanDmg(d[0]), m = this.monster(d[1]), t = d[2] && G.pets.find((q) => q.pid === d[2]); G.live(true); if (t) hurtPet(G, t, dmg); else if (!d[2]) hurtPlayer(G, dmg, m, { area: d[3] === 1, dot: d[3] === 2, rush: d[3] === 3 }); G.live(false); break; }
      case 'dead': { const m = this.monster(d[0]); if (!m) break; Object.assign(m, { life: 0, x: K.num(d[2], 0, 200), y: K.num(d[3], 0, 200), noLoot: Boolean(d[4]) }); L.mons = L.mons.filter((o) => o !== m); G.live(true); G.reward(m, d[1] === this.me); G.live(false); break; }
      case 'gone': { const m = this.monster(d[0]); if (!m) break; m.life = 0; L.mons = L.mons.filter((o) => o !== m); G.went(m); break; }
      case 'born': { const l = K.cleanMonsters(d[0]), ids = new Set(l.map((m) => m.id)), twice = L.mons.filter((m) => ids.has(m.id)); if (twice.length) { this.oops(`born twice: ${twice.map((m) => `${m.key} ${m.id}`).join(', ')}`); L.mons = L.mons.filter((m) => !ids.has(m.id)); } L.mons.push(...l); break; }
      case 'floor': {
        const f = d[0]?.floor, go = this.going; if (f) { if (!go || go.floor !== f) break; const next = K.unpackFloor(d[0], G.levels[f]); this.going = null; if (!next) { G.warn('That floor did not arrive. Try again.'); this.travel(0, 'start'); break; } next.rules = sumOn(this.run, f); G.levels[f] = G.chart(next); this.stream = []; this.did = []; G.arrive(f, go.via); } else if (go || L.floor) break;
        this.lay(d[1]); break;
      }
      case 'ground': { const it = K.cleanItem(d[1]); if (it) this.show(K.int(d[0], 0, 1e9), it, K.num(d[2], 0, 200), K.num(d[3], 0, 200)); break; }
      case 'taken': this.hide(d[0]); break;
      case 'give': { const it = K.cleanItem(d[0]); if (it) this.gain(it); this.q.push(['got', d[1]]); break; }
      case 'landed': this.thrown.shift(); break;
      case 'ally': { const look = K.cleanLook(d[1]), seat = K.int(d[0], 0, SEATS - 1); if (look && seat !== this.me) this.setAlly(seat, look); break; }
      case 'left': this.dropAlly(d[0]); break;
      case 'duel': news(G, d); break;
      case 'smack': struck(G, d); break;
      case 'dug': paid(G, { x: K.num(d[0], 0, 200), y: K.num(d[1], 0, 200) }, K.num(d[2], 0, 1e5)); break;
      case 'job': G.jobDone(K.int(d[0], 1, FLOORS)); break;
      case 'saved': if (Object.hasOwn(FOLK, d[0])) G.saved(d[0]); break;
      case 'shut': { if (this.going) { this.going = null; G.warn('That way is shut now'); } const l = this.did.filter((q) => !q.told); if (l.length) this.q.push(['fx', l.map((q) => { q.told = true; return [q.k, q.i]; })]); break; } // you are staying, so the host hears what you did meanwhile
      case 'ping': this.q.push(['pong', K.num(d[0], 0, 1e12)]); break;
      case 'mend': { // this floor had stopped matching the host's
        const f = d[0]?.floor, r = d[2]; if (this.asked || !f || f !== L.floor || !K.unpackFloor(d[0], L)) break; this.redo(); this.lay(d[1]); G.layBodies(); G.gates(); G.flowAt = '';
        if (r?.seed === this.run.seed) { const { lifts, cleared, met } = K.cleanRun(r); Object.assign(this.run, { lifts, cleared, met }); } const at = nearestFree(L, G.p.x, G.p.y, 0.3); if (at) Object.assign(G.p, at); break;
      }
      case 'cleared': this.run.cleared = cleanDead(d[0]); G.ui.changed?.(); break;
      case 'met': G.quotaMet(K.int(d[0], FIRST, DEEPEST)); break;
      case 'over': this.run.dig++; G.overOver(); break;
      case 'daily': { const [secs, deaths, crew] = Array.isArray(d[0]) ? d[0] : []; if (this.run.daily && !this.run.finish) G.dailyDone(K.int(secs, 1, 360000), K.int(deaths, 0, 999), K.int(crew, 1, SEATS)); break; }
      case 'lift': { const f = K.int(d[0], 1, DEEPEST); if (!this.run.lifts.includes(f)) this.run.lifts.push(f); G.message(`The lift on ${lower(f)} is unlocked`, '#9fe8ff'); G.ui.changed?.(); break; }
      case 'beacon': { const seat = K.int(d[0], 0, SEATS - 1); if (seat !== this.me) G.setPortal(seat, d[1] ? { ...K.cleanPoint(d[1]), name: K.text(d[1].name, 14) } : null); break; }
      case 'run': { const { corpses, seed } = this.run; this.run = Object.assign(K.cleanRun(d[0]), { corpses }); this.going = null; G.shifted(Array.isArray(d[1]) && this.run.seed === seed ? d[1].slice(0, 200) : null); break; }
      case 'wipe': if (G.hero.hardcore) G.wipe(); break;
      case 'bye': this.end(d[0] === 'removed' ? 'removed' : 'ended'); break;
      case 'mote': this.moted(d[0], d[1], d[2]); break;
      case 'chat': this.said(d[0], d[1]); break;
      default:
    }
  }
  /** What was dropped from bags on this floor. */
  lay(list) {
    const L = this.G.level; for (const g of L.items) if (g.sid) g.gone = true; L.items = L.items.filter((g) => !g.sid);
    for (const g of Array.isArray(list) ? list.slice(0, 200) : []) { const it = K.cleanItem(g?.[1]); if (it) this.show(K.int(g[0], 0, 1e9), it, K.num(g[2], 0, 200), K.num(g[3], 0, 200)); }
  }
  tick(dt) {
    if ((this.lookAt -= dt) <= 0) { const { level: L } = this.G; this.lookAt = LOOK; this.q.push(['sum', L.floor, this.asked || !L.floor || L.arena ? null : K.digest(L, this.run, L.items.filter((g) => g.sid && !g.gone).map((g) => g.sid)), this.pace()]); }
    const { G } = this; this.quiet += dt; this.glide(dt); this.settle(); this.leaving();
    const look = this.newLook(dt); if (look) this.q.push(['look', look]);
    if ((this.clock += dt) >= TICK) { this.clock %= TICK; if (!this.going) this.link.fast({ f: G.level.floor, b: K.packBody(G) }); }
    if (this.q.length && this.link.send(this.q) !== false) this.q = [];
  }
  close() { giveBack(this.G); this.over = true; this.link.send([['bye']]); setTimeout(() => this.link.close(), 400); }
}
