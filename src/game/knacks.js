// What the knacks in data/knacks.js do. Each is worked out by the player who wears it, so in co-op they need nothing from anyone else.
// G.S.knack holds the ones you have on, { id: strength }. G.p.kn is what they keep count of.
import { K } from '../data/knacks.js';
import { hurtMonster, afflict, explode, cloud, foesIn, canSee, shoot, chainArc, frostNova } from './combat.js';
import { beam, burst, flash, float, ring, smoke, shardAt, SHARD } from './fx.js';
import { calm } from './senses.js';
import { rollItem } from './items.js';
import { TOP_ITEM } from '../data/overtime.js';
import { sfx } from '../core/audio.js';
import { rng, dist } from '../core/util.js';

/** What a knack hits for: the same as the procs on other items. */
const might = (G, k = 1) => (6 + G.hero.level * 4.5) * k;
/** What One of a Kind hits for. It grows with whatever you are good at: your weapon, your skills or your machines. */
const grand = (G, k) => { const { S } = G; return Math.max(might(G) * Math.max(1, S.spellMult * 0.7, S.minionMult * 0.7), ((S.weapon.min + S.weapon.max) / 2) * S.weapon.pellets * 0.8) * k; };
const mem = (G) => (G.p.kn ||= { hits: 0, fifth: 0, ninth: 0, kills: 0, far: 0, step: 0, still: 0, burn: 0, streak: 0, boils: 0, going: 0, psi: 0, psiAt: -9, presses: 0, prey: null, on: 0 });
/** How many safety memos count towards Full PPE here. */
const posted = (G) => Math.min(K.ppe.most, G.level.memos?.length || 0);
const ready = (G, id, wait) => { const n = mem(G), at = n[`${id}At`]; if (at !== undefined && G.time - at < wait) return false; n[`${id}At`] = G.time; return true; };
/** Attacking skills, which can go off twice. Not the ones that move you, build something or last a while. */
const TWICE = ['burst', 'grenade', 'rail', 'strike', 'slam', 'ember', 'immolate', 'flare', 'shard', 'nova', 'spark', 'chain', 'gas'];

/** How much more your side's hits do to this monster, as a share. */
export function edge(G, m, o) {
  const k = G.S.knack; if (!k || o.src === 'env' || o.spilt) return 1; const { p } = G, n = mem(G); let v = 0;
  if (k.chill && (m.slow > 0 || m.frozen > 0)) v += k.chill;
  if (k.greed) v += Math.min(k.greed, G.hero.credits / 1000);
  if (k.untouched && G.time - (n.struckAt ?? -99) > K.untouched.t) v += k.untouched;
  if (k.cornered && p.life < G.S.maxLife / 2) v += k.cornered;
  if (k.company && (G.pets.some((t) => t.life > 0 && dist(t, p) < 5) || G.allies.some((a) => !a.p.dead && dist(a.p, p) < 5))) v += k.company;
  if (k.seam) v += Math.min(K.seam.most, k.seam * Math.max(0, G.level.floor || 0));
  if (k.overtime && (m.elite === 2 || m.star || m.def.boss || m.def.unique)) v += k.overtime;
  if (k.ppe) v += k.ppe * posted(G);
  if (k.momentum) v += k.momentum * n.going;
  if (k.pressure) v += (k.pressure * n.psi) / 100;
  if (k.stimrage && G.time - (n.stimAt ?? -99) < K.stimrage.t) v += k.stimrage;
  if (k.dark && !p.lamp) v += k.dark;
  if (k.answer && G.time - (p.answer ?? -99) < K.answer.t) v += k.answer; if (k.crescendo) v += k.crescendo * Math.max(0, Math.floor(p.beats || 0) - K.crescendo.from);
  if (o.src === 'pet') { if (k.mark && n.mark === m) v += k.mark; if (k.oil && G.time - (n.stimAt ?? -99) < K.oil.t) v += k.oil; }
  if (o.src === 'player' && !o.dot && !o.proc) {
    if (k.aim && n.still >= K.aim.t) v += k.aim; if (k.crowd) v += k.crowd * Math.min(K.crowd.most, n.near || 0);
    if (k.windup) { if (G.time - (n.swungAt ?? -99) >= K.windup.t) { n.wound = G.time; float(G, m.x, m.y - 0.6, 'Ten', '#ffd76a', 15); } n.swungAt = G.time; if (G.time - (n.wound ?? -99) < K.windup.burst) v += k.windup; } // every pellet of the shot counts
    if (k.prey) { if (n.prey !== m) Object.assign(n, { prey: m, on: 0 }); v += Math.min(K.prey.most, n.on++ * k.prey); }
    if (k.punch && ++n.fifth % K.punch.every === 0) { v += 100; float(G, m.x, m.y - 0.6, 'Punched', '#ffd76a', 13); }
  }
  return (1 + v / 100) * (k.midnight ? toll(G, m, o, k.midnight) : 1);
}
/** Every twelfth blow of yours, or of your machines, falls at midnight. */
function toll(G, m, o, v) { if (o.dot || o.proc || (o.src !== 'player' && o.src !== 'pet')) return 1; const n = mem(G); if ((n.tolls = (n.tolls || 0) + 1) % K.midnight.every) return 1; ring(G, m.x, m.y, 1.3, '#cfeaff', 0.35, { thick: true }); flash(G, m.x, m.y, 2, '#9fc8ff', 0.3); float(G, m.x, m.y - 0.7, 'Midnight', '#cfeaff', 17); sfx('midnight', undefined, 0.8, m); return v; }
/** Damage to a monster that Closing Time will not let live. */
export const finish = (G, m, total, o) => { const k = G.S.knack, v = k?.execute; if (v && o.src === 'player' && !m.def.boss && m.life > total && m.life - total < (m.maxLife * v) / 100) return m.life + 1; if (k?.spill) m.over = Math.max(0, total - m.life); return total; };

