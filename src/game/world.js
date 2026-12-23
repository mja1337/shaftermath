// The running game: levels, travel, time, loot on the floor, death and rewards.
// Every player runs one of these for their own character. In co-op, src/net/party.js keeps them in step:
//   party  the link to teammates, or null when you play alone
//   auth   this browser decides what the monsters do (always, except for someone who joined)
//   here   false for the host's view of a floor that only teammates are on
//   allies teammates on this floor
import { generateFloor, buildTown, buildArena, ARENA } from './mapgen.js';
import { updateSight, isRock, nearestFree, coverAt } from './path.js';
import { computeStats, gainXp, newRun, spareEmpty, swapSets, stripAll, wearAgain } from './hero.js';
import { floorLevel, TIER_NAMES, CROWD } from '../data/monsters.js';
import { SCENERY, LAST_LIGHT } from '../data/scenery.js';
import { itemColor, itemName } from './items.js';
import { autoPlace, findSpot } from './grid.js';
import { rollDrops, tableFor } from './loot.js';
import { makePlayer, updatePlayer } from './player.js';
import { updatePets } from './skills.js';
import { spawnFloor, swarm, glideMonsters, deathEffects } from './monsters.js';
import { hurtMonster, hurtPlayer, hurtPet, explode, foesIn, alive, blastPlayers, runProcs } from './combat.js';
import { updateFx, burst, flash, ring, float, smoke, chips } from './fx.js';
import { trapsOnUs } from './traps.js';
import { standIns, tickDuel, knockedOut, goHome } from './duel.js';
import { sfx, tap } from '../core/audio.js';
import { rng, lerp, dist } from '../core/util.js';

const RARE_SOUND = { normal: 'drop_normal', magic: 'drop_magic', rare: 'drop_rare', set: 'drop_set', unique: 'drop_unique' };

/** Where each player's beacon comes out in town. */
const GATES = [[15.5, 18.5], [13.5, 18.5], [12.5, 15.5], [18.5, 14.5]];
/** Bodies brought up to town, laid out in a row. */
const broughtUp = (list) => list.map((c, i) => ({ ...c, floor: 0, x: 13.5 + i, y: 19.5 }));
/** Sounds teammates hear. The rest (menus, loot, your own hits) stay private. */
export const HEARD = /^(rock_|shot_|swing|fire|flame|ice|volt|explode|slam|rail|charge|throw|gas|blink|summon|stim|shout|screech|spit|boss|die|petdie|crate|chest|level|death|block)/;
/** Seconds a teammate has to stand by you to get you up. */
export const REVIVE = 2.5;

export class Game {
  /** @param ui callbacks: banner, message, openPanel, died, save, changed. @param join (game) => party, when joining someone else's game */
  constructor(hero, ui, join = null) {
    Object.assign(this, { hero, ui, p: makePlayer(), pets: [], fx: [], floats: [], timers: [], levels: {}, time: 0, shake: 0, flow: null, flowAt: '', lastHit: null, portals: {}, warned: {}, sinceSave: 0 });
    Object.assign(this, { party: null, me: 0, auth: true, here: true, allies: [], crew: [], ids: { n: 0 }, wire: null, spot: this.p, down: null, duel: null, dare: null, wait: null, wins: {}, pit: 1 });
    const lost = broughtUp(hero.away || []); // left behind in someone else's mine
    if (join) { this.party = join(this); this.bodies = lost; } else { hero.run.corpses.push(...lost); hero.away = []; }
    this.refresh();
    this.p.life = this.S.maxLife; this.p.energy = this.S.maxEnergy;
    this.enter(0, 'start');
  }

  /** The mine being played: yours, or the host's. */
  get run() { return this.party?.run || this.hero.run; }
  get guest() { return Boolean(this.party?.run); }
  /** Your own bodies in this mine. Those in a host's mine are kept with the character, so they are never lost. */
  get bodies() { return this.run.corpses; }
  set bodies(list) { this.run.corpses = list; if (this.guest) this.hero.away = list; }
  /** Between live(true) and live(false), effects, shots and sounds are passed on to teammates. */
  live(on) {
    const wire = this.wire = (on && this.party?.wireFor(this)) || null;
    tap.mute = on && !this.here; tap.at = on ? () => this.spot : null; tap.on = wire ? (name, v, at = this.spot) => HEARD.test(name) && wire('sfx', name, v, at.x, at.y) : null;
  }

