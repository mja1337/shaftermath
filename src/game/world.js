// The running game: levels, travel, time, loot on the floor, death and rewards.
// Every player runs one of these for their own character. In co-op, src/net/party.js keeps them in step:
//   party  the link to teammates, or null when you play alone
//   auth   this browser decides what the monsters do (always, except for someone who joined)
//   here   false for the host's view of a floor that only teammates are on
//   allies teammates on this floor
import { cleanCrate } from './gamble.js';
import { generateFloor, lair, stairsUp, buildTown, buildArena, ARENA, FLOORS } from './mapgen.js';
import { updateSight, isRock, isFree, nearestFree, coverAt } from './path.js';
import { computeStats, gainXp, newRun, cleanShift, modernise, beaten, openLifts, leaveMine, mineOf, cleanMines, spareEmpty, swapSets, stripAll, wearAgain, placeFor, settleHands, unspent } from './hero.js';
import { floorLevel, pitOf, TIER_NAMES, CROWD } from '../data/monsters.js';
import { ruleNames, knownRules, PLAIN } from '../data/rules.js';
import { FIRST, ZONES, nth, floorLabel, liftOn, zoneOf, bossOf, MIDNIGHT } from '../data/depth.js';
import { rulesOn, sumOn, digSeed, shiftOf, STAND_IN } from '../data/overtime.js';
import { dayKey, dayName, dailyShift, cleanDaily, beats, clockText } from '../data/daily.js';
import { jobText, jobFloors, knownJob, finished, offers, remember } from '../data/contracts.js';
import { setQuota, owing, openShaft, overPay } from './overtime.js';
import { placeJob, tickJob, glideJob, payDrops } from './contract.js';
import { cleanStar, GOLD } from '../data/star.js';
import { onKill, onStim, onCell, onCredits, bounce, tickKnacks } from './knacks.js';
import { fallen, hop } from './forms.js';
import { GRADES, FLAT, WAIT, beaconHue, cleanGrades, gradeAt, gradeName, gradeText } from '../data/supplies.js';
import { placeShrine, bless } from './shrines.js';
import { hire, seat, starDrops } from './star.js';
import { press, readPlacard, rich, stage, tickKettle, useValve } from './kettle.js';
import { PRESSURE } from '../data/kettle.js';
import { FITTED, file, fitOut, foam, heading, mainCause, pick, scorch, tickFit, tickSelf, useFitting } from './memos.js';
import { MEMOS, cleanBook } from '../data/memos.js';
import { FOLK } from '../data/folk.js';
import { cleanFolk, sought, mealStats, settle, knocking, leave, farewell, moveIn, news } from './folk.js';
import { DIM, BREAK_NOISE } from '../data/senses.js';
import { ROOM, doorOf, makeRoom } from './arrive.js';
import { exposure, hear, rouse } from './senses.js';
import { SCENERY, LAST_LIGHT } from '../data/scenery.js';
import { itemColor, itemName, isCorker, CORKER_COLOR } from './items.js';
import { autoPlace, findSpot } from './grid.js';
import { rollDrops, tableFor } from './loot.js';
import { makePlayer, updatePlayer } from './player.js';
import { updatePets } from './skills.js';
import { spawnFloor, bend, swarm, glideMonsters, deathEffects, risesAgain, walled } from './monsters.js';
import { setTide, swell } from './water.js';
import { tickClock, flicker } from './office.js';
import { propGone, tickRoof } from './seam.js';
import { gape } from './hewer.js';
import { fined, refund, kitOf, tickMotion, adjourn } from './staff.js';
import { tickTraining, muttering } from './skully.js';
import { lairOf } from '../data/skully.js';
import { hurtMonster, hurtPlayer, hurtPet, explode, foesIn, hitProps, alive, blastPlayers, runProcs, stung } from './combat.js';
import { tickTalk } from './talk.js';
import { updateFx, burst, flash, ring, float, smoke, chips, glory, tickGlory, tickShards } from './fx.js';
import { counted, tickSpree } from './spree.js';
import { trapsOnUs, disarm, SWITCHES } from './traps.js';
import { standIns, tickDuel, knockedOut, goHome } from './duel.js';
import { sfx, tap } from '../core/audio.js';
import { rng, lerp, clamp, dist, newSeed, seeded } from '../core/util.js';

const RARE_SOUND = { normal: 'drop_normal', magic: 'drop_magic', rare: 'drop_rare', set: 'drop_set', unique: 'drop_unique' };

/** Where each kind of supply is kept on the character, and what to call them when you have no room for more. */
const KEPT = { stim: 'stims', cell: 'cells', scan: 'scans', beacon: 'beacons' }, MANY = { stim: 'Stims', cell: 'Energy cells', scan: 'Scan charges', beacon: 'Beacons' };
/** Where each player's beacon comes out in town. */
const GATES = [[15.5, 18.5], [13.5, 18.5], [12.5, 15.5], [18.5, 14.5], [17.5, 19.8], [11.4, 19.4]];
/** Bodies brought up to town, laid out in a row. */
/** Bodies in town lie in a row right by the Mine Lift, where you look first. */
const broughtUp = (list) => list.map((c, i) => ({ ...c, floor: 0, x: 17 + (i % 4) * 1.1, y: 13.2 + Math.floor(i / 4) }));
/** Sounds teammates hear. The rest (menus, loot, your own hits) stay private. */
export const HEARD = /^(rock_|shot_|swing|fire|flame|ice|volt|explode|slam|rail|charge|throw|gas|blink|summon|stim|shout|screech|spit|boss|die|petdie|pump|cart_|job_step|crate|chest|level|death|block|slosh|sluice|chain|zap|shell|stamp|printer|gavel|paper|shriek|fuse|snort|burrow|rumble|drill|prop_up|jet|hiss|toot|strip|shovel|inhale|warden|plates_|parry|bones|snap$)/;
/** Seconds a teammate has to stand by you to get you up. */
export const REVIVE = 2.5;