/** You hit something yourself, not with a proc or a burn. */
export function onHit(G, m, crit) {
  const k = G.S.knack; if (!k) return; if (k.rebate && crit) G.p.energy = Math.min(G.S.maxEnergy, G.p.energy + k.rebate); if (G.level.arena) return; const n = mem(G); n.mark = m;
  if (k.pull && (n.pulls = (n.pulls || 0) + 1) % k.pull === 0) pull(G, m);
  if (k.pressure) build(G, K.pressure.hit);
  if (k.boil && ++n.boils % k.boil === 0) { steam(G, m.x, m.y, K.boil.reach); explode(G, m.x, m.y, K.boil.reach, { heat: might(G, K.boil.dmg) }, { src: 'player', proc: true }); }
  if (k.act && ++n.hits % K.act.every === 0) storm(G, m);
}
const steam = (G, x, y, r) => { ring(G, x, y, r, '#e8f4f2', 0.4, { thick: true }); smoke(G, x, y, Math.round(r * 5), '#8c9b98'); sfx('steam', undefined, 0.7, { x, y }); };
/** Under Pressure: a little more with each hit, and all of it at once when there is no more room. */
function build(G, v) {
  const n = mem(G), { p } = G; if (G.time - n.psiAt < K.pressure.gap) return; n.psiAt = G.time; n.psi += v; if (n.psi < 100) return; n.psi = 0;
  steam(G, p.x, p.y, K.pressure.reach); flash(G, p.x, p.y, 3, '#fff2dc', 0.35); explode(G, p.x, p.y, K.pressure.reach, { heat: grand(G, K.pressure.dmg) }, { src: 'player', proc: true }); hold(G, K.pressure.reach, { stun: K.pressure.stun }); float(G, p.x, p.y - 0.6, 'Boiling over', '#ffe0a0', 15); G.shake = Math.max(G.shake, 6);
}
/** Drags whatever is near a monster up against it. */
function pull(G, m) { ring(G, m.x, m.y, K.pull.reach, '#b79cff', 0.35, { thick: true }); sfx('blink', undefined, 0.7, m); for (const q of foesIn(G, m.x, m.y, K.pull.reach)) { const d = dist(q, m); if (q !== m && d > 0.9 && !calm(q)) touch(G, q, { knock: { x: (m.x - q.x) / d, y: (m.y - q.y) / d, d: Math.min(1.8, d - 0.7) } }); } }
/** You blocked a blow. */
export function onBlock(G) { const k = G.S.knack, { p } = G; if (!k?.riposte || G.level.arena || !ready(G, 'riposte', K.riposte.gap)) return; ring(G, p.x, p.y, K.riposte.reach, '#cfe2ff', 0.3, { thick: true }); explode(G, p.x, p.y, K.riposte.reach, { phys: grand(G, K.riposte.dmg * k.riposte) }, { src: 'player', proc: true, stun: K.riposte.stun }); sfx('shell', undefined, 0.8); }
/** You spent energy on a skill. */
export function onSpend(G, cost) { const v = G.S.knack?.overflow; if (!v || G.level.arena) return; const n = mem(G); n.spent = (n.spent || 0) + cost; if (n.spent < v) return; n.spent %= v; const { p } = G; flash(G, p.x, p.y, 1.6, '#c9a2ff', 0.2); chainArc(G, p.x, p.y, K.overflow.jumps, grand(G, K.overflow.dmg), { proc: true }); }
/** Lightning on everything you can see. */
function storm(G, m) {
  const all = foesIn(G, G.p.x, G.p.y, K.act.reach).filter((q) => !calm(q) && canSee(G, G.p, q)).sort((a, b) => dist(a, m) - dist(b, m)).slice(0, K.act.most); if (!all.length) return;
  for (const q of all) { beam(G, q.x - 1.6, q.y - 1.6, q.x, q.y, '#e6d4ff', 0.28, { w: 3, z: 120, z1: 8 }); flash(G, q.x, q.y, 1.3, '#c9a2ff', 0.2); hurtMonster(G, q, { volt: grand(G, K.act.dmg) }, { src: 'player', proc: true }); }
  sfx('volt', undefined, 0.6, m); sfx('slam', 0.5, 1, m); G.shake = Math.max(G.shake, 4);
}
/** One of your machines hit something. */
export function onMachineHit(G, m) { if (G.S.knack?.pressure && !G.level.arena) build(G, K.pressure.machine); if (!G.S.knack?.ninth || ++mem(G).ninth % K.ninth.every) return; explode(G, m.x, m.y, 1.8, { heat: might(G, G.S.minionMult) }, { src: 'pet', proc: true }); }