  // ---------- small services used by the rules ----------
  refresh() {
    this.S = computeStats(this.hero, this.p.buffs.map((b) => b.stats));
    this.p.life = Math.min(this.p.life, this.S.maxLife); this.p.energy = Math.min(this.p.energy, this.S.maxEnergy);
    this.ui.changed?.();
  }
  after(t, fn) { this.timers.push({ t, fn, level: this.level }); }
  buff(id, t, stats) { this.p.buffs = this.p.buffs.filter((b) => b.id !== id); this.p.buffs.push({ id, t, dur: t, stats }); this.refresh(); }
  banner(title, sub, color) { this.ui.banner?.(title, sub, color); }
  message(text, color) { this.ui.message?.(text, color); }
  warn(text) { if (this.time - (this.warned[text] ?? -9) > 1.6) { this.warned[text] = this.time; this.message(text, '#ff9a8a'); sfx('error'); } return null; }
  rumble(strong, weak, ms) { this.ui.rumble?.(strong, weak, ms); }
  /** A banner everyone on the floor sees. */
  shout(title, sub, color) { this.wire?.('banner', title, sub, color); this.banner(title, sub, color); }

  // ---------- travel ----------
  /** @param via 'start', 'exit' or 'lift', or the point { x, y } to arrive at */
  enter(floor, via = 'start') { if (this.guest) this.party.travel(floor, via); else this.arrive(floor, via); }
  floorAt(floor) {
    let L = this.levels[floor];
    if (!L && floor === ARENA) { L = this.levels[floor] = buildArena(this.pit); L.born = []; L.objs.forEach((o, i) => { o.i = i; }); L.mlvl = this.hero.level; }
    if (!L) {
      L = this.levels[floor] = floor ? generateFloor(floor, this.run.seed) : buildTown();
      L.born = []; L.objs.forEach((o, i) => { o.i = i; });
      L.mlvl = floor ? floorLevel(floor, this.run.tier) : 0;
      if (floor) spawnFloor(L, L.mlvl);
      for (const m of L.mons) m.id = ++this.ids.n;
    }
    return L;
  }
  arrive(floor, via = 'start') {
    this.party?.leaving();
    const L = this.level = this.floorAt(floor); this.timers = []; L.projs = []; L.areas = [];
    L.objs = L.objs.filter((o) => o.type !== 'corpse');
    this.bodies.forEach((c) => { if (c.floor === floor) L.objs.push({ type: 'corpse', x: c.x, y: c.y, r: 0.5, name: 'Your Body', corpse: c }); });
    this.gates();
    const lift = L.objs.find((o) => o.type === 'lift');
    const at = via.x ? via : via === 'exit' && L.exit ? L.exit : via === 'lift' && lift ? { x: lift.x, y: lift.y + 1.3 } : L.start, [ox, oy] = [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7]][this.me];
    const to = nearestFree(L, at.x + ox, at.y + oy, 0.32) || L.start;
    Object.assign(this.p, { x: to.x, y: to.y, act: null, dash: null, intent: null, path: null, safe: 1.2, chill: 0 });
    this.pets = this.pets.filter((t) => !t.fixed);
    this.pets.forEach((t, i) => Object.assign(t, nearestFree(L, to.x + Math.cos(i) * 0.8, to.y + Math.sin(i) * 0.8, 0.3) || to));
    this.flowAt = ''; L.mapDirty = true; this.sightT = 0; this.lastHit = null;
    updateSight(L, to.x, to.y, this.sight(L));
    this.banner(L.name, L.town ? 'Safe ground' : L.arena ? 'Last one standing wins' : `Floor ${floor} · ${TIER_NAMES[this.run.tier]}`);
    this.party?.arrived();
    this.save();
  }
  sight(L) { return L.town ? 30 : L.arena ? 17 : this.S.lightRadius + 3; }
  /** Beacons that open onto this floor: yours and your teammates'. In town, the fight promoter turns up once there is someone to fight. */
  gates() {
    const L = this.level; L.objs = L.objs.filter((o) => o.type !== 'portal' && o.npc !== 'promoter');
    if (L.town && this.party?.size > 1) { L.objs.push({ type: 'npc', npc: 'promoter', name: 'Mags Haymaker', title: 'Fight Promoter', look: 'brawler', face: 0.8, x: 19.5, y: 20.5, r: 0.45 }); }
    for (const k in this.portals) {
      const q = this.portals[k], own = +k === this.me, whose = own ? 'Beacon' : `${q.name}'s beacon`;
      if (L.town) { const at = nearestFree(L, ...GATES[k], 0.35); L.objs.push({ type: 'portal', ...at, r: 0.6, seat: +k, name: own ? `${whose} to ${this.levels[q.floor]?.name || 'the mine'}` : whose }); }
      if (L.floor === q.floor) L.objs.push({ type: 'portal', x: q.x, y: q.y, r: 0.6, seat: +k, name: own ? 'Beacon to Town' : whose });
    }
  }
  setPortal(seat, q) { if (q) this.portals[seat] = q; else delete this.portals[seat]; if (this.level) this.gates(); if (seat === this.me) this.party?.tell('beacon', q || null); }
  /** A fresh mine. Any bodies are carried up to town first. */
  newShift(tier = this.run.tier) {
    if (this.guest) return this.warn('Only the host can start a new shift'); if (this.party?.ref.bout) return this.warn('Wait until the duel is over');
    const old = this.hero.run;
    this.hero.run = newRun(tier);
    this.hero.run.corpses = broughtUp(old.corpses);
    this.levels = { 0: this.levels[0] }; this.portals = {};
    this.party?.newRun();
    this.arrive(0, 'lift');
    this.message(`New shift. ${TIER_NAMES[tier]}, fresh tunnels.`, '#9fe8ff');
    return null;
  }
  /** The host dug a fresh mine while you were in theirs. */
  shifted() {
    this.levels = { 0: this.levels[0] }; this.portals = {}; if (this.p.dead) this.revive();
    this.bodies = broughtUp(this.bodies); this.party.travel(0, 'lift');
    this.message(`The host started a new shift. ${TIER_NAMES[this.run.tier]}, fresh tunnels.`, '#9fe8ff');
  }
  openBeacon() {
    if (this.p.dead) return null;
    if (this.level.arena) { if (this.duel?.phase !== 'fight') return null; if (this.time - (this.quitT ?? -9) < 3) knockedOut(this, null); else { this.quitT = this.time; this.message('Press it again to give up the duel', '#ffcf8a'); } return null; }
    if (this.level.town) return this.warn('You are already in town');
    if (this.hero.beacons < 1) return this.warn('No recall beacons');
    this.hero.beacons--;
    const at = nearestFree(this.level, this.p.x + 0.9, this.p.y + 0.9, 0.35) || this.p;
    this.setPortal(this.me, { floor: this.level.floor, x: at.x, y: at.y, name: this.hero.name });
    flash(this, at.x, at.y, 2.4, '#7fd8ff', 0.4); sfx('portal'); this.ui.changed?.();
    return null;
  }

  interact(o) {
    if (o.type === 'npc') this.ui.openPanel(o.npc, o);
    else if (o.type === 'stash' || o.type === 'fabricator') this.ui.openPanel(o.type, o);
    else if (o.type === 'lift') {
      if (o.floor && !this.run.lifts.includes(o.floor)) { this.run.lifts.push(o.floor); this.party?.tell('lift', o.floor); this.message('Lift unlocked', '#9fe8ff'); sfx('lift'); this.save(); }
      this.ui.openPanel('lift', o);
    } else if (o.type === 'down') { sfx('lift'); this.enter(this.level.floor + 1, 'start'); }
    else if (o.type === 'up') { sfx('lift'); this.enter(this.level.floor - 1, 'exit'); }
    else if (o.type === 'portal') {
      const q = this.portals[o.seat], own = o.seat === this.me; if (!q) return;
      sfx('portal');
      if (this.level.town) { this.enter(q.floor, { x: q.x, y: q.y + 0.7 }); if (own) this.setPortal(this.me, null); } else this.enter(0, { x: GATES[o.seat][0], y: GATES[o.seat][1] + 0.7 });
    } else if (o.type === 'chest' && !o.open) { this.party?.wire('opened', o.i); this.openChest(o); }
    else if (o.type === 'corpse') this.recover(o);
    else if (o.type === 'sealed') this.message(this.run.cleared.boss ? 'Sealed from the other side. Zone 2 opens in a later update.' : 'The deep shaft is locked. The Foreman has the key.', '#ffcf8a');
    this.ui.changed?.();
  }

  // ---------- loot ----------
  // In co-op everyone rolls their own loot and sees only that, so nobody has to race for it. Things dropped from a bag are for anyone.
  luck() { return { mf: (this.S.mf || 0) + CROWD.mf * this.allies.length, cf: this.S.cf || 0 }; }
  openChest(o) { o.open = true; sfx('chest'); burst(this, o.x, o.y, '#ffd27a', 14, { glow: true }); this.scatter(rollDrops(o.rich ? 'vault' : 'chest', this.level.mlvl, this.luck()), o.x, o.y + 0.3); }
  /** @param more extra fields for each: sid marks something from a teammate's bag */
  scatter(drops, x, y, more = {}) {
    drops.forEach((d, i) => {
      const a = rng.range(0, 6.28), r = drops.length > 1 ? 0.35 + i * 0.14 : 0.2, to = nearestFree(this.level, x + Math.cos(a) * r, y + Math.sin(a) * r, 0.15) || { x, y };
      const g = { ...d, x: to.x, y: to.y, x0: x, y0: y, t: -i * 0.06, uidG: rng.next(), ...more };
      if (g.kind === 'item') {
        g.color = itemColor(g.it); g.label = itemName(g.it);
        const q = g.it.rarity;
        g.beam = q === 'unique' || q === 'set' || (g.it.chip && ['IRO', 'PYR', 'OMN'].includes(g.it.chip));
        g.sound = g.it.chip ? (g.beam ? 'drop_unique' : 'drop_chip') : RARE_SOUND[q];
      } else { g.label = { credits: `${d.n} Credits`, stim: 'Stim', cell: 'Energy Cell', scan: 'Scan Charge', beacon: 'Recall Beacon' }[g.kind]; g.color = { credits: '#ffd76a', stim: '#ff7a7a', cell: '#7ab8ff', scan: '#b8ffe0', beacon: '#7fd8ff' }[g.kind]; }
      this.level.items.push(g);
    });
  }
  dropItem(it) { if (this.duel) { this.duel.bag.push(it); this.message('You get that back after the duel', '#9fe8ff'); } else if (this.party) this.party.drop(it, this.p.x, this.p.y); else this.scatter([{ kind: 'item', it }], this.p.x, this.p.y); }
  pickUp(g) {
    if (g.gone) return false;
    if (g.sid && this.party) { if (findSpot(this.hero.inv, g.it)) this.party.claim(g); else this.warn('No room in your bag'); return false; }
    if (g.kind === 'item') {
      if (!autoPlace(this.hero.inv, g.it)) { this.warn('No room in your bag'); return false; }
      if (g.beam) this.message(`Picked up ${itemName(g.it)}`, g.color);
      sfx('pickup');
    } else if (!this.takeSupply(g)) return false;
    g.gone = true;
    this.level.items = this.level.items.filter((x) => x !== g);
    this.ui.changed?.();
    return true;
  }
  takeSupply(g) {
    const h = this.hero, CAP = { stim: this.S.stimCap, cell: this.S.stimCap, scan: 20, beacon: 10 }, key = { stim: 'stims', cell: 'cells', scan: 'scans', beacon: 'beacons' }[g.kind];
    if (g.kind === 'credits') { h.credits += g.n; float(this, this.p.x, this.p.y, `+${g.n}`, '#ffd76a', 12); sfx('credits'); return true; }
    if (h[key] >= CAP[g.kind]) return false;
    h[key]++; sfx('pickup'); return true;
  }
  useStim(kind) {
    const { p, S, hero } = this;
    if (p.dead) return;
    if (kind === 'stim') {
      if (!hero.stims) return this.warn('No stims left');
      if (p.stimT > 0.6 || p.life >= S.maxLife) return;
      hero.stims--; p.stimT = 2.2; p.stimRate = (30 + S.maxLife * 0.42) / 2.2; p.life = Math.min(S.maxLife, p.life + S.maxLife * 0.08);
    } else {
      if (!hero.cells) return this.warn('No energy cells left');
      if (p.cellT > 0.6 || p.energy >= S.maxEnergy) return;
      hero.cells--; p.cellT = 1.6; p.cellRate = (20 + S.maxEnergy * 0.5) / 1.6;
    }
    flash(this, p.x, p.y, 1.1, kind === 'stim' ? '#ff7a7a' : '#7ab8ff'); sfx('stim'); this.ui.changed?.();
  }

  // ---------- death and rewards ----------
  /** Only where the monsters are decided. by: the seat of whoever landed the blow. */
  killMonster(m, o = {}, by = this.me) {
    m.life = 0;
    deathEffects(this, m);
    if (m.def.boss) for (const q of this.level.mons) if (alive(q)) { q.noLoot = true; this.after(rng.range(0.2, 1.2), () => alive(q) && hurtMonster(this, q, { phys: q.maxLife * 9 }, { src: 'env' })); }
    this.party?.slain(this.level, m, o.self ? -1 : by);
    if (this.here) this.reward(m, !this.party || (by === this.me && !o.self));
  }
  /** What a dead monster is worth to you. Teammates on the floor each get this in full. mine: you landed the blow. */
  reward(m, mine) {
    const { hero, S } = this, gap = hero.level - m.lvl;
    const ups = gainXp(hero, m.xp * (gap > 5 ? Math.max(0.05, 1 - (gap - 5) * 0.16) : 1));
    if (ups) this.levelUp(ups);
    hero.kills++;
    if (mine && !this.p.dead) {
      if (S.lifeOnKill) this.p.life = Math.min(S.maxLife, this.p.life + S.lifeOnKill);
      if (S.energyOnKill) this.p.energy = Math.min(S.maxEnergy, this.p.energy + S.energyOnKill);
      runProcs(this, 'kill', m);
    }
    if (!m.noLoot) {
      this.scatter(rollDrops(tableFor(m), m.lvl, { ...this.luck(), mult: m.loot }), m.x, m.y);
    }
    if (m.key === 'cutter' && !hero.quests.cutter) { hero.quests.cutter = true; hero.skillPoints++; this.message('The Cutter is dead. +1 skill point.', '#ffe45c'); }
    if (m.def.boss) this.bossDown();
    this.ui.changed?.();
  }
  bossDown() {
    const { hero } = this, tier = this.run.tier, key = `foreman${tier}`;
    this.run.cleared.boss = true;
    this.shake = 16; sfx('level');
    if (!hero.quests[key]) { hero.quests[key] = true; hero.skillPoints += 2; this.message('First kill at this Threat Level: +2 skill points', '#ffe45c'); }
    if (tier < 3 && hero.tierUnlocked === tier) { hero.tierUnlocked = tier + 1; this.message(`${TIER_NAMES[tier + 1]} unlocked at the town lift`, '#ff9a6a'); }
    this.banner('Shift Over', 'The Foreman is dead', '#ffd27a');
    this.save();
  }
  levelUp() {
    const { p, hero } = this;
    this.refresh(); if (!p.dead) { p.life = this.S.maxLife; p.energy = this.S.maxEnergy; }
    ring(this, p.x, p.y, 2.4, '#ffe45c', 0.7, { thick: true }); flash(this, p.x, p.y, 3, '#ffe9a0', 0.6); burst(this, p.x, p.y, '#ffe45c', 30, { glow: true, up: 160, life: 0.9 });
    sfx('level'); this.banner(`Level ${hero.level}`, '5 attribute points, 1 skill point', '#ffe45c'); this.save();
  }
  playerDied(killer) {
    const { p, hero, S } = this;
    if (p.dead) return; if (this.level.arena) { knockedOut(this, killer); return; }
    Object.assign(p, { dead: true, life: 0, act: null, dash: null, intent: null, barrier: 0, stimT: 0, cellT: 0, chill: 0, buffs: [], rv: 0 });
    burst(this, p.x, p.y, '#b3262a', 30, { up: 120 }); sfx('death'); this.shake = 10; this.rumble(1, 1, 500);
    hero.deaths++;
    if (hero.hardcore) hero.dead = true;
    this.pets.forEach((t) => { t.life = 0; });
    // With teammates in the game you are only down. The price is paid if you give up and wake in town.
    const lost = hero.hardcore ? 0 : Math.floor(hero.credits * 0.1);
    if (this.party?.size > 1) this.down = { lost }; else this.payDeath(lost);
    this.save();
    this.ui.died({ killer: killer?.name, lost, hardcore: hero.hardcore, S, down: Boolean(this.down) });
  }
  payDeath(lost) {
    const { p, hero } = this; this.down = null;
    if (hero.hardcore) return;
    hero.credits -= lost;
    const items = stripAll(hero);
    if (Object.keys(items).length) this.bodies = [...this.bodies, { floor: this.level.floor, x: p.x, y: p.y, items }];
  }
  respawn() {
    if (this.duel) { goHome(this); return; }
    if (this.down) this.payDeath(this.down.lost);
    this.p.dead = false; this.pets = []; this.setPortal(this.me, null); this.refresh();
    this.p.life = this.S.maxLife; this.p.energy = this.S.maxEnergy;
    this.enter(0, 'start');
    if (this.bodies.length) this.message('Your gear is still on your body, where you fell.', '#ffcf8a');
  }
  /** A teammate got you up, gear and all. */
  revive() {
    const { p, hero } = this; this.down = null; hero.dead = false; this.refresh();
    Object.assign(p, { dead: false, rv: 0, life: this.S.maxLife * 0.4, energy: Math.max(p.energy, this.S.maxEnergy * 0.3), safe: 2 });
    ring(this, p.x, p.y, 2, '#7dffb0', 0.6, { thick: true }); flash(this, p.x, p.y, 2.4, '#7dffb0', 0.5); sfx('stim');
    this.save(); this.ui.revived?.();
  }
  /** While you are down: a teammate standing close brings you round. */
  waitForHelp(dt) {
    const { p } = this, near = this.allies.some((a) => !a.p.dead && dist(a.p, p) < 1.6);
    p.rv = Math.max(0, p.rv + (near ? dt : -dt) / REVIVE);
    if (p.rv >= 1) this.revive();
  }
  recover(o) {
    const { hero } = this, left = {};
    for (const s in o.corpse.items) {
      const it = o.corpse.items[s]; if (!wearAgain(hero, s, it)) left[s] = it;
    }
    if (Object.keys(left).length) { o.corpse.items = left; this.warn('Bag full. Some gear is still here.'); } else {
      this.bodies = this.bodies.filter((c) => c !== o.corpse); o.gone = true;
      this.level.objs = this.level.objs.filter((x) => x !== o); this.message('Gear recovered', '#9fe8ff');
    }
    sfx('equip'); this.refresh(); this.save();
  }
  /** Changes to your other weapon set, as soon as the attack under way is over. In the inventory it is at once, even if that set is empty. */
  swapWeapons(inBag = false) {
    const { p, hero } = this; if (p.dead) return;
    if (!inBag && spareEmpty(hero)) { this.warn('Your other weapon set is empty. Fill it in the inventory'); return; }
    if (p.act && !inBag) { p.swap = true; return; }
    p.swap = false; swapSets(hero); this.refresh(); { const w = this.S.weapon; sfx(`draw_${w.gun ? 'gun' : w.type === 'fist' ? 'fist' : w.psi || w.type === 'focus' ? 'psi' : 'melee'}`); }
    if (!inBag) float(this, p.x, p.y, hero.equip.weapon ? itemName(hero.equip.weapon) : 'Fists', hero.equip.weapon ? itemColor(hero.equip.weapon) : '#cfd8df', 12);
    this.save();
  }
  /** A hit on something solid. Scenery wears down, then comes apart. Crates and barrels go at once, chests and lifts hold. */
  dent(o, k = 1) {
    if (o.gone || o.type === 'rubble') return; if (o.breakable) { this.breakProp(o); return; }
    const [tough, stuff] = SCENERY[o.type] || [0, 'metal']; chips(this, o.x, o.y, stuff, k > 2 ? 6 : 2); sfx(stuff === 'metal' ? 'hit_metal' : 'rock_chip', Math.min(1, 0.25 + k * 0.2), 0.8, o);
    if (!tough) return;
    o.hp = (o.hp ?? tough) - k; o.hitT = this.time;
    if (o.hp <= 0) this.breakProp(o); else this.wire?.('dent', o.i, o.hp);
  }
  breakProp(o) {
    if (o.gone || o.type === 'rubble') return;
    if (SCENERY[o.type]) {
      const [, stuff, color] = SCENERY[o.type], was = o.type; this.wire?.('broke', o.i); this.clearProp(o);
      chips(this, o.x, o.y, stuff, 14); burst(this, o.x, o.y, color, 14, { up: 110, speed: 3 }); smoke(this, o.x, o.y, 3, '#6b6154'); this.shake = Math.max(this.shake, 2);
      sfx(stuff === 'metal' ? 'die_machine' : 'rock_break', undefined, 0.9, o); if (was === 'crystal') sfx('ice', undefined, 0.8, o);
      if (LAST_LIGHT[was]) flash(this, o.x, o.y, 1.6, LAST_LIGHT[was], 0.2);
      this.spoils(was, o); return;
    }
    this.wire?.('broke', o.i); this.clearProp(o);
    const L = this.level;
    burst(this, o.x, o.y, o.type === 'crate' ? '#a8834f' : '#d0553a', 12, { up: 90 }); smoke(this, o.x, o.y, 2); sfx('crate', undefined, 1, o);
    if (o.type === 'barrel') this.after(0.08, () => { const d = 9 * (1 + L.mlvl * 0.55); explode(this, o.x, o.y, 1.9, { heat: d }, { src: 'env' }); blastPlayers(this, o.x, o.y, 1.7, { heat: d * 0.45 }, null); });
    else this.scatter(rollDrops('crate', L.mlvl, this.luck()), o.x, o.y);
  }
  /** Crystals are worth a few credits. Everyone on the floor finds their own. */
  spoils(was, o) { if (was === 'crystal' && rng.chance(0.4)) this.scatter([{ kind: 'credits', n: Math.round((3 + this.level.mlvl * 1.6) * rng.range(0.6, 1.4)) }], o.x, o.y); }
  /** Takes it out of the way. Crates and barrels vanish, other scenery leaves rubble you can walk over. */
  clearProp(o) {
    const L = this.level; L.block[(o.y | 0) * L.w + (o.x | 0)] = 0; this.flowAt = '';
    if (o.type === 'crack') this.breach(o);
    if (SCENERY[o.type]) Object.assign(o, { was: o.type, type: 'rubble', solid: false }); else { o.gone = true; L.objs = L.objs.filter((x) => x !== o); }
  }
  /** The cracked wall is down, and what was hidden behind it is part of the floor. */
  breach(o) {
    const L = this.level; L.tiles[(o.y | 0) * L.w + (o.x | 0)] = 1; if (L.view) L.view.stale = true; L.mapDirty = true; this.sightT = 0; this.shake = Math.max(this.shake, 7);
    this.message('The wall gives way. There is a hidden room behind it.', '#ffe45c'); this.rumble(0.8, 0.5, 260);
  }
  /** During a duel the save keeps the supplies you came in with, so closing the page then loses nothing. */
  save() { this.sinceSave = 0; const D = this.duel; this.ui.save?.(D ? { ...this.hero, ...D.kit, held: this.hero.held || D.bag[0] || null } : this.hero); }

  // ---------- the clock ----------
  update(dt, ctl) {
    this.party?.receive(); tickDuel(this, dt); const { p, level: L } = this; if (this.duel?.phase === 'count') ctl = { ...ctl, move: null, order: null, held: ctl.held.map(() => false) };
    if (L.arena) standIns(this);
    this.time += dt; this.sinceSave += dt; this.hero.played += dt;
    this.shake = Math.max(0, this.shake - dt * 26);
    if (this.lastHit && ((this.lastHit.t -= dt) <= 0 || !alive(this.lastHit.m))) this.lastHit = null;
    this.live(true); this.spot = p;
    for (const t of this.timers) if ((t.t -= dt) <= 0 && t.level === this.level) t.fn();
    this.timers = this.timers.filter((t) => t.t > 0);

    updatePlayer(this, ctl, dt);
    if (this.level !== L) { this.live(false); return; } // walked through a door
    if ((this.sightT -= dt) <= 0) { this.sightT = 0.12; updateSight(L, p.x, p.y, this.sight(L)); }
    updatePets(this, dt);
    if (L.arena) { /* only the stand-ins are here, and they follow the players */ } else if (this.auth) swarm(this, dt); else glideMonsters(L, dt);
    this.spot = p; trapsOnUs(this, dt);
    this.updateProjectiles(dt);
    this.updateAreas(dt);
    this.live(false);
    if (this.down) this.waitForHelp(dt);
    this.updateItems(dt);
    updateFx(this, dt);
    this.party?.tick(dt);
    if (this.sinceSave > 20 && !this.p.dead) this.save();
  }

  updateProjectiles(dt) {
    const L = this.level, p = this.p;
    for (const b of L.projs) {
      this.spot = b;
      if (b.lob) {
        b.t += dt / b.dur; const k = Math.min(1, b.t);
        b.x = lerp(b.x0, b.x1, k); b.y = lerp(b.y0, b.y1, k); b.h = Math.sin(k * Math.PI) * 60;
        if (b.t >= 1) { b.life = -1; b.land(b.x1, b.y1); } else b.life = 1;
        continue;
      }
      b.life -= dt;
      if (b.erratic) { const a = Math.atan2(b.vy, b.vx) + rng.range(-9, 9) * dt, v = Math.hypot(b.vx, b.vy); b.vx = Math.cos(a) * v; b.vy = Math.sin(a) * v; }
      const steps = Math.ceil((Math.hypot(b.vx, b.vy) * dt) / 0.25);
      for (let i = 0; i < steps && b.life > 0; i++) {
        b.x += (b.vx * dt) / steps; b.y += (b.vy * dt) / steps;
        const o = coverAt(L, b.x, b.y);
        if (o && !b.hits.has(o)) { // cover: it stops the shot, unless the shot pierces
          b.hits.add(o); const x = b.x - b.vx * 0.012, y = b.y - b.vy * 0.012;
          burst(this, x, y, b.color, 2, { glow: true, speed: 1.4 });
          if (b.team === 'p') { this.dent(o, b.heft || 1); b.onHit?.(x, y, null); }
          if (b.team === 'm' || b.pierce-- <= 0) { b.life = 0; break; }
        }
        if (isRock(L, b.x, b.y)) { b.life = 0; if (b.team === 'p') this.scar(b.x - b.vx * 0.014, b.y - b.vy * 0.014); burst(this, b.x - b.vx * 0.01, b.y - b.vy * 0.01, b.color, 3, { glow: true, speed: 1.6 }); b.onHit?.(b.x - b.vx * 0.02, b.y - b.vy * 0.02, null); break; }
        if (b.team === 'x') { // a teammate's shot: they work out the damage, this is only the picture
          if (L.arena && !p.dead && b.life > 0 && Math.hypot(p.x - b.x, p.y - b.y) < p.r + b.r && b.pierce-- <= 0) b.life = 0;
          const m = L.mons.find((q) => alive(q) && !b.hits.has(q) && Math.hypot(q.x - b.x, q.y - b.y) < q.r + b.r); if (m) { b.hits.add(m); if (b.pierce-- <= 0) b.life = 0; }
        } else if (b.team === 'p') {
          const m = L.mons.find((o) => alive(o) && !b.hits.has(o) && Math.hypot(o.x - b.x, o.y - b.y) < o.r + b.r);
          if (m) {
            b.hits.add(m);
            const n = Math.hypot(b.vx, b.vy);
            hurtMonster(this, m, b.dmg(), { src: b.src || 'player', weapon: b.weapon, slow: b.slow, knock: b.weapon ? { x: b.vx / n, y: b.vy / n, d: 0.06 } : undefined });
            b.onHit?.(b.x, b.y, m);
            if (b.pierce-- <= 0) b.life = 0;
          }
        } else {
          if (!p.dead && Math.hypot(p.x - b.x, p.y - b.y) < p.r + b.r) { hurtPlayer(this, b.dmg, b.src); b.life = 0; } else {
            const t = this.pets.find((o) => o.life > 0 && !o.untargetable && Math.hypot(o.x - b.x, o.y - b.y) < o.r + b.r);
            if (t) { hurtPet(this, t, b.dmg); b.life = 0; } else if (this.allies.some((a) => !a.p.dead && Math.hypot(a.p.x - b.x, a.p.y - b.y) < a.p.r + b.r)) b.life = 0;
          }
          if (b.life <= 0) burst(this, b.x, b.y, b.color, 5, { glow: true });
        }
      }
    }
    L.projs = L.projs.filter((b) => b.life > 0);
  }
  /** A shot or a blast has hit the mine wall: stone flies, and some of it stays on the floor. */
  scar(x, y, n = 2) { const L = this.level, k = L.kind[(y | 0) * L.w + (x | 0)]; chips(this, x, y, k === 3 ? 'flesh' : 'stone', n); sfx('rock_chip', Math.min(1, n * 0.15), 0.7, { x, y }); }
  updateAreas(dt) {
    const L = this.level, { p } = this;
    for (const a of L.areas) {
      a.t -= dt; a.tick -= dt;
      if (a.harm && a.tick <= 0) { // left behind by a monster: it burns you and your machines
        a.tick = 0.25; const on = (o) => Math.hypot(o.x - a.x, o.y - a.y) < a.r + o.r * 0.4;
        if (!p.dead && on(p)) hurtPlayer(this, { [a.el]: a.harm * 0.25 }, a.src?.def ? a.src : { name: 'Burning Ground', lvl: L.mlvl, def: {}, slow: 0 }, { dot: true });
        for (const t of this.pets) if (t.life > 0 && t.kind !== 'drone' && !t.untargetable && on(t)) hurtPet(this, t, { [a.el]: a.harm * 0.25 });
      }
      if (!a.dps || a.tick > 0) continue;
      a.tick = 0.25;
      for (const m of foesIn(this, a.x, a.y, a.r)) hurtMonster(this, m, { [a.el]: a.dps * 0.25 }, { src: 'player', dot: true });
      const n = a.el === 'heat' ? 5 : 3;
      for (let i = 0; i < n; i++) { const g = rng.range(0, 6.28), q = Math.sqrt(rng.next()) * a.r; if (a.el === 'heat') burst(this, a.x + Math.cos(g) * q, a.y + Math.sin(g) * q, rng.pick(['#ff8a3c', '#ffd060', '#ff5a2c']), 1, { speed: 0.4, up: 90, g: 30, life: 0.7, size: 4.5, glow: true, z: 2 }); else smoke(this, a.x + Math.cos(g) * q, a.y + Math.sin(g) * q, 1, '#7fae3a'); }
    }
    L.areas = L.areas.filter((a) => a.t > 0);
  }
  updateItems(dt) {
    const L = this.level, p = this.p;
    for (const g of L.items) {
      const was = g.t; g.t += dt;
      if (was < 0.4 && g.t >= 0.4) { if (g.sound) sfx(g.sound, undefined, 1, g); if (g.beam) { flash(this, g.x, g.y, 3, g.color, 0.7); ring(this, g.x, g.y, 1.6, g.color, 0.6, { thick: true }); this.rumble(0.3, 0.8, 260); } }
      if (g.kind !== 'item' && g.t > 0.45 && !p.dead && dist(p, g) < 1.15) this.pickUp(g);
    }
  }
}