export class Game {
  /** @param ui callbacks: banner, message, openPanel, died, save, changed. @param join (game) => party, when joining someone else's game */
  constructor(hero, ui, join = null) {
    Object.assign(this, { hero, ui, p: makePlayer(), pets: [], skip: [], fx: [], floats: [], timers: [], levels: {}, time: 0, shake: 0, flow: null, flowAt: '', lastHit: null, portals: {}, warned: {}, sinceSave: 0, loud: 0 });
    Object.assign(this, { party: null, charts: {}, me: 0, auth: true, here: true, allies: [], crew: [], ids: { n: 0 }, wire: null, spot: this.p, down: null, duel: null, dare: null, wait: null, wins: {}, pit: 1, fines: {}, harm: [], cause: null, memo: null });
    const lost = broughtUp(hero.away || []); modernise(hero); cleanShift(hero.run); cleanMines(hero); hero.daily = cleanDaily(hero.daily); hero.deep = Math.max(0, Math.round(hero.deep) || 0); hero.star = cleanStar(hero.star); hero.crate = cleanCrate(hero.crate); hero.fired = Math.max(0, Math.round(hero.fired) || 0); hero.book = cleanBook(hero.book); cleanFolk(hero); cleanGrades(hero); // lost: left behind in someone else's mine
    if (join) { this.party = join(this); this.bodies = lost; } else { hero.run.corpses = broughtUp([...hero.run.corpses, ...lost]); hero.away = []; } // whoever has been away finds their body in town, next to the lift: down in the mine it only looked as if it had gone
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
    settleHands(this.hero); const meal = mealStats(this.hero, shiftOf(this.run)); this.S = computeStats(this.hero, [...this.p.buffs.map((b) => b.stats), ...(meal ? [meal] : [])]);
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
    if (!L && floor === ARENA) { L = this.levels[floor] = buildArena(this.pit); L.born = []; L.objs.forEach((o, i) => { o.i = i; }); L.mlvl = this.hero.level; L.rules = PLAIN; }
    if (!L) {
      const { run } = this, dug = digSeed(run, floor), rules = floor ? sumOn(run, floor) : PLAIN; L = this.levels[floor] = floor ? generateFloor(floor, dug, rules) : buildTown(); if (floor === FIRST && !run.over) stairsUp(L); /* a shift that starts in Overtime has nothing above it */ L.rules = rules; if (floor) { placeJob(L, run); placeShrine(L, run); if (floor === lairOf(run)) lair(L, dug); if (!run.daily) { fitOut(L, pick(this.books, L, dug), dug); stage(L, this.books, dug); } }
      L.born = []; L.objs.forEach((o, i) => { o.i = i; });
      L.mlvl = floor ? floorLevel(floor, run.tier) : 0;
      // On a daily shift the monsters come from the date as well
      if (floor && run.daily) seeded(dug ^ Math.imul(floor + 3, 0x2545f491), () => spawnFloor(L, L.mlvl)); else if (floor) spawnFloor(L, L.mlvl);
      if (floor) { for (const s of this.stars(floor)) seat(L, L.mlvl, s); for (const id of this.missing(floor)) settle(L, id); }
      const copied = [this.hero, ...[...(this.party?.team?.values() || [])].map((a) => a.hero)]; // the Replacement copies one of whoever is in the game
      for (const m of L.mons) { m.id = ++this.ids.n; m.home = { x: m.x, y: m.y }; bend(m, rules); if (m.key === 'double') m.kit = kitOf(copied[(dug + floor) % copied.length]); }
      if (nth(floor)) setQuota(L, run.met); else if (bossOf(floor) && this.opened(floor)) openShaft(L);
      this.chart(L);
    }
    return L;
  }
  /** What you have uncovered of a floor outlasts the floor itself: when it is dug again from the same seed, the map is still there. Not on a daily shift, which is a race. */
  chart(L) {
    const { run } = this, k = `${digSeed(run, L.floor)}.${L.floor}`, c = this.charts[k]; if (run.daily || !L.floor || L.arena) return L;
    if (c?.map.length === L.explored.length) L.explored = c.map; this.charts[k] = { map: L.explored }; if (!c?.items) return L;
    L.items = c.items; L.ground = c.ground; for (const g of L.items) if (!isFree(L, g.x, g.y, 0.1)) { const q = nearestFree(L, g.x, g.y, 0.3); if (q) Object.assign(g, { x: q.x, y: q.y }); }
    return L;
  }
  /** These floors are dug again, from the same seed, the next time somebody goes there. Whatever was left on the ground stays. */
  redig(floors) {
    for (const f of floors) { const L = this.levels[f], c = L && this.charts[`${digSeed(this.run, L.floor)}.${f}`]; if (c) Object.assign(c, { items: L.items.filter((g) => !g.gone), ground: L.ground }); if (L?.floor && !L.arena) delete this.levels[f]; }
  }
  /** True once the shaft at the bottom of a pit is open: its boss is dead. The daily shift ends with the Foreman, and the last shaft of all only opens on Threat Level Midnight. */
  opened(floor) { const { run } = this; return Boolean(run.cleared[bossOf(floor)]) && !run.daily && (floor < FLOORS || run.tier === MIDNIGHT); }
  /** Whether Overtime is open. */
  get below() { return this.run.over || this.opened(FLOORS); }
  /** Whether a floor can be reached on this shift: down the shaft of the zone above it, or by a lift that is already running. */
  reachable(floor) {
    const { run } = this; if (nth(floor)) return this.below && floor <= Math.max(FIRST, run.met + 1); if (!floor) return true;
    const z = ZONES[zoneOf(floor)], i = ZONES.indexOf(z); return !run.over && (!i || this.opened(ZONES[i - 1].to) || run.lifts.some((f) => f >= z.from && f <= z.to));
  }
  /** A daily shift is the same for everyone, so nobody in it is there because of you. A shift that starts in Overtime has nowhere for them. */
  get bare() { return Boolean(this.run.daily || this.run.over); }
  /** Every player's Employee of the Month who is due on this floor. The job starts in the mine after the one where it was won. */
  stars(floor) { return this.bare ? [] : [this.hero, ...[...(this.party?.team?.values() || [])].map((a) => a.hero)].map((h) => h.star).filter((s) => s?.floor === floor && s.seed !== shiftOf(this.run)); }
  /** Everyone's Accident Book. */
  get books() { return [this.hero, ...[...(this.party?.team?.values() || [])].map((a) => a.hero)]; }
  /** The people waiting to be found on this floor: anyone that somebody in the game still has to rescue. */
  missing(floor) { sought(this.hero, shiftOf(this.run), this.bare); return this.bare ? [] : Object.keys(FOLK).filter((k) => FOLK[k].floor === floor && [this.hero, ...[...(this.party?.team?.values() || [])].map((a) => a.hero)].some((h) => h.search?.who.includes(k) && !h.folk?.includes(k))); }
  arrive(floor, via = 'start') {
    sought(this.hero, shiftOf(this.run), this.bare);
    this.party?.leaving();
    const L = this.level = this.floorAt(floor); this.timers = []; L.projs = []; L.areas = [];
    this.layBodies(); this.gates();
    if (this.auth) makeRoom(L, via, this.party?.who(floor), this.time); // a guest's host has done it already
    const at = doorOf(L, via), [ox, oy] = [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0.7, 0.7], [-0.7, 0.7]][this.me];
    const to = nearestFree(L, at.x + ox, at.y + oy, 0.32) || L.start;
    Object.assign(this.p, { x: to.x, y: to.y, act: null, dash: null, intent: null, path: null, reel: null, safe: ROOM.safe, chill: 0, stamped: 0, lift: 0, mark: null, stand: null, dug: null, hook: null });
    this.pets = this.pets.filter((t) => !t.fixed);
    this.pets.forEach((t, i) => Object.assign(t, nearestFree(L, to.x + Math.cos(i) * 0.8, to.y + Math.sin(i) * 0.8, 0.3) || to));
    this.flowAt = ''; L.mapDirty = true; this.sightT = 0; this.lastHit = null;
    updateSight(L, to.x, to.y, this.sight(L));
    this.banner(L.name, L.town ? 'Safe ground' : L.arena ? 'Last one standing wins' : [nth(floor) ? '' : `Floor ${floor}`, TIER_NAMES[this.run.tier], ...ruleNames(rulesOn(this.run, floor))].filter(Boolean).join(' · '));
    if (floor === FIRST && !this.run.met) this.message('Overtime has no end. Meet the quota on each floor to open the way down', '#ffcf8a');
    const s = this.hero.star; if (s && L.mons.some((m) => m.star === s.id && alive(m))) this.message(`${s.name} works on this floor now`, GOLD); if (L.objs.some((o) => o.lost)) this.message('Somebody is knocking on a wall down here', '#ffe9b0');
    if (L.memos?.length && !L.noticed) { L.noticed = true; this.message(`Changed by your accidents: ${L.memos.map((m) => `${MEMOS[m.id].short}${m.cert ? '' : `, but ${MEMOS[m.id].but}`}`).join(' · ')}`, '#ffcf8a'); }
    if (L.town && !this.hero.lesson && !this.hero.kills && !Object.keys(this.hero.tales || {}).length) this.message('Everyone here remembers the night it happened. Go and say hello', '#ffe9b0');
    this.party?.arrived();
    this.hold?.(L); this.pendingSave = true; this.drawn = false; this.holdSave = 0;
  }
  /** Starts the mesh of a floor the player is standing next to a way into. */
  ahead() {
    if (!this.mesh || this.p.dead) return; const L = this.level, p = this.p, near = (o) => Math.hypot(o.x - p.x, o.y - p.y) < 3.2;
    const warm = (f) => { if (f == null || f === L.floor || f < 0) return; if (this.guest && !this.levels[f]) return; if (f && !this.reachable(f)) return; this.mesh(this.levels[f] || this.floorAt(f)); };
    for (const o of L.objs) {
      if (!near(o)) continue;
      if (o.type === 'down') warm(L.floor + 1); else if (o.type === 'up') warm(L.floor - 1);
      else if (o.type === 'lift' && liftOn(this.run, o)) warm(L.town ? [...this.run.lifts].sort((a, b) => a - b).at(-1) : 0);
      else if (o.type === 'portal') warm(L.town ? this.portals[o.seat]?.floor : 0);
    }
  }
  /** Your own bodies on this floor. */
  layBodies() {
    const L = this.level, shut = (q) => { const v = walled(L, q.x, q.y); return v && !L.tiles[v.door.y * L.w + v.door.x]; }; L.objs = L.objs.filter((o) => o.type !== 'corpse');
    for (const c of this.bodies) if (c.floor === L.floor) {
      if (!isFree(L, c.x, c.y, 0.2) || shut(c)) { const q = nearestFree(L, c.x, c.y, 0.3), { x, y } = q && !shut(q) ? q : L.start; Object.assign(c, { x, y }); } // an update may have changed the shape of the floor, or a wall you broke is whole again
      L.objs.push({ type: 'corpse', x: c.x, y: c.y, r: 0.5, name: 'Your Body', corpse: c });
    }
  }
  /** Further in Office Hours, when the lights are on. */
  sight(L) { return L.town ? 30 : L.arena ? 17 : Math.max(this.light + 3, L.clock < 0 ? 0 : 15 * L.glow); }
  /** How far your lamp reaches here, on or off. It takes a moment to brighten or fade. */
  get light() { const { p, level: L } = this; return L.town || L.arena ? this.lamplight : lerp(DIM, this.lamplight, p.glow); }
  /** How far it shines when it is on. */
  get lamplight() { const { rules, fuse, memos } = this.level, k = fuse > 0 && memos.find((m) => m.id === 'volt'); return this.S.lightRadius * rules.light * (k && !k.cert ? MEMOS.volt.dark(k.rev) : 1); }
  toggleLamp() {
    const { p, level: L } = this; if (p.dead) return; if (L.town || L.arena) { this.warn('There is light enough here'); return; }
    p.lamp = !p.lamp; this.sightT = 0; sfx('lamp', p.lamp ? 1 : 0);
  }
  /** Something loud. Whatever hears it comes to look, and the host's browser works out who does. @param reach in tiles */
  noise(reach, at = this.spot) {
    const L = this.level; if (!reach || L.town || L.arena) return; this.loud = Math.max(this.loud, reach);
    if (this.auth) hear(this, at.x, at.y, reach); else this.party.tell('noise', [at.x, at.y, reach]);
  }
  /** Beacons that open onto this floor: yours and your teammates'. In town, the fight promoter turns up once there is someone to fight. */
  gates() {
    const L = this.level; L.objs = L.objs.filter((o) => o.type !== 'portal' && o.npc !== 'promoter');
    if (L.town && this.party?.size > 1) { L.objs.push({ type: 'npc', npc: 'promoter', name: 'Mags Haymaker', title: 'Fight Promoter', look: 'brawler', face: 0.8, x: 19.5, y: 20.5, r: 0.45 }); }
    if (L.town) moveIn(this);
    for (const k in this.portals) {
      const q = this.portals[k], own = +k === this.me, whose = own ? 'Beacon' : `${q.name}'s beacon`;
      if (L.town) { const at = nearestFree(L, ...GATES[k], 0.35); L.objs.push({ type: 'portal', ...at, r: 0.6, seat: +k, name: own ? `${whose} to ${this.levels[q.floor]?.name || 'the mine'}` : whose }); }
      if (L.floor === q.floor) L.objs.push({ type: 'portal', x: q.x, y: q.y, r: 0.6, seat: +k, name: own ? 'Beacon to Town' : whose });
    }
  }
  setPortal(seat, q) { if (q) this.portals[seat] = q; else delete this.portals[seat]; if (this.level) this.gates(); if (seat === this.me) this.party?.tell('beacon', q || null); }
  /** The three contracts on Dot's desk. They stay the same until you start a shift. */
  offers(tier) { return offers(this.hero.board ||= newSeed(), tier, this.hero.past, openLifts(this.hero, tier).length - 1); }
  /** A fresh mine, in place of the one you had on that Threat Level. Those on the others stay as they are. Any bodies are carried up to town first. @param rules ids from data/rules.js @param job a contract, { id, zone, pay, big } @param more what else to set on the run, see hero.js */
  newShift(tier = this.run.tier, rules = [], job = null, more = {}) {
    if (this.guest) return this.warn('Only the host can start a new shift'); if (this.party?.ref.bout) return this.warn('Wait until the duel is over');
    const old = this.hero.run; leaveMine(this.hero, more.daily ? null : more.over ? 'over' : tier);
    this.hero.run = newRun(tier, rules, job, { ...(more.daily ? {} : { lifts: openLifts(this.hero, tier) }), ...more }); this.hero.board = newSeed(); if (this.run.job && !more.daily) this.hero.past = remember(this.hero.past, job.id, rules);
    this.moveIn(old); this.message(`New shift. ${this.terms}, all new floors.`, '#9fe8ff');
    return null;
  }
  /**
   * A contract, in the mine you have on that Threat Level: its rooms, the map you have uncovered, lifts, dead bosses, bodies and beacons all stay. Without a mine there yet, it starts one.
   * The floors it sends you to fill up again, and so do those of the job before it and any with somebody new waiting on them. Everything else is as you left it.
   */
  takeJob(tier, o) {
    if (this.guest) return this.warn('Only the host can take a contract'); if (this.party?.ref.bout) return this.warn('Wait until the duel is over');
    const { hero } = this, old = hero.run, here = mineOf(old) === tier, job = knownJob(o); if (!job) return null; if (!here && !hero.mines[tier]) return this.newShift(tier, o.rules, o);
    const run = hero.run = here ? old : leaveMine(hero, tier), again = [run.job, job].filter(Boolean).flatMap(jobFloors);
    Object.assign(run, { rules: knownRules(o.rules), job, shift: newSeed(), lifts: [...new Set([...run.lifts, ...openLifts(hero, tier)])] }); hero.board = newSeed(); hero.past = remember(hero.past, job.id, o.rules);
    if (!here) this.moveIn(old); else {
      const friends = [...(this.party?.team?.values() || [])].map((a) => a.hero), waits = (f) => Object.keys(FOLK).some((k) => FOLK[k].floor === f && friends.some((h) => !h.folk.includes(k))); // who a friend could find is only settled once they hear of it
      const list = Object.keys(this.levels).map(Number).filter((f) => f && f !== ARENA && (again.includes(f) || this.stars(f).length || this.missing(f).length || waits(f))); this.redig(list); this.party?.newRun(list); this.arrive(0, 'lift');
    }
    const f = jobFloors(job); this.message(`${this.terms}. Your mine is as you left it, and floors ${f[0]} ${f.length > 2 ? 'to' : 'and'} ${f.at(-1)} have filled up again`, '#9fe8ff'); return null;
  }
  /** Over to another of your mines, which is as you left it. The first time, it is a new one. @param k a Threat Level, or 'over' */
  changeMine(k) {
    if (this.guest) return this.warn('Only the host can change mines'); if (this.party?.ref.bout) return this.warn('Wait until the duel is over');
    const { hero } = this, old = hero.run, been = hero.mines[k]; if (mineOf(old) === k || (k === 'over' ? !been : !(k >= 1 && k <= hero.tierUnlocked))) return null;
    hero.run = leaveMine(hero, k) || newRun(k, [], null, { lifts: openLifts(hero, k) }); this.moveIn(old);
    const top = Math.max(...this.run.lifts); this.message(`${this.terms}. ${been ? 'Just as you left it' : top > 1 ? `The lift goes down to floor ${top}` : 'A new mine, from floor 1'}`, '#9fe8ff'); return null;
  }
  /** The mine has just been changed. Everyone is in town, and so are the bodies from the old one. */
  moveIn(old) { this.hero.run.corpses = broughtUp(old.corpses); this.levels = { 0: this.levels[0] }; this.portals = {}; this.fines = {}; this.party?.newRun(); this.arrive(0, 'lift'); }
  /** The same shift that everyone gets that day. */
  dailyShift(tier = this.run.tier, day = dayKey()) { const d = dailyShift(day); return this.newShift(tier, d.rules, d.job, { seed: d.seed, daily: day }); }
  /** Straight to Overtime, for those who have already won their way there. Under Threat Level 3 for whoever did so when that was the last, until they have beaten Midnight. */
  overShift() { return this.newShift(beaten(this.hero, ZONES.length - 1, MIDNIGHT) ? MIDNIGHT : 3, [], null, { over: true, lifts: [FIRST], cleared: Object.fromEntries(ZONES.map((z) => [z.boss, true])) }); }
  /** This shift in a few words. */
  get terms() { const { tier, rules, job, daily, over } = this.run; return [daily && `Daily shift for ${dayName(daily)}`, over && 'Overtime', TIER_NAMES[tier], ...ruleNames(rules), job && jobText(job).name].filter(Boolean).join(', '); }
  /** A floor's part of the contract is done. Everyone hears of it, wherever they are, and each player is owed their own pay. */
  jobDone(floor) {
    const { job, tier } = this.run, h = this.hero; if (!job || job.done.includes(floor) || !jobFloors(job).includes(floor)) return;
    job.done.push(floor); if (this.auth) this.party?.tell('job', floor);
    if (finished(job)) {
      const today = this.today(); // the extra is paid once a day
      (h.owed ||= []).push({ pay: job.pay, big: job.big && !today?.paid, lvl: floorLevel(ZONES[job.zone].to, tier) }); h.jobs = (h.jobs || 0) + 1; news(h, 'job', jobText(job).name); if (today) today.paid = true;
      sfx('job_done'); this.banner('Contract Done', 'Dot has your pay, in town', '#7dffb0');
    } else this.message(`${jobText(job).name}: floor ${floor} is done, ${jobFloors(job).length - job.done.length} to go`, '#7dffb0');
    this.save();
  }
  /** Your record for the daily shift you are on. Null on any other shift, or if you have already played a later day. */
  today() { const { daily } = this.run, h = this.hero; if (!daily || h.daily?.day > daily) return null; if (h.daily?.day !== daily) h.daily = { day: daily, paid: false, best: null }; return h.daily; }
  /** The daily shift's clock. It starts when the first of you goes down, and stops when the contract is done and the Foreman is dead. */
  timeDaily(dt) {
    if (this.cheer && (this.cheer.t -= dt) <= 0) { sfx('job_done'); this.banner('Daily Shift Done', this.cheer.say, '#ffe45c'); this.cheer = null; }
    const { run } = this; if (!run.daily || run.finish) return;
    if (run.clock || this.inMine) run.clock += dt;
    if (this.auth && run.cleared.foreman && finished(run.job)) this.dailyDone(Math.max(1, Math.round(run.clock)), run.deaths, this.party?.size || 1);
  }
  get inMine() { const deep = (f) => f > 0 && f !== ARENA; return deep(this.level.floor) || [...(this.party?.team?.values() || [])].some((a) => deep(a.floor)); }
  dailyDone(secs, deaths, crew) {
    const { run } = this, d = this.today(), was = d?.best, res = { secs, deaths, crew, tier: run.tier }; Object.assign(run, { finish: secs, deaths }); if (this.auth) this.party?.tell('daily', [secs, deaths, crew]);
    const best = d && beats(res, was); if (best) { d.best = res; news(this.hero, 'daily', clockText(secs)); }
    // The banner waits its turn, behind the Foreman's and any level gained from his swarm
    this.cheer = { t: 2.5, say: `${clockText(secs)}${was ? (best ? '. Your best today' : `. Your best is still ${clockText(was.secs)}`) : ''}` }; this.message('Your time is on the notice board in town, and Dot has your pay', '#ffe45c'); this.save();
  }

  // ---------- Overtime ----------
  /** Enough of them are dead: the way down opens, and everyone on the floor is paid. */
  quotaMet(floor) {
    const { run, hero: h } = this, n = nth(floor), L = this.levels[floor]; if (!n || run.met >= floor) return; run.met = floor; if (this.auth) this.party?.tell('met', floor);
    if (!L) return; L.quota = null; const o = openShaft(L); if (L !== this.level) { this.save(); return; }
    const best = n > h.deep; if (best) h.deep = n;
    if (o) { ring(this, o.x, o.y, 2.6, '#ffb45a', 0.8, { thick: true, as: 'glad' }); flash(this, o.x, o.y, 3, '#ffb45a', 0.6); }
    this.shake = Math.max(this.shake, 5); sfx('job_done'); this.scatter(overPay(n, L.mlvl, undefined, this.hero.cls, this.run.tier), this.p.x, this.p.y);
    this.banner('Quota Met', best ? `New record: Overtime ${n}. The way down is open` : 'The way down is open', '#7dffb0'); this.save();
  }
  /** Somebody died in Overtime and is going back to town. With nobody else down there, it is over. @param seat who */
  fallen(seat) {
    if (!this.auth) return; const others = [[this.me, this.level.floor], ...[...(this.party?.team?.values() || [])].map((a) => [a.seat, a.sub])].some(([s, f]) => s !== seat && nth(f));
    if (!others) { this.run.dig++; this.party?.tell('over'); this.overOver(); }
  }
  /** Overtime starts from the top next time, on fresh floors. Any bodies down there are brought up to town. */
  overOver() {
    const { run } = this, n = nth(run.met); run.met = 0; run.lifts = run.lifts.filter((f) => f <= FIRST);
    for (const f of Object.keys(this.levels)) if (nth(+f)) delete this.levels[f]; for (const k of Object.keys(this.portals)) if (nth(this.portals[k].floor)) delete this.portals[k];
    const up = this.bodies.filter((c) => !c.floor || nth(c.floor)), mine = up.some((c) => c.floor); this.bodies = [...this.bodies.filter((c) => c.floor && !nth(c.floor)), ...broughtUp(up)];
    if (this.level.town) { this.layBodies(); this.gates(); }
    if (n && this.hero.deep === n) news(this.hero, 'over', `Overtime ${n}`);
    this.message(`Overtime is over.${n ? ` You met the quota on ${n} floor${n > 1 ? 's' : ''}.` : ''}${mine ? ' Your body has been brought up to town.' : ''}`, '#ffcf8a'); this.save();
  }

  /** Pays out the oldest finished contract, on the ground by Dot's desk. */
  collect() {
    const at = this.level.objs.find((o) => o.npc === 'clerk'), e = at && this.hero.owed?.shift(); if (!e) return;
    sfx('chest'); burst(this, at.x, at.y + 1, '#ffd27a', 20, { glow: true, up: 130 }); this.scatter(payDrops(e, undefined, this.hero.cls, this.run.tier), at.x, at.y + 1.6); this.save();
  }
  /** The host chose another mine while you were in theirs, or took a contract in the same one. @param again then, the floors that are dug again */
  shifted(again = null) {
    if (again) this.redig(again); else { this.levels = { 0: this.levels[0] }; this.portals = {}; } if (this.p.dead) this.revive();
    if (!again) this.bodies = broughtUp(this.bodies); this.party.travel(0, 'lift');
    this.message(again ? `The host took a contract: ${this.terms}. The mine is the same one` : `The host chose another mine: ${this.terms}`, '#9fe8ff');
  }
  openBeacon() {
    if (this.p.dead) return null;
    if (this.level.arena) { if (this.duel?.phase !== 'fight') return null; if (this.time - (this.quitT ?? -9) < 3) knockedOut(this, null); else { this.quitT = this.time; this.message('Press it again to give up the duel', '#ffcf8a'); } return null; }
    if (this.level.town) return this.warn('You are already in town');
    if (this.hero.beacons < 1) return this.warn('No recall beacons');
    this.hero.beacons--;
    const at = nearestFree(this.level, this.p.x + 0.9, this.p.y + 0.9, 0.35) || this.p;
    this.setPortal(this.me, { floor: this.level.floor, x: at.x, y: at.y, name: this.hero.name });
    flash(this, at.x, at.y, 2.4, beaconHue(this.me)[0], 0.4); sfx('portal'); this.ui.changed?.();
    return null;
  }

  interact(o) {
    if (!o.type && SWITCHES.includes(o.kind)) disarm(this, o);
    else if (o.lost) this.rescue(o);
    else if (o.type === 'npc') this.ui.openPanel(o.npc);
    else if (o.type === 'stash' || o.type === 'fabricator' || o.type === 'board') this.ui.openPanel(o.type);
    else if (o.type === 'lift') {
      if (!liftOn(this.run, o)) { this.run.lifts.push(o.floor); this.party?.tell('lift', o.floor); this.message('The lift is running. Use it again to ride it', '#9fe8ff'); sfx('lift_on'); ring(this, o.x, o.y, 1.7, '#9fe8ff', 0.6); this.save(); return; } // it builds itself first, and nothing opens over that
      this.ui.openPanel('lift');
    } else if (o.type === 'down') { sfx('lift'); this.enter(this.level.floor + 1, 'start'); }
    else if (o.type === 'up') { sfx('lift'); this.enter(this.level.floor - 1, 'exit'); }
    else if (o.type === 'portal') {
      const q = this.portals[o.seat], own = o.seat === this.me; if (!q) return;
      sfx('portal');
      if (this.level.town) { this.enter(q.floor, { x: q.x, y: q.y + 0.7 }); if (own) this.setPortal(this.me, null); } else this.enter(0, { x: GATES[o.seat][0], y: GATES[o.seat][1] + 0.7 });
    } else if (o.type === 'chest' && !o.open) { this.party?.wire('opened', o.i); this.openChest(o); }
    else if (o.type === 'shrine' && !o.open) { this.party?.wire('shrine', o.i); bless(this, o); }
    else if (FITTED.includes(o.type)) useFitting(this, o);
    else if (o.type === 'relief') useValve(this, o);
    else if (o.type === 'placard') readPlacard(this, o);
    else if (o.type === 'corpse') this.recover(o);
    else if (o.type === 'pump' || o.type === 'box') { if (!this.auth) this.party.tell('job', o.i); else if (this.level.task) this.level.task.ask = true; } // the next tick starts it
    else if (o.type === 'sealed') this.message(this.shutText(this.level), '#ffcf8a');
    this.ui.changed?.();
  }

  /** Why a shaft is still sealed. */
  shutText(L) {
    const { run } = this, boss = bossOf(L.floor), name = ZONES.find((z) => z.boss === boss)?.who;
    if (L.quota) return L.quota.boss ? `Locked. ${STAND_IN[boss]} has the key.` : `Locked until you meet the quota. ${owing(L)} more to go.`;
    return !run.cleared[boss] ? `The deep shaft is locked. ${name} ${boss === 'board' ? 'have' : 'has'} the key.` : run.daily ? 'The deep shaft stays shut. The daily shift ends here.' : 'Under the Kettle the shaft goes on, but the hatch is bolted. It only opens on Threat Level Midnight.';
  }
  /** After a change of class: nothing of the old one is left running. */
  retrained() { const { p } = this; this.pets = []; Object.assign(p, { barrier: 0, beats: 0, cds: {}, buffs: [], act: null }); this.refresh(); p.life = this.S.maxLife; p.energy = this.S.maxEnergy; this.ui.changed?.(); this.save(); }
  /** You reached somebody who was walled in. Everyone in the game gets the credit. */
  rescue(o) { this.party?.tell('saved', o.npc); this.message(`${o.name}: ${FOLK[o.npc].hail}`, '#ffe9b0'); this.saved(o.npc); }
  saved(id) {
    const h = this.hero, F = FOLK[id]; for (const k in this.levels) { const L = this.levels[k], o = leave(L, id); if (o && L === this.level) farewell(this, o); }
    if (h.folk.includes(id)) return; h.folk.push(id); news(h, 'saved', F.name); if (this.level.town) this.gates();
    sfx('job_done'); this.banner(`${F.name} Is Safe`, `${F.opens}, in town`, '#ffe9b0'); this.ui.changed?.(); this.save();
  }

  // ---------- loot ----------
  // In co-op everyone rolls their own loot and sees only that, so nobody has to race for it. Things dropped from a bag are for anyone.
  luck() { const { find, cash } = this.level.rules, hot = rich(this.level); return { cls: this.hero.cls, threat: this.run.tier, skip: this.skip, mf: (this.S.mf || 0) + CROWD.mf * this.allies.length + find + (hot?.find || 0), cf: (this.S.cf || 0) + cash + (hot?.cash || 0) }; }
  openChest(o) { o.open = true; sfx('chest'); burst(this, o.x, o.y, '#ffd27a', 14, { glow: true }); this.scatter(rollDrops(o.rich ? 'vault' : 'chest', this.level.mlvl, { ...this.luck(), more: this.S.knack?.luck }), o.x, o.y + 0.3); }
  /** @param more extra fields for each: sid marks something from a teammate's bag */
  /** Where something lands. Gear keeps clear of other gear, so there is never one thing exactly on top of another. */
  roomOnFloor(x, y, r, gear) {
    for (let k = 0; ; k++) { const a = rng.range(0, 6.28), q = nearestFree(this.level, x + Math.cos(a) * (r + k * 0.1), y + Math.sin(a) * (r + k * 0.1), 0.15) || { x, y }; if (!gear || k > 10 || !this.level.items.some((g) => g.kind === 'item' && !g.gone && Math.hypot(g.x - q.x, g.y - q.y) < 0.55)) return q; }
  }
  scatter(drops, x, y, more = {}) {
    drops.forEach((d, i) => {
      const to = this.roomOnFloor(x, y, drops.length > 1 ? 0.35 + i * 0.14 : 0.2, d.kind === 'item');
      const g = { ...d, x: to.x, y: to.y, x0: x, y0: y, t: -i * 0.06, uidG: rng.next(), ...more };
      if (g.kind === 'item') {
        g.color = itemColor(g.it); g.label = itemName(g.it);
        const q = g.it.rarity;
        g.beam = q === 'unique' || q === 'set' || Boolean(g.it.relic) || (g.it.chip && ['IRO', 'PYR', 'OMN'].includes(g.it.chip));
        g.sound = g.it.relic ? 'drop_corker' : g.it.chip ? (g.beam ? 'drop_unique' : 'drop_chip') : isCorker(g.it) ? 'drop_corker' : RARE_SOUND[q]; g.corker = isCorker(g.it);
      } else { if (GRADES[g.kind]) g.grade = Math.max(this.hero.grades[g.kind], gradeAt(this.level.floor)); g.label = GRADES[g.kind] ? gradeName(g.kind, g.grade) : { credits: `${d.n} Credits`, scan: 'Scan Charge', beacon: 'Recall Beacon' }[g.kind]; g.color = { credits: '#ffd76a', stim: '#ff7a7a', cell: '#7ab8ff', scan: '#b8ffe0', beacon: '#7fd8ff' }[g.kind]; }
      this.level.items.push(g);
    });
  }
  dropItem(it) { (this.threw ||= new Set()).add(it.uid); if (this.duel) { this.duel.bag.push(it); this.message('You get that back after the duel', '#9fe8ff'); } else if (this.party) this.party.drop(it, this.p.x, this.p.y); else this.scatter([{ kind: 'item', it }], this.p.x, this.p.y); }
  pickUp(g) {
    if (g.kind === 'item') this.picked = true;
    if (g.gone) return false;
    if (g.sid && this.party) { if (this.placeFor(g.it) || findSpot(this.hero.inv, g.it)) this.party.claim(g); else this.bagFull(); return false; }
    if (g.kind === 'item') {
      if (this.wear(g.it)) { /* straight on */ } else if (!autoPlace(this.hero.inv, g.it)) { this.bagFull(); return false; } else { this.got(g.it); if (g.beam) this.message(`Picked up ${itemName(g.it)}`, g.color); }
      sfx('pickup');
    } else if (!this.takeSupply(g)) return false;
    g.gone = true;
    this.level.items = this.level.items.filter((x) => x !== g);
    this.ui.changed?.();
    return true;
  }
  /** Where something from the floor would go on by itself. Not in a duel, and not while your own gear is waiting on a body, which needs those places. */
  placeFor(it) { return this.duel || this.p.dead || this.bodies.length ? null : placeFor(this.hero, this.S, it); }
  /** Puts it straight on if its place is empty. True if it did. */
  wear(it) {
    const slot = this.placeFor(it); if (!slot) return false; this.ui.tally?.(it); this.hero.equip[slot] = it; this.refresh(); this.wore = true;
    this.message(`${['weapon', 'offhand'].includes(slot) ? 'Now using' : 'Now wearing'}: ${itemName(it)}`, itemColor(it)); sfx('equip'); return true;
  }
  /** New in your bag, or only now scanned. The interface looks at it, to offer it to you if it beats what you wear. */
  got(it) { this.ui.tally?.(it); (this.fresh ||= []).push(it); }
  bagFull() { this.full = true; return this.warn('No room in your bag'); }
  /** Whether something on the ground is no use to you, because you already carry all you can. A better grade always is. */
  fullOf({ kind, grade }) { const h = this.hero, k = KEPT[kind]; return Boolean(k) && h[k] >= ({ scan: 20, beacon: 10 }[kind] || this.S.stimCap) && !(grade > h.grades[kind]); }
  /** The grade of the stims or cells you are using. Everyone gets the plain ones in a duel. */
  grade(kind) { return this.duel ? 1 : this.hero.grades[kind]; }
  /** Makes all of your stims or cells this grade, if it is better than what you have. */
  upgrade(kind, n) { const h = this.hero; if (!(n > h.grades[kind])) return; h.grades[kind] = n; this.message(`${gradeName(kind, n)}: ${gradeText(kind, n).replace('Restores', 'all of yours now restore')}`, kind === 'stim' ? '#ff9a8a' : '#9fc8ff'); }
  takeSupply(g) {
    const h = this.hero, key = KEPT[g.kind];
    if (g.kind === 'credits') { h.credits += g.n; float(this, this.p.x, this.p.y, `+${g.n}`, '#ffd76a', 12); sfx('credits'); onCredits(this); return true; }
    if (this.fullOf(g)) return false;
    if (g.grade && !this.duel) this.upgrade(g.kind, g.grade); if (!this.fullOf(g)) h[key]++; sfx('pickup'); return true;
  }
  useStim(kind) {
    const { p, S, hero } = this;
    if (p.dead) return;
    if (kind === 'stim') {
      if (!hero.stims) return this.warn('No stims left');
      const { pct, now, secs } = GRADES.stim[this.grade(kind) - 1]; if (this.time - (p.stimAt ?? -9) < WAIT.stim) return; if (p.life >= S.maxLife) { p.spare = this.time; return; } // the tutorial wants to know that you tried
      hero.stims--; p.stimAt = this.time; p.stimT = secs; p.stimRate = (FLAT.stim + (S.maxLife * (pct - now)) / 100) / secs; p.life = Math.min(S.maxLife, p.life + (S.maxLife * now) / 100); this.live(true); onStim(this); this.live(false);
    } else {
      if (!hero.cells) return this.warn('No energy cells left');
      const { pct, secs } = GRADES.cell[this.grade(kind) - 1]; if (this.time - (p.cellAt ?? -9) < WAIT.cell || p.energy >= S.maxEnergy) return;
      hero.cells--; p.cellAt = this.time; p.cellT = secs; p.cellRate = (FLAT.cell + (S.maxEnergy * pct) / 100) / secs; this.live(true); onCell(this); this.live(false);
    }
    flash(this, p.x, p.y, 1.1, kind === 'stim' ? '#ff7a7a' : '#7ab8ff'); sfx('stim'); this.ui.changed?.();
  }

  // ---------- death and rewards ----------
  /** Only where the monsters are decided. by: the seat of whoever landed the blow. */
  killMonster(m, o = {}, by = this.me) {
    if (risesAgain(this, m)) return;
    m.life = 0;
    deathEffects(this, m); press(this, m.elite === 2 ? PRESSURE.leader : PRESSURE.kill);
    const last = this.lastBoss(m); if (last) { setTide(this, 0); adjourn(this); } // the tank drains, or the meeting is over
    if (last) for (const q of this.level.mons) if (alive(q) && !q.star) { q.noLoot = true; this.after(rng.range(0.2, 1.2), () => alive(q) && hurtMonster(this, q, { phys: q.maxLife * 9 }, { src: 'env', passed: true })); }
    if (last && !nth(this.level.floor)) { this.run.cleared[pitOf(m.key)] = true; if (this.opened(this.level.floor)) openShaft(this.level); } // here too, because the host may be on another floor
    this.party?.slain(this.level, m, o.self ? -1 : by);
    if (this.here) this.reward(m, !this.party || (by === this.me && !o.self)); else if (m.def.fines) refund(this, m);
  }
  /** Somebody who goes without a fight, and is worth nothing to anyone. Only where the monsters are decided. */
  leave(m) { m.life = 0; this.level.mons = this.level.mons.filter((o) => o !== m); this.party?.gone(this.level, m); this.went(m); }
  went(m) {
    smoke(this, m.x, m.y, 4, '#cfd6dc'); float(this, m.x, m.y - 0.3, m.def.term ? 'Let go' : 'Gone', '#cfd8df', 12);
    const n = this.fines[m.id]; if (n) { delete this.fines[m.id]; this.message(`The Auditor got away with ${n.toLocaleString()} of your credits`, '#ff9a8a'); }
  }
  /** True for a boss that leaves nobody else in charge of its floor. */
  lastBoss(m) { return Boolean(m.def.boss) && !this.level.mons.some((q) => q !== m && q.def.boss && alive(q)); }
  /** Experience, which counts for less from things far below you. Returns how much it came to. */
  learn(xp, lvl) { const { hero } = this, gap = hero.level - lvl, n = Math.round(xp * (gap > 5 ? Math.max(0.05, 1 - (gap - 5) * 0.16) : 1)), ups = gainXp(hero, n); if (ups) this.levelUp(ups); return n; }
  /** What a dead monster is worth to you. Teammates on the floor each get this in full, but no experience while they are down. mine: you landed the blow. */
  reward(m, mine) {
    const { hero, S } = this; if (!this.p.dead) this.learn(m.xp, m.lvl); fallen(this, m);
    hero.kills++; counted(this);
    if (mine && !this.p.dead) {
      if (S.lifeOnKill) this.p.life = Math.min(S.maxLife, this.p.life + S.lifeOnKill);
      if (S.energyOnKill) this.p.energy = Math.min(S.maxEnergy, this.p.energy + S.energyOnKill);
      runProcs(this, 'kill', m); onKill(this, m);
    }
    if (!m.noLoot) {
      const table = m.def.boss && !this.lastBoss(m) ? 'leader' : tableFor(m), luck = { ...this.luck(), mult: m.loot }; this.scatter(rollDrops(table, m.lvl, luck), m.x, m.y); const hot = rich(this.level); if (hot && !m.def.boss && rng.chance(hot.more - 1)) this.scatter(rollDrops(table, m.lvl, luck), m.x, m.y);
    }
    if (m.star) this.starDown(m); if (m.def.fines) refund(this, m);
    if (m.def.unique && !hero.quests[m.key]) { hero.quests[m.key] = true; hero.skillPoints++; news(hero, m.key); this.message(`${m.def.name} is dead. +1 skill point.`, '#ffe45c'); }
    if (this.lastBoss(m) && !nth(this.level.floor)) this.bossDown(pitOf(m.key));
    this.ui.changed?.();
  }
  /** An Employee of the Month is dead. Everyone on the floor gets the bonus, and whoever it had killed gets their credits back. */
  starDown(m) {
    const { hero } = this, s = hero.star, own = s?.id === m.star; this.scatter(starDrops(m.lvl, this.level.floor, undefined, hero.cls, this.run.tier), m.x, m.y); sfx('job_done');
    burst(this, m.x, m.y, GOLD, 30, { glow: true, up: 150, life: 0.9 });
    if (own) { hero.star = null; hero.credits += s.lost; hero.fired = (hero.fired || 0) + 1; news(hero, 'fired', m.name); }
    this.banner('Position Vacant', `${m.name} no longer works here.${own && s.lost ? ` You got ${s.lost.toLocaleString()} credits back.` : ''}`, GOLD); this.save();
  }
  /** @param boss whose floor this was: a `boss` from ZONES */
  bossDown(boss) {
    const { hero, run } = this, tier = run.tier, key = boss + tier, z = ZONES.findIndex((q) => q.boss === boss), last = z === ZONES.length - 1;
    run.cleared[boss] = true; if (this.opened(ZONES[z].to)) { openShaft(this.level); this.message(ZONES[z].below, '#ffcf8a'); }
    this.shake = 16; sfx('level'); news(hero, ZONES[z].news);
    if (!hero.quests[key]) { hero.quests[key] = true; hero.skillPoints += 2; this.message('First kill at this Threat Level: +2 skill points', '#ffe45c'); }
    if (last && tier === MIDNIGHT) hero.quests.over = true;
    if (last && tier < MIDNIGHT && hero.tierUnlocked === tier) { hero.tierUnlocked = tier + 1; this.message(`${TIER_NAMES[tier + 1]} is open. Start it at the Mine Lift in town`, '#ff9a6a'); }
    this.banner(ZONES[z].done, `${ZONES[z].who} ${boss === 'board' ? 'are' : 'is'} dead`, '#ffd27a'); if (!hero.jobs && !this.guest) this.message('Dot in town has contracts for you', '#ffcf8a');
    this.save();
  }
  levelUp() {
    const { p, hero } = this;
    this.refresh(); if (!p.dead) { p.life = this.S.maxLife; p.energy = this.S.maxEnergy; }
    glory(this, p); sfx('rise'); this.rose = this.time; if (this.party) this.party.lookT = 0; // the others see it at once
    const n = unspent(hero), k = [n.attrs && `${n.attrs} attribute points`, n.skills && `${n.skills} skill point${n.skills > 1 ? 's' : ''}`].filter(Boolean).join(', '); this.banner(`Level ${hero.level}`, k ? `${k} to spend` : '', '#ffe45c'); this.save();
  }
  playerDied(killer) {
    const { p, hero, S } = this;
    if (p.dead) return; if (this.level.arena) { knockedOut(this, killer); return; }
    Object.assign(p, { dead: true, life: 0, act: null, dash: null, intent: null, barrier: 0, stimT: 0, cellT: 0, chill: 0, buffs: [], rv: 0 });
    burst(this, p.x, p.y, '#b3262a', 30, { up: 120 }); sfx('death'); this.shake = 10; this.rumble(1, 1, 500);
    hero.deaths++; if (this.auth && this.run.daily && !this.run.finish) this.run.deaths++;
    if (hero.hardcore) hero.dead = true;
    this.pets.forEach((t) => { t.life = 0; });
    // With teammates in the game you are only down. The price is paid if you give up and wake in town.
    const lost = hero.hardcore ? 0 : Math.floor(hero.credits * 0.1), over = nth(this.level.floor);
    let star = ''; this.cause = mainCause(this); this.harm = []; this.memo = null; if (this.party?.size > 1) this.down = { lost, by: killer }; else star = this.payDeath(lost, killer);
    this.save();
    this.ui.died({ killer: killer?.name, lost, hardcore: hero.hardcore, S, down: Boolean(this.down), star, memo: this.memo, over, best: hero.deep });
  }
  /** The price of dying. Whatever did it gets a promotion. Returns the news of that, if there is any. */
  payDeath(lost, by = this.down?.by) {
    const { p, hero } = this; this.down = null;
    if (hero.hardcore) return '';
    hero.credits -= lost; hero.meal = null; this.memo = file(this, this.cause);
    const items = stripAll(hero);
    if (Object.keys(items).length) this.bodies = [...this.bodies, { floor: this.level.floor, x: p.x, y: p.y, items }];
    const got = hire(by, { floor: this.level.floor, seed: shiftOf(this.run), lost }, hero.star); if (got) hero.star = got.star;
    news(hero, got ? 'hired' : 'died', got ? got.star.name : by?.name || by?.def?.name || '', this.level.floor); if (nth(this.level.floor)) this.fallen(this.me); return got?.say || '';
  }
  respawn() {
    if (this.duel) { goHome(this); return; }
    const late = Boolean(this.down), news = late ? this.payDeath(this.down.lost) : '', { memo } = this;
    this.p.dead = false; this.pets = []; this.refresh(); // a beacon that was open stays open, so there is a way back to your gear
    this.p.life = this.S.maxLife; this.p.energy = this.S.maxEnergy;
    this.enter(0, 'start');
    const open = this.portals[this.me]; if (this.bodies.some((c) => c.floor)) this.message(`Your gear is still on your body, where you fell.${open ? ` Your beacon to floor ${open.floor} is still open.` : ''}`, '#ffcf8a'); else if (open) this.message(`Your beacon to floor ${open.floor} is still open.`, '#9fe8ff'); if (news) this.message(news, GOLD);
    if (late && memo && memo.kind !== 'again') this.message(`New in the Accident Book: ${heading(memo.memo)}`, MEMOS[memo.memo.id].color);
  }
  /** Hardcore, and the whole team is down. Nobody can get anybody up, so this is the end for all of them. The host decides when. */
  wipe() { if (!this.p.dead || this.wiped) return; this.wiped = true; this.down = null; this.hero.dead = true; this.save(); sfx('death'); this.ui.wiped?.(); }
  /** A teammate got you up, gear and all. */
  revive() {
    const { p, hero } = this; if (this.wiped) return; this.down = null; hero.dead = false; this.refresh();
    Object.assign(p, { dead: false, rv: 0, life: this.S.maxLife * 0.4, energy: Math.max(p.energy, this.S.maxEnergy * 0.3), safe: 2 });
    ring(this, p.x, p.y, 2, '#7dffb0', 0.6, { thick: true, as: 'glad' }); flash(this, p.x, p.y, 2.4, '#7dffb0', 0.5); sfx('stim');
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
  /** Tells the others that something here is dented or broken. Always, even when a friend's message made it happen and effects are not being passed on: a wall that stands for one and not for another is worse than a spark nobody sees. */
  shared(...e) { (this.wire || this.party?.wireFor(this))?.(...e); }
  /** A hit on something solid. Scenery wears down, then comes apart. Crates and barrels go at once, chests and lifts hold. */
  dent(o, k = 1) {
    if (o.gone || o.type === 'rubble' || (o.type === 'shutter' && o.open)) return; if (o.breakable) { this.breakProp(o); return; }
    const [tough, stuff] = SCENERY[o.type] || [0, 'metal']; chips(this, o.x, o.y, stuff, k > 2 ? 6 : 2); sfx(stuff === 'metal' ? 'hit_metal' : 'rock_chip', Math.min(1, 0.25 + k * 0.2), 0.8, o);
    if (!tough) return;
    o.hp = (o.hp ?? tough) - k; o.hitT = this.time;
    if (o.hp <= 0) this.breakProp(o); else this.shared('dent', o.i, o.hp);
  }
  breakProp(o) {
    if (o.gone || o.type === 'rubble') return; this.noise(BREAK_NOISE[o.type], o);
    if (SCENERY[o.type]) {
      const [, stuff, color] = SCENERY[o.type], was = o.type; this.shared('broke', o.i); this.clearProp(o);
      chips(this, o.x, o.y, stuff, 14); burst(this, o.x, o.y, color, 14, { up: 110, speed: 3 }); smoke(this, o.x, o.y, 3, '#6b6154'); this.shake = Math.max(this.shake, 2);
      sfx(stuff === 'metal' ? 'die_machine' : 'rock_break', undefined, 0.9, o); if (was === 'crystal') sfx('ice', undefined, 0.8, o);
      if (LAST_LIGHT[was]) flash(this, o.x, o.y, 1.6, LAST_LIGHT[was], 0.2);
      this.spoils(was, o); return;
    }
    this.shared('broke', o.i); this.clearProp(o);
    const L = this.level;
    burst(this, o.x, o.y, o.type === 'crate' ? '#a8834f' : '#d0553a', 12, { up: 90 }); smoke(this, o.x, o.y, 2); sfx('crate', undefined, 1, o);
    if (o.type === 'barrel') this.after(0.08, () => { const d = 9 * (1 + L.mlvl * 0.55); explode(this, o.x, o.y, 1.9, { heat: d }, { src: 'env' }); blastPlayers(this, o.x, o.y, 1.7, { heat: d * 0.45 }, null); scorch(this, o.x, o.y, 1.9); });
    else if (o.type === 'crate') this.scatter(rollDrops('crate', L.mlvl, this.luck()), o.x, o.y);
  }
  /** Crystals and seams of chips are worth a few credits. Everyone on the floor finds their own. */
  spoils(was, o) { if ((was === 'crystal' || was === 'lode') && rng.chance(0.4)) this.scatter([{ kind: 'credits', n: Math.round((3 + this.level.mlvl * 1.6) * rng.range(0.6, 1.4)) }], o.x, o.y); }
  /** Takes it out of the way. Crates and barrels vanish, other scenery leaves rubble you can walk over. */
  clearProp(o) {
    const L = this.level; L.block[(o.y | 0) * L.w + (o.x | 0)] = 0; this.flowAt = ''; press(this, o.type === 'barrel' ? PRESSURE.blast : PRESSURE.smash); if (o.type === 'strip' || o.type === 'shutter') { L.bright = null; this.sightT = 0; }
    if (o.type === 'crack') this.breach(o); else if (o.type === 'timber') propGone(this, o);
    if (SCENERY[o.type] && o.type !== 'strip') Object.assign(o, { was: o.type, type: 'rubble', solid: false, hp: undefined }); else { o.gone = true; L.objs = L.objs.filter((x) => x !== o); } if (o.type === 'extinguisher') foam(this, o);
  }
  /** The cracked wall is down, and what was hidden behind it is part of the floor. */
  breach(o) {
    const L = this.level; L.tiles[(o.y | 0) * L.w + (o.x | 0)] = 1; if (L.view) L.view.stale = true; L.mapDirty = true; this.sightT = 0; this.shake = Math.max(this.shake, 7);
    rouse(this, o); this.message('The wall gives way. There is a hidden room behind it.', '#ffe45c'); this.rumble(0.8, 0.5, 260);
  }
  /** During a duel the save keeps the supplies you came in with, so closing the page then loses nothing. */
  save() { this.sinceSave = 0; this.pendingSave = false; const D = this.duel; this.ui.save?.(D ? { ...this.hero, ...D.kit, held: this.hero.held || D.bag[0] || null } : this.hero); }

  // ---------- the clock ----------
  update(dt, ctl) {
    this.party?.receive(); tickDuel(this, dt); const { p, level: L } = this; if (this.duel?.phase === 'count') ctl = { ...ctl, move: null, order: null, held: ctl.held.map(() => false) };
    if (L.arena) standIns(this);
    this.time += dt; this.sinceSave += dt; this.hero.played += dt;
    this.shake = Math.max(0, this.shake - dt * 26); this.loud = Math.max(0, this.loud - dt * 9);
    if (this.lastHit && ((this.lastHit.t -= dt) <= 0 || !alive(this.lastHit.m))) this.lastHit = null;
    this.live(true); this.spot = p;
    let fired = false;
    for (const t of this.timers) if ((t.t -= dt) <= 0) { fired = true; if (t.level === this.level) t.fn(); }
    if (fired) this.timers = this.timers.filter((t) => t.t > 0);

    const { x: x0, y: y0 } = p; updatePlayer(this, ctl, dt);
    if (this.level !== L) { this.live(false); return; } // walked through a door
    tickKnacks(this, dt, x0, y0);
    const on = p.lamp || L.town || L.arena; p.glow = clamp(p.glow + (on ? dt : -dt) * 4, 0, 1); p.lit = on ? this.lamplight : 0; p.mole = this.S.knack?.mole || 0; if (!L.town) p.shown = exposure(L, p); // everyone is lit in town and in the arena
    if ((this.sightT -= dt) <= 0) { this.sightT = 0.12; updateSight(L, p.x, p.y, this.sight(L)); }
    if (L.swell !== L.tide) swell(L, dt); updatePets(this, dt); let step = false;
    if (L.arena) { /* only the stand-ins are here, and they follow the players */ } else if (this.auth) { swarm(this, dt); step = tickJob(this, dt); } else { tickClock(this, dt); tickFit(this, dt); tickKettle(this, dt); tickRoof(this, dt); glideMonsters(L, dt); glideJob(L, dt); }
    for (const m of L.mons) if (m.loose) gape(this, m, dt);
    L.warders = L.mons.some((m) => m.mods.includes('warding')) ? L.mons.filter((m) => m.mods.includes('warding') && alive(m)) : [];
    flicker(L, this.time, dt); tickMotion(this, dt); tickTraining(this, dt); muttering(this, dt); p.stamped = Math.max(0, (p.stamped || 0) - dt);
    this.spot = p; trapsOnUs(this, dt); tickSelf(this, dt);
    this.updateProjectiles(dt);
    this.updateAreas(dt);
    this.live(false); if (step) this.jobDone(L.floor); if (this.auth && L.quota && !owing(L) && this.levels[L.floor] === L) this.quotaMet(L.floor); this.timeDaily(dt);
    if (this.down) this.waitForHelp(dt);
    this.updateItems(dt);
    p.shards = this.S.knack?.orbit || 0; tickSpree(this, dt);
    tickGlory(this, p, dt); tickShards(this, p, dt); tickTalk(this, p); if (this.party) for (const a of this.party.team.values()) { tickGlory(this, a.p, dt); if (a.floor === L.floor) tickShards(this, a.p, dt); tickTalk(this, a.p); } updateFx(this, dt); knocking(this, dt);
    this.party?.tick(dt); this.ahead();
    if (this.pendingSave && (this.drawn || (this.holdSave = (this.holdSave || 0) + 1) > 1)) this.save();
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
      b.life -= dt; b.tick?.(dt);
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
          if (L.arena && !p.dead && b.life > 0) { const dx = p.x - b.x, dy = p.y - b.y, rr = p.r + b.r; if (dx * dx + dy * dy < rr * rr && b.pierce-- <= 0) b.life = 0; }
          const m = L.mons.find((q) => { if (!alive(q) || q.hidden || b.hits.has(q)) return false; const dx = q.x - b.x, dy = q.y - b.y, rr = q.r + b.r; return dx * dx + dy * dy < rr * rr; }); if (m) { b.hits.add(m); if (b.pierce-- <= 0) b.life = 0; }
        } else if (b.team === 'p') {
          const m = L.mons.find((o) => { if (!alive(o) || o.hidden || b.hits.has(o)) return false; const dx = o.x - b.x, dy = o.y - b.y, rr = o.r + b.r; return dx * dx + dy * dy < rr * rr; });
          if (m) {
            b.hits.add(m);
            const n = Math.hypot(b.vx, b.vy);
            hurtMonster(this, m, b.dmg(), { src: b.src || 'player', weapon: b.weapon, slow: b.slow, knock: b.weapon ? { x: b.vx / n, y: b.vy / n, d: 0.06 } : undefined });
            b.onHit?.(b.x, b.y, m);
            if (b.pierce-- <= 0) { b.life = 0; if (b.hop) hop(this, b, m); else bounce(this, b, m); }
          }
        } else {
          const pdx = p.x - b.x, pdy = p.y - b.y, prr = p.r + b.r;
          if (!p.dead && pdx * pdx + pdy * pdy < prr * prr) { const was = p.life; hurtPlayer(this, stung(this, b), b.src, { shot: true }); b.life = 0; if (b.look === 'anchor' && p.life < was && !p.dead) { p.reel = { x: b.x0, y: b.y0, t: 0.7 }; sfx('chain'); } if (b.src?.def?.fines && p.life < was && !p.dead) fined(this, b.src); } else {
            const t = this.pets.find((o) => { if (o.life <= 0 || o.untargetable) return false; const dx = o.x - b.x, dy = o.y - b.y, rr = o.r + b.r; return dx * dx + dy * dy < rr * rr; });
            if (t) { hurtPet(this, t, b.dmg); b.life = 0; } else if (this.allies.some((a) => { if (a.p.dead) return false; const dx = a.p.x - b.x, dy = a.p.y - b.y, rr = a.p.r + b.r; return dx * dx + dy * dy < rr * rr; })) b.life = 0;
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
      for (const m of foesIn(this, a.x, a.y, a.r)) { a.mark?.(m); hurtMonster(this, m, { [a.el]: a.dps * 0.25 }, { src: a.by || 'player', dot: true, slow: a.slow }); }
      if (a.el === 'heat' && (a.burnt = (a.burnt || 0) + 1) % 4 === 1) hitProps(this, a.x, a.y, a.r * 0.8 - 0.3, 1, false); // fire eats what stands in it
      const n = a.el === 'heat' ? 5 : 3;
      for (let i = 0; i < n; i++) { const g = rng.range(0, 6.28), q = Math.sqrt(rng.next()) * a.r; if (a.el === 'heat') burst(this, a.x + Math.cos(g) * q, a.y + Math.sin(g) * q, rng.pick(['#ff8a3c', '#ffd060', '#ff5a2c']), 1, { speed: 0.4, up: 90, g: 30, life: 0.7, size: 4.5, glow: true, z: 2 }); else if (a.el === 'cryo') burst(this, a.x + Math.cos(g) * q, a.y + Math.sin(g) * q, '#c8f2ff', 1, { speed: 0.3, up: 40, g: 30, life: 0.7, size: 2.5, glow: true, z: 2 }); else smoke(this, a.x + Math.cos(g) * q, a.y + Math.sin(g) * q, 1, '#7fae3a'); }
    }
    L.areas = L.areas.filter((a) => a.t > 0);
  }
  updateItems(dt) {
    const L = this.level, p = this.p;
    const fighting = !L.town && L.mons.some((m) => alive(m) && !m.hidden && dist(p, m) < 10);
    for (const g of L.items) {
      const was = g.t; g.t += dt;
      if (was < 0.4 && g.t >= 0.4) { if (g.sound) sfx(g.sound, undefined, 1, g); if (g.beam) { flash(this, g.x, g.y, 3, g.color, 0.7); ring(this, g.x, g.y, 1.6, g.color, 0.6, { thick: true }); this.rumble(0.3, 0.8, 260); } if (g.corker && !g.sid && !g.told) { g.told = true; this.rumble(1, 1, 700); this.message('Something one of a kind has dropped', CORKER_COLOR); } }
      if (g.kind !== 'item' && g.t > 0.45 && !p.dead && !g.sink && dist(p, g) < 1.15) this.pickUp(g);
      // A supply you have no room for waits a few seconds out of combat, in case you use one, then dissolves into the floor
      if (g.gone || g.kind === 'item' || g.t < 0.45) continue; if (g.sink) { g.sink += dt / 0.9; g.gone = g.sink >= 1; continue; }
      if (!g.told && this.fullOf(g) && !p.dead && dist(p, g) < 1.15) { g.told = true; float(this, g.x, g.y, `${MANY[g.kind]} full`, g.color, 12); }
      g.spare = this.fullOf(g) ? (g.spare || 0) + (!fighting && dist(p, g) < 9 ? dt : 0) : 0; if (g.spare > 4) { g.sink = 0.001; sfx('dissolve', undefined, 1, g); }
    }
    if (L.items.some((g) => g.gone)) L.items = L.items.filter((g) => !g.gone);
  }
}