/** A kill of yours. The blast comes a moment later, so that a crowd goes off one after the other. */
export function onKill(G, m) {
  const k = G.S.knack; if (!k) return; const n = mem(G);
  if (k.clock) for (const id in G.p.cds) if (G.p.cds[id] > 0) G.p.cds[id] = Math.max(0, G.p.cds[id] - k.clock);
  if (k.spread && !G.level.arena) drift(G, m);
  if (k.spill && m.over > 1 && !G.level.arena) spill(G, m, (m.over * k.spill) / 100);
  if (k.redundancy && !G.level.arena) { const { x, y } = m, d = (m.maxLife * k.redundancy) / 100; G.after(0.14, () => { G.spot = { x, y }; explode(G, x, y, 2.1, { phys: d * 0.6, heat: d * 0.4 }, { proc: true }); }); }
  if (k.streak) { n.streak = G.p.buffs.some((b) => b.id === 'streak') ? Math.min(K.streak.most, n.streak + 1) : 1; const v = n.streak * k.streak; G.buff('streak', K.streak.t, { ias: v, fcr: v, move: v }); }
  if (k.shatter && (m.slow > 0 || m.frozen > 0) && !G.level.arena) { const { x, y } = m; G.after(K.shatter.wait, () => { burst(G, x, y, '#d8f6ff', 14, { glow: true, speed: 3.4 }); frostNova(G, x, y, K.shatter.reach, grand(G, k.shatter), K.shatter.freeze, { proc: true }); }); }
  if (k.scavenge && !G.level.arena && rng.chance(k.scavenge / 100)) G.scatter([{ kind: rng.chance(0.6) ? 'stim' : 'cell', n: 1 }], m.x, m.y);
  if (k.quota && ++n.kills % k.quota === 0) { G.scatter([{ kind: 'item', it: rollItem({ ilvl: Math.min(TOP_ITEM, m.lvl + 2), mf: G.luck().mf, threat: G.run.tier, cls: G.hero.cls, boost: 3, rarity: rng.chance(0.75) ? undefined : 'rare' }) }], m.x, m.y); G.message('Quota met. There is a little extra in it for you', '#ffd76a'); }
}
/** Whatever dies in your gas leaves some of it behind, a little thinner each time. */
function drift(G, m) {
  const mine = G.level.areas.filter((a) => a.team === 'p' && a.el === 'toxin' && a.dps > 0), at = mine.filter((a) => (a.gen || 0) < K.spread.gens && Math.hypot(a.x - m.x, a.y - m.y) < a.r + m.r).sort((a, b) => b.dps - a.dps)[0]; if (!at || mine.length >= K.spread.most) return;
  cloud(G, m.x, m.y, K.spread.r, at.dps * K.spread.share, K.spread.t, 'toxin', { gen: (at.gen || 0) + 1, slow: at.slow, mark: at.mark }); burst(G, m.x, m.y, '#9be564', 6, { as: 'gas' });
}
/** What a blow had left over goes on to the nearest monster, and on again if that one dies of it too. */
function spill(G, m, d) {
  const { x, y } = m; G.after(K.spill.wait, () => { const q = foesIn(G, x, y, K.spill.reach).filter((t) => !calm(t) && canSee(G, { x, y }, t)).sort((a, b) => dist(a, m) - dist(b, m))[0]; if (!q) return; G.spot = q; beam(G, x, y, q.x, q.y, '#bfe2ff', 0.22, { w: 3 }); hurtMonster(G, q, { phys: d }, { src: 'player', proc: true, spilt: true }); });
}
/** Shards that circle you. Each of them cuts what it goes through, and nothing is cut twice by the same one. */
function circle(G, v) {
  const { p } = G, at = Array.from({ length: v }, (_, i) => shardAt(G, p, i, v)); for (const m of foesIn(G, p.x, p.y, SHARD.r + K.orbit.near)) {
    if (calm(m) || G.time - (m.cutAt ?? -9) < K.orbit.gap || !at.some((s) => dist(s, m) < K.orbit.near + (m.r || 0) * 0.5) || !canSee(G, p, m)) continue; m.cutAt = G.time; burst(G, m.x, m.y, '#cfeaff', 4, { glow: true, speed: 2.4 }); hurtMonster(G, m, { phys: grand(G, K.orbit.dmg) }, { src: 'player', proc: true });
  }
}
/** Something hit you. @param was your life before it */
export function onStruck(G, was) {
  const k = G.S.knack; if (!k) return; const { p, S } = G, n = mem(G); n.struckAt = G.time;
  if (k.bolt) G.buff('bolt', K.bolt.t, { move: k.bolt });
  const low = S.maxLife * K.low; if (!(p.life > 0 && p.life < low && was >= low)) return;
  if (k.tank && ready(G, 'tank', K.tank.wait)) { p.life = Math.min(S.maxLife, p.life + S.maxLife * K.tank.life); ring(G, p.x, p.y, 1.4, '#9fd8ff', 0.4); float(G, p.x, p.y - 0.5, 'Spare air', '#9fd8ff', 14); sfx('stim'); }
  if (k.flare && p.lamp && ready(G, 'flare', K.flare.wait)) { flash(G, p.x, p.y, K.flare.reach, '#fff2cc', 0.5); ring(G, p.x, p.y, K.flare.reach, '#fff2cc', 0.5, { thick: true }); hold(G, K.flare.reach, { stun: K.flare.stun }); sfx('volt', undefined, 0.7); }
}
/** Less of the damage gets through to you. */
export function soften(G, total, m) {
  const k = G.S.knack; if (!k) return total; if (k.escort && G.pets.some((t) => t.life > 0 && dist(t, G.p) < K.escort.reach)) total *= 1 - k.escort / 100; total = blunted(G, total, m); if (!k.plating) return total;
  const n = mem(G), { p } = G; n.hurtAt = G.time; if (!(n.plate > 0) || G.level.arena) return total; const soak = Math.min(n.plate, total); n.plate -= soak; ring(G, p.x, p.y, 0.8, '#9fd8ff', 0.2); if (n.plate <= 0) { float(G, p.x, p.y - 0.6, 'Field down', '#9fd8ff', 13); burst(G, p.x, p.y, '#c8f2ff', 14, { glow: true }); sfx('ice', undefined, 0.6); } return total - soak;
}
function blunted(G, total, m) { const k = G.S.knack; if (k.tread && !m) total *= 1 - k.tread / 100; if (k.ppe) total *= 1 - (k.ppe * posted(G)) / 200; if (k.brace && mem(G).still >= K.brace.t) total *= 1 - k.brace / 100; return k.cap ? Math.min(total, (G.S.maxLife * k.cap) / 100) : total; }
/** Whether something keeps you on your feet when a blow should have killed you. Not in a duel. */
export function spared(G) {
  const { p, S } = G; if (!S.knack?.notice || G.level.arena || !ready(G, 'notice', K.notice.wait)) return false;
  p.life = S.maxLife * K.notice.life; p.safe = Math.max(p.safe, 1); ring(G, p.x, p.y, K.notice.reach, '#ffe9b0', 0.6, { thick: true }); flash(G, p.x, p.y, 3, '#ffe9b0', 0.5); hold(G, K.notice.reach, { freeze: K.notice.freeze });
  G.message('Resignation not accepted. Back to work', '#ffe9b0'); sfx('protocol'); G.shake = 8; return true;
}
/** Stops or slows a monster without a scratch on it. The host does that to its own, everyone else asks for it. */
const touch = (G, m, blow) => { if (G.auth) afflict(G, m, blow); else { if (blow.slow) m.slow = blow.slow; G.party.hurt(m, 0, blow); } };
/** The same for everything near you that has noticed you. */
function hold(G, r, blow) { for (const m of foesIn(G, G.p.x, G.p.y, r)) if (!calm(m)) touch(G, m, blow); }

/** You used a stim. */
export function onStim(G) {
  const k = G.S.knack; if (!k) return; const { p, S } = G; mem(G).stimAt = G.time;
  if (k.snap) p.energy = S.maxEnergy;
  if (k.oil) for (const t of G.pets) if (t.life > 0 && t.kind !== 'mine') { t.life = t.maxLife; flash(G, t.x, t.y, 0.8, '#7dffd8'); }
  if (k.teabreak && !G.level.arena && !G.level.town) { ring(G, p.x, p.y, K.teabreak.reach, '#ffe0a0', 0.6, { thick: true }); hold(G, K.teabreak.reach, { freeze: k.teabreak }); float(G, p.x, p.y - 0.6, 'Tea break', '#ffe0a0', 15); sfx('ice', undefined, 0.7); }
}
/** You used an energy cell, and there is a button on it. The first six presses are all different. */
export function onCell(G) {
  const k = G.S.knack, { p, S, level: L } = G; if (!k?.button || L.arena || L.town || !ready(G, 'button', K.button.wait)) return; const n = mem(G), B = K.button; if (!(n.presses % 6)) rng.shuffle(n.deck = [0, 1, 2, 3, 4, 5]); const what = n.deck[n.presses++ % 6], say = (t) => { G.message(t, '#ff8a7a'); float(G, p.x, p.y - 0.6, 'Click', '#ff8a7a', 15); }; sfx('stamp', undefined, 1.5);
  if (what === 0) { say('It was the brakes'); ring(G, p.x, p.y, B.reach, '#9be4ff', 0.6, { thick: true }); hold(G, B.reach, { freeze: B.freeze }); sfx('ice', undefined, 0.7); }
  else if (what === 1) { say('It was the mains'); storm(G, p); }
  else if (what === 2) { say('It was the first aid box'); p.life = S.maxLife; ring(G, p.x, p.y, 1.4, '#8dffc0', 0.5); sfx('stim'); }
  else if (what === 3) { say('It was the fast setting'); G.buff('button', B.t, { ias: B.speed, fcr: B.speed, move: B.speed * 0.6 }); }
  else if (what === 4) { say('It was the coin return'); G.scatter(Array.from({ length: 4 }, () => ({ kind: 'credits', n: Math.round((4 + (L.mlvl || 1) * 2.4) * rng.range(0.7, 1.4)) })), p.x, p.y); sfx('chest'); }
  else { say('It was the self-destruct. Fortunately not yours'); flash(G, p.x, p.y, 3.4, '#ffb060', 0.4); explode(G, p.x, p.y, B.r, { heat: grand(G, B.dmg) }, { src: 'player', proc: true }); for (let i = 0; i < 6; i++) cloud(G, p.x + Math.cos(i * 1.047) * 2.4, p.y + Math.sin(i * 1.047) * 2.4, 0.9, grand(G, 0.8), 3, 'heat'); G.shake = Math.max(G.shake, 7); }
}
export const onCredits = (G) => { const v = G.S.knack?.tooth; if (v && !G.p.dead) G.p.life = Math.min(G.S.maxLife, G.p.life + (G.S.maxLife * v) / 100); };
/** Whether this use of a skill costs nothing. */
export const onTheHouse = (G) => Boolean(G.S.knack?.free) && rng.chance(G.S.knack.free / 100);
/** Runs a skill again a moment later, now and then. */
export function again(G, id, fire) { const v = G.S.knack?.second; if (v && TWICE.includes(id) && rng.chance(v / 100)) G.after(K.second.gap, () => { if (!G.p.dead) { flash(G, G.p.x, G.p.y, 1.2, '#ffb0f0'); fire(); } }); }
/** A shot of yours stopped in a monster. It goes on to the nearest other one, once. */
export function bounce(G, b, m) {
  if (!G.S.knack?.bounce || !b.weapon || b.src || b.jumped) return; const q = foesIn(G, b.x, b.y, 5).filter((o) => o !== m && !b.hits.has(o) && canSee(G, b, o)).sort((a, c) => dist(a, b) - dist(c, b))[0]; if (!q) return;
  shoot(G, { x: b.x, y: b.y, dir: Math.atan2(q.y - b.y, q.x - b.x), speed: 17, range: 6, team: 'p', dmg: b.dmg, weapon: true, heft: b.heft, look: b.look, color: '#ffe9a0', jumped: true, hits: new Set([m]) });
}
/** A machine has gone down, or run out of time. */
export function onWreck(G, t) { if (G.S.knack?.lastwork && !t.spent && t.kind !== 'mine') explode(G, t.x, t.y, 2.2, { heat: might(G, 1.5 * G.S.minionMult) }, { src: 'pet' }); }

/** Once a frame, on a floor of the mine. @param x, y where you stood before you moved */
export function tickKnacks(G, dt, x, y) {
  const k = G.S.knack, { p, level: L } = G; if (!k || p.dead || L.town || L.arena) return; const n = mem(G), d = Math.min(1, Math.hypot(p.x - x, p.y - y)); n.still = d > 0.002 ? 0 : n.still + dt; n.burn -= dt; n.going = Math.max(0, Math.min(1, n.going + (d > 0.002 ? dt / K.momentum.up : -dt / K.momentum.down))); if (n.psi > 0 && G.time - n.psiAt > K.pressure.wait) n.psi = Math.max(0, n.psi - dt * K.pressure.cool);
  if (k.trail && (n.far += d) >= K.trail.gap) { n.far = 0; cloud(G, p.x, p.y, K.trail.r, grand(G, K.trail.dps), K.trail.t, 'heat'); }
  if (k.tremor && (n.step += d) >= K.tremor.gap) { n.step = 0; ring(G, p.x, p.y, K.tremor.reach, '#ffcf8a', 0.35); G.shake = Math.max(G.shake, 2); sfx('slam', 0.25, 0.6); for (const m of foesIn(G, p.x, p.y, K.tremor.reach)) if (!calm(m)) hurtMonster(G, m, { phys: might(G, K.tremor.dmg) }, { src: 'player', proc: true, stun: K.tremor.stun }); }
  if (k.orbit) circle(G, k.orbit);
  if (k.rest && n.still >= 1 && p.life < G.S.maxLife) p.life = Math.min(G.S.maxLife, p.life + (G.S.maxLife * k.rest * dt) / 100);
  if (k.plating) { const most = (G.S.maxLife * k.plating) / 100; if (n.plate === undefined) n.plate = most; else if (n.plate < most && G.time - (n.hurtAt ?? -99) > K.plating.wait) { n.plate = most; ring(G, p.x, p.y, 1.1, '#9fd8ff', 0.5, { thick: true }); float(G, p.x, p.y - 0.6, 'Field up', '#9fd8ff', 13); sfx('charge', undefined, 0.4); } n.plate = Math.min(n.plate, most); }
  if (n.burn > 0 || !(k.surface || k.kneel || k.crowd)) return; n.burn = 0.25; if (k.crowd) n.near = foesIn(G, p.x, p.y, K.crowd.reach).filter((m) => !calm(m)).length;
  if (k.surface && p.lamp) for (const m of foesIn(G, p.x, p.y, K.surface.reach)) if (!calm(m) && canSee(G, p, m)) { hurtMonster(G, m, { heat: grand(G, K.surface.dps * 0.25) }, { src: 'player', dot: true }); burst(G, m.x, m.y, '#fff0b8', 2, { glow: true, up: 60, speed: 0.6 }); }
  if (k.kneel) for (const m of foesIn(G, p.x, p.y, K.kneel.reach)) if (!calm(m) && !(m.slow > 0.3)) touch(G, m, { slow: 1.2 });
}
/** How many of a machine you can run at once. */
export const crewed = (G, n) => n + (G.S.knack?.crew || 0);
