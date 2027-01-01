// Classes and their skill trees. What a skill does when used lives in game/skills.js under the same id.
import { STATS } from './stats.js';
import { BRACE, BREAK, BRING, HOOK, pctOf, RHYTHM, SCATTER, SHIFT, SHOULDER, TOUGH, windMost } from './hewer.js';

/** Skill damage curve: roughly doubles every few points so points stay worthwhile. */
export const sd = (base, l) => base * (1 + 0.9 * (l - 1) + 0.11 * (l - 1) ** 2);
/** The same for what machines deal and withstand. It grows more slowly, because higher levels also bring more machines. */
export const machineSd = (base, l) => base * (1 + 0.62 * (l - 1) + 0.06 * (l - 1) ** 2);
const r1 = (v) => Math.round(v * 10) / 10;
export const dmgText = (base, l, S, el, minion) => {
  const v = minion ? machineSd(base, l) * S.minionMult : sd(base, l) * S.spellMult;
  return `${Math.round(v * 0.8)}-${Math.round(v * 1.2)} ${el}`;
};

export const CLASSES = {
  marine: {
    name: 'Marine', tag: 'Armoured gun and melee bruiser',
    blurb: 'Colony security, or what is left of it. Takes hits, gives them back, and is equally happy with a rifle or a sledgehammer.',
    base: { might: 25, reflex: 20, vitality: 25, focus: 10 }, life: 62, lifeLvl: 4, energy: 22, energyLvl: 1.8, color: '#4d7ea8', trim: '#ffb347', visor: '#ffd27a',
    start: ['pistol1', 'blade1'], startSkills: ['burst'], branches: ['Firearms', 'Shock Trooper', 'Tactics'],
  },
  psion: {
    name: 'Psion', tag: 'Fragile, devastating energy caster',
    blurb: 'The ore changed some of the diggers. Most went mad. This one learned to aim it. Keep your distance and let the room burn.',
    base: { might: 10, reflex: 15, vitality: 16, focus: 34 }, life: 48, lifeLvl: 3.1, energy: 45, energyLvl: 2.4, color: '#6a4fa3', trim: '#c9a2ff', visor: '#e0c8ff',
    start: ['focus1'], startSkills: ['ember'], branches: ['Pyrokinesis', 'Cryokinesis', 'Voltaics'],
  },
  engineer: {
    name: 'Engineer', tag: 'Drones, turrets and traps',
    blurb: 'Kept the pumps running for eleven years. Now builds things that shoot, and can switch off things that bite. Never fights alone, and rarely fights at all.',
    base: { might: 15, reflex: 20, vitality: 20, focus: 25 }, life: 53, lifeLvl: 3.2, energy: 38, energyLvl: 2, color: '#b0752e', trim: '#7fe0c0', visor: '#9dffe0',
    start: ['tool1'], startSkills: ['drone', 'turret'], branches: ['Drones', 'Sentries', 'Demolitions'],
  },
  miner: { // the Hewer. In the code that name belongs to a monster, see data/hewer.js
    name: 'Hewer', tag: 'Close combat, one swing after another',
    blurb: 'Cut rock at the face by hand for twenty years, and has never held a gun. Walks into the swarm, keeps swinging, and gets better the longer it lasts. Stopping is the dangerous part.',
    base: { might: 26, reflex: 18, vitality: 24, focus: 10 }, life: 60, lifeLvl: 3.8, energy: 24, energyLvl: 1.8, color: '#5d7a34', trim: '#d3e27c', visor: '#fff0b8',
    start: ['pick1', 'pick1'], startSkills: ['twincut', 'secondwind'], branches: ['Pickwork', 'Grit', 'Rockwork'],
  },
};

const S = {};
/** How long you stand there putting a machine together before it is any use, in seconds. Cast speed shortens it. s: your stats. */
export const setupTime = (sk, s) => (sk?.setup ? sk.setup / (s?.castMult || 1) : 0);
/** How long a skill takes to recharge, in seconds. Those that hit hardest take longest, and the plain ones none at all. Cast speed shortens it, at half its strength, and with a certain shrine there is no waiting at all. s: your stats. */
export const recharge = (sk, s) => (sk?.cd && !s?.ready ? sk.cd / (1 + ((s?.castMult || 1) - 1) / 2) / (s?.swift?.(sk.id) || 1) : 0);
/** aim: 'dir' fires towards the cursor, 'point' lands on it, 'self' ignores it, 'melee' walks into reach first. */
const skill = (cls, branch, tier, id, name, o) => { S[id] = { id, name, cls, branch, tier, lvl: [1, 4, 8][tier], req: null, max: 20, aim: 'dir', time: 0.45, cost: () => 0, ...o }; };

// ---------- Marine ----------
skill('marine', 0, 0, 'burst', 'Burst Fire', { needs: 'gun', weaponSpeed: true, cost: (l) => 3 + 0.3 * l, icon: 'burst', el: 'phys',
  desc: 'Three rapid rounds from your gun.', pct: (l) => 60 + 7 * (l - 1), info: (l) => [`3 rounds at ${60 + 7 * (l - 1)}% weapon damage`] });
skill('marine', 0, 1, 'grenade', 'Frag Grenade', { cd: 1.8, req: 'burst', aim: 'point', range: 8, cost: (l) => 6 + 0.5 * l, icon: 'grenade', el: 'heat', time: 0.5,
  desc: 'Lob a grenade that shreds everything nearby.', info: (l, s) => [`${dmgText(14, l, s, 'heat')} damage`, `Radius ${r1(2 + l * 0.04)}`] });
skill('marine', 0, 2, 'rail', 'Railshot', { cd: 1.6, req: 'grenade', needs: 'gun', cost: (l) => 8 + 0.6 * l, icon: 'rail', el: 'volt', time: 0.6,
  desc: 'A hypersonic slug that passes through everything in a line.', pct: (l) => 260 + 28 * (l - 1), info: (l) => [`${260 + 28 * (l - 1)}% weapon damage`, 'Pierces all targets'] });
skill('marine', 1, 0, 'strike', 'Power Strike', { needs: 'melee', aim: 'melee', weaponSpeed: true, cost: (l) => 2 + 0.2 * l, icon: 'strike', el: 'phys',
  desc: 'A servo-assisted blow that staggers.', pct: (l) => 190 + 18 * (l - 1), info: (l) => [`${190 + 18 * (l - 1)}% weapon damage`, 'Stuns for 0.6 seconds'] });
skill('marine', 1, 1, 'charge', 'Thruster Charge', { req: 'strike', aim: 'point', range: 7, cd: 3, cost: () => 7, icon: 'charge', el: 'heat', time: 0.3,
  desc: 'Fire your suit thrusters and crash through the enemy.', pct: (l) => 130 + 15 * (l - 1), info: (l) => [`${130 + 15 * (l - 1)}% weapon damage in your path`, 'Knocks enemies back'] });
skill('marine', 1, 2, 'slam', 'Seismic Slam', { req: 'charge', needs: 'melee', aim: 'self', cd: 1.6, cost: (l) => 9 + 0.5 * l, icon: 'slam', el: 'phys', time: 0.55,
  desc: 'Hit the floor hard enough that everyone regrets it.', pct: (l) => 190 + 21 * (l - 1), info: (l) => [`${190 + 21 * (l - 1)}% weapon damage around you`, `Radius ${r1(2.5 + 0.06 * l)}`, 'Stuns for 1 second'] });
skill('marine', 2, 0, 'stims', 'Combat Stims', { aim: 'self', cost: () => 8, icon: 'stims', time: 0.3, desc: 'Probably fine. Costs 6% of your life.',
  dur: (l) => 14 + l, buff: (l) => ({ ias: 14 + 2 * l, move: 10 + l, crit: 2 + Math.floor(l / 2) }), info: (l) => [`+${14 + 2 * l}% attack speed`, `+${10 + l}% movement speed`, `+${2 + Math.floor(l / 2)}% critical chance`, `Lasts ${14 + l} seconds`] });
skill('marine', 2, 1, 'plating', 'Hardened Plating', { req: 'stims', type: 'passive', icon: 'plating', desc: 'Weld on more metal. Always active.',
  passive: (l) => ({ armourPct: 12 + 8 * l, life: 11 * l, resAll: 2 * l }), info: (l) => [`+${12 + 8 * l}% armour`, `+${11 * l} life`, `+${2 * l}% all resistances`] });
skill('marine', 2, 2, 'rally', 'Hold the Line', { req: 'plating', aim: 'self', cost: () => 12, icon: 'rally', time: 0.45, desc: 'A shout that staggers the swarm and steadies you and any teammates in earshot.',
  dur: () => 20, buff: (l) => ({ allDmg: 18 + 5 * l, lifeRegen: 2 + l }), info: (l) => [`+${18 + 5 * l}% damage`, `Regenerate ${2 + l} life per second`, 'Stuns nearby enemies for 1 second', 'Lasts 20 seconds'] });

// ---------- Psion ----------
skill('psion', 0, 0, 'ember', 'Ember Lance', { cost: (l) => 3 + 0.18 * l, icon: 'ember', el: 'heat', desc: 'A bolt of white-hot air that bursts on impact.',
  info: (l, s) => [`${dmgText(7.7, l, s, 'heat')} damage`, 'Small burst on impact'] });
skill('psion', 0, 1, 'immolate', 'Immolate', { cd: 4, req: 'ember', aim: 'point', range: 8, cost: (l) => 8 + 0.6 * l, icon: 'immolate', el: 'heat', time: 0.5, desc: 'Set the ground alight. Things that stand in it stop standing.',
  info: (l, s) => [`${dmgText(6.5, l, s, 'heat')} damage per second`, 'Burns for 4 seconds'] });
skill('psion', 0, 2, 'flare', 'Skyfall', { req: 'immolate', aim: 'point', range: 9, cost: (l) => 14 + l, icon: 'flare', el: 'heat', time: 0.55, cd: 6, desc: 'Drag a burning rock down through forty metres of ceiling.',
  info: (l, s) => [`${dmgText(30, l, s, 'heat')} damage`, `Radius ${r1(2.5 + 0.04 * l)}`, 'Lands after a short delay'] });
skill('psion', 1, 0, 'shard', 'Cryo Shards', { cost: (l) => 3 + 0.18 * l, icon: 'shard', el: 'cryo', desc: 'A fan of frozen splinters that slows what it hits.',
  info: (l, s) => [`${3 + Math.floor(l / 6)} shards`, `${dmgText(4, l, s, 'cryo')} damage each`, 'Slows by 40% for 2 seconds'] });
skill('psion', 1, 1, 'nova', 'Frost Nova', { cd: 5, req: 'shard', aim: 'self', cost: (l) => 9 + 0.5 * l, icon: 'nova', el: 'cryo', time: 0.5, desc: 'Breathe out. Everything around you stops.',
  info: (l, s) => [`${dmgText(9, l, s, 'cryo')} damage`, `Freezes for ${r1(0.9 + 0.06 * l)} seconds`] });
skill('psion', 1, 2, 'barrier', 'Glacial Barrier', { req: 'nova', aim: 'self', cost: () => 14, icon: 'barrier', el: 'cryo', time: 0.4, desc: 'A shell of ice that soaks damage and chills attackers.',
  absorb: (l) => 25 + 14 * l + l * l, info: (l, s) => [`Absorbs ${Math.round((25 + 14 * l + l * l) * (1 + (s.spellMult - 1) * 0.5))} damage`, 'Lasts 30 seconds'] });
skill('psion', 2, 0, 'spark', 'Arc Bolts', { cost: (l) => 3 + 0.18 * l, icon: 'spark', el: 'volt', desc: 'Skittering sparks that go roughly where you want.',
  info: (l, s) => [`${3 + Math.floor(l / 3)} bolts`, `${dmgText(4.2, l, s, 'volt')} damage each`] });
skill('psion', 2, 1, 'blink', 'Blink', { req: 'spark', aim: 'point', range: 6, cost: (l) => Math.max(5, 15 - 0.6 * l), icon: 'blink', time: 0.25, cd: 0.5, desc: 'Stop being here. Start being there.',
  info: (l) => [`Range ${r1(5 + 0.25 * l)}`, 'Passes over obstacles'] });
skill('psion', 2, 2, 'chain', 'Chain Lightning', { cd: 2.5, req: 'blink', cost: (l) => 8 + 0.6 * l, icon: 'chain', el: 'volt', time: 0.5, desc: 'Lightning that is not satisfied with one.',
  info: (l, s) => [`${dmgText(14, l, s, 'volt')} damage`, `Jumps to ${3 + Math.floor(l / 2)} targets`] });

// ---------- Engineer ----------
export const droneCount = (l) => Math.min(5, 1 + Math.floor(l / 4));
export const turretCount = (l) => 2 + Math.floor(l / 6);
/** The line on the card: how many you can run at once, with whatever your gear adds. s: your stats. */
export const upTo = (n, s, name) => { const most = n + (s?.knack?.crew || 0); return `Up to ${most} ${name}${most > 1 ? 's' : ''}`; };
/** The Engineer's way of stopping a crowd, in seconds. Every other class has one, and without it the swarm simply closes in. */
export const PYLON_SLOW = 1.2, MINE_STUN = 0.8;
/** Every machine but a mine comes down hard. dmg: base damage, r: radius in tiles, stun: seconds. It gives a full energy tank a use once every machine is out. */
export const LANDING = { dmg: 5, r: 1.8, stun: 0.35 };
export const landText = (l, s) => `Lands for ${dmgText(LANDING.dmg, l, s, '', true).trim()}, stuns ${LANDING.stun} seconds`;
/** Repair Swarm: how much of a hit on you a drone or the Siege Walker takes. base and per level, most: the limit, reach: how close it has to be, in tiles. */
export const SHARE = { base: 0.05, per: 0.005, most: 0.2, reach: 5 };
export const shareOf = (l) => (l > 0 ? Math.min(SHARE.most, SHARE.base + SHARE.per * l) : 0);
skill('engineer', 0, 0, 'drone', 'Combat Drone', { aim: 'point', range: 6, cost: () => 10, icon: 'drone', el: 'phys', setup: 0.8, desc: 'A hovering gun with opinions. Follows you until destroyed.',
  info: (l, s) => [upTo(droneCount(l), s, 'drone'), `${dmgText(2.8, l, s, 'damage per shot', true)}`, `${Math.round(machineSd(29, l) * s.minionLifeMult)} life`, landText(l, s)] });
skill('engineer', 0, 1, 'repair', 'Repair Swarm', { req: 'drone', type: 'passive', icon: 'repair', desc: 'Nanites patch you and your machines, and a machine close by steps in front of you. Always active.',
  passive: (l) => ({ minionLife: 10 + 8 * l, lifeRegen: Math.ceil(l * 0.3), minionRegen: 1 + l * 0.5 }), info: (l) => [`+${10 + 8 * l}% machine life`, `Machines regenerate ${r1(1 + l * 0.5)}% life per second`, `You regenerate ${Math.ceil(l * 0.3)} life per second`, `${Math.round(shareOf(l) * 100)}% of hits on you go to a drone or Walker`, `It has to be within ${SHARE.reach} tiles. Not in duels`] });
skill('engineer', 0, 2, 'walker', 'Siege Walker', { req: 'repair', aim: 'point', range: 6, cost: () => 26, icon: 'walker', el: 'heat', setup: 2, desc: 'One very large friend. Draws whatever comes close to it, and lobs shells.',
  info: (l, s) => [...(s?.knack?.crew ? [upTo(1, s, 'Walker')] : []), `${dmgText(12, l, s, 'heat damage per shell', true)}`, `${Math.round(machineSd(100, l) * s.minionLifeMult)} life`, landText(l, s)] });
skill('engineer', 1, 0, 'turret', 'Sentry Turret', { aim: 'point', range: 6, cost: (l) => 8 + 0.4 * l, icon: 'turret', el: 'phys', time: 0.45, desc: 'Drop it, forget it, listen to it work.',
  info: (l, s) => [upTo(turretCount(l), s, 'turret'), `${dmgText(2.6, l, s, 'damage per shot', true)}`, landText(l, s), 'Runs for 25 seconds'] });
skill('engineer', 1, 1, 'flamer', 'Flame Turret', { req: 'turret', aim: 'point', range: 6, cost: (l) => 10 + 0.5 * l, icon: 'flamer', el: 'heat', time: 0.45, desc: 'Short range. Strong views on personal space.',
  info: (l, s) => [upTo(turretCount(l), s, 'turret'), `${dmgText(7.5, l, s, 'heat damage per second', true)}`, landText(l, s), 'Runs for 25 seconds'] });
skill('engineer', 1, 2, 'pylon', 'Tesla Pylon', { req: 'flamer', aim: 'point', range: 6, cost: (l) => 14 + 0.7 * l, icon: 'pylon', el: 'volt', time: 0.5, desc: 'Zaps up to four targets every second.',
  info: (l, s) => [upTo(turretCount(l), s, 'pylon'), `${dmgText(9, l, s, 'volt damage per pulse', true)}`, 'Slows what it hits by 40%', landText(l, s), 'Runs for 25 seconds'] });
skill('engineer', 2, 0, 'mine', 'Proximity Mine', { cd: 1, aim: 'point', range: 6, cost: (l) => 5 + 0.4 * l, icon: 'mine', el: 'phys', time: 0.35, desc: 'Leave a surprise. Up to six at once.',
  info: (l, s) => [`${dmgText(17, l, s, 'damage')}`, 'Radius 1.8', `Stuns for ${MINE_STUN} seconds`] });
skill('engineer', 2, 1, 'gas', 'Toxic Canister', { cd: 4, req: 'mine', aim: 'point', range: 8, cost: (l) => 8 + 0.6 * l, icon: 'gas', el: 'toxin', time: 0.45, desc: 'The good coolant, used badly.',
  info: (l, s) => [`${dmgText(6, l, s, 'toxin damage per second')}`, 'Lingers for 5 seconds', 'Your drones launch it if any are out, and share the damage'] });
skill('engineer', 2, 2, 'overclock', 'Overclock', { req: 'gas', aim: 'self', cost: () => 14, icon: 'overclock', time: 0.35, desc: 'Remove the limiters. All of them.',
  dur: (l) => 14 + l, buff: (l) => ({ minionDmg: 25 + 6 * l, minionSpeed: 25 + l, fcr: 15 + l }), info: (l) => [`+${25 + 6 * l}% machine damage`, `+${25 + l}% machine fire rate`, `+${15 + l}% cast speed`, `Lasts ${14 + l} seconds`] });

// ---------- Hewer ----------
/** What a Breakthrough does, in percent of weapon damage: by itself, and for each beat it spends. */
export const breakPct = (l) => [pctOf('breakthrough', l), pctOf('beat', l)];
/** What every skill that is not a swing does for your beats. */
const HOTTER = `+${RHYTHM.more} beats if it hits, past ${RHYTHM.alone} as well`;
skill('miner', 0, 0, 'twincut', 'Twin Cut', { needs: 'melee', aim: 'melee', weaponSpeed: true, cost: (l) => 1.5 + 0.12 * l, icon: 'twincut', el: 'phys',
  desc: 'Two fast cuts, one with each hand. The more often you land them, the faster they come.', pct: (l) => pctOf('twincut', l), info: (l) => [`2 cuts at ${pctOf('twincut', l)}% weapon damage`, `Each one that lands adds a beat, up to ${RHYTHM.alone}. Other skills: up to ${RHYTHM.most}`, `Each beat: +${r1(RHYTHM.faster * 100)}% speed, hurt ${RHYTHM.steady}% less. Gone after ${RHYTHM.idle} idle seconds`, `Over ${RHYTHM.alone}: +${r1(RHYTHM.hotter * 100)}% damage each. Gone after ${RHYTHM.hot} seconds`] });
skill('miner', 0, 1, 'hookline', 'Hook Line', { req: 'twincut', cd: 5, range: HOOK.range, cost: () => 5, icon: 'hookline', el: 'phys', time: 0.36,
  desc: 'A pick on a chain. Small ones come to you. Anything too big for that brings you to it.', pct: (l) => pctOf('hookline', l), info: (l) => [`${pctOf('hookline', l)}% weapon damage`, HOTTER, `Stuns what it pulls for ${HOOK.stun} seconds. Reaches ${HOOK.range} tiles`, `Holds on to a boss for ${HOOK.hold} seconds: it pulls you along, and your beats stay`] });
skill('miner', 0, 2, 'breakthrough', 'Breakthrough', { req: 'hookline', needs: 'melee', aim: 'melee', cd: 1.2, cost: (l) => 6 + 0.3 * l, icon: 'breakthrough', el: 'phys', time: 0.5,
  desc: 'Nearly everything you have built up, in one blow. What it spends protects you a moment longer.', pct: (l) => breakPct(l)[0], info: (l) => [`${breakPct(l)[0]}% weapon damage`, `+${r1(breakPct(l)[1])}% for each beat it spends, which is all but your last ${BREAK.leave}`, `With all ${RHYTHM.most}, armour and plates stay open for ${BREAK.loose} seconds, for the whole team`, `What it spent goes on protecting you for ${BREAK.keep} seconds`] });
skill('miner', 1, 0, 'secondwind', 'Second Wind', { type: 'passive', own: true, /* gear does not add to it */ icon: 'secondwind', desc: 'Every swing that lands gives you some life back while you have beats. How hard it lands does not matter. It toughens you as well. Always active.',
  passive: (l) => ({ life: TOUGH.life * l, armourPct: TOUGH.armourPct * l, resAll: TOUGH.resAll * l }), info: (l, s) => [`Up to ${r1(windMost(s?.ownLife || CLASSES.miner.life, l))} life per second`, 'More for each swing the more beats you have', `+${TOUGH.life * l} life, +${TOUGH.armourPct * l}% armour, +${TOUGH.resAll * l}% all resistances`, 'Goes by your level and your own points, never by gear'] });
skill('miner', 1, 1, 'brace', 'Brace', { req: 'secondwind', aim: 'self', cd: 2.5, cost: () => 4, icon: 'brace', el: 'phys', time: BRACE.window,
  desc: 'Plant your feet just before a blow lands. It does nothing, and it gets an answer.', pct: (l) => pctOf('brace', l), info: (l) => [`Stops one blow from close by, for ${BRACE.window} seconds`, `Answers with ${pctOf('brace', l)}% weapon damage`, `+${BRACE.gain} beats, past ${RHYTHM.alone} as well`, 'Not against shots, charges, or anything on the ground'] });
skill('miner', 1, 2, 'doubleshift', 'Double Shift', { req: 'brace', aim: 'self', cd: 16, cost: () => 8, icon: 'doubleshift', time: 0.3, desc: 'For a few seconds your beats stay, swings alone take you all the way up, and nothing slows you down.',
  dur: (l) => r1(SHIFT.time + SHIFT.per * (l - 1)), info: (l) => [`Lasts ${r1(SHIFT.time + SHIFT.per * (l - 1))} seconds`, `Beats stay, and swings alone take you to ${RHYTHM.most}`, 'You walk at full speed while you swing', 'Cold and water do not slow you'] });
skill('miner', 2, 0, 'scatter', 'Scatter', { cd: 3, range: SCATTER.reach, cost: (l) => 4 + 0.25 * l, icon: 'scatter', el: 'phys', time: 0.36, desc: 'Kick loose stone in their faces.',
  pct: (l) => pctOf('scatter', l), info: (l) => [`${pctOf('scatter', l)}% weapon damage to everything in front of you`, `Reaches ${SCATTER.reach} tiles`, `Stuns for ${SCATTER.stun} seconds`, HOTTER] });
skill('miner', 2, 1, 'shoulder', 'Shoulder Through', { req: 'scatter', aim: 'point', range: SHOULDER.range, cd: 4, cost: () => 6, icon: 'shoulder', el: 'phys', time: 0.3, desc: 'Run through monsters, and through any wall that can break.',
  pct: (l) => pctOf('shoulder', l), info: (l) => [`${pctOf('shoulder', l)}% weapon damage in your path`, `Reaches ${SHOULDER.range} tiles`, `Throws them aside and stuns for ${SHOULDER.stun} seconds`, 'Goes through scenery, fallen stones and cracked walls', HOTTER] });
skill('miner', 2, 2, 'bringdown', 'Bring It Down', { req: 'shoulder', aim: 'point', range: BRING.range, cd: 8, cost: (l) => 9 + 0.4 * l, icon: 'bringdown', el: 'phys', time: 0.5, desc: 'Pull part of the roof onto the spot in front of you. It hurts whoever is under it, you and your team as well.',
  pct: (l) => pctOf('bringdown', l), info: (l) => [`${pctOf('bringdown', l)}% weapon damage`, HOTTER, `Radius ${BRING.r}, lands after ${BRING.warn} second, stuns for ${BRING.stun}`, 'The stones block the way until they slump', 'Wedges a drill that is in the middle of a charge'] });

/** The plain attack every class has in its first slot. */
S.attack = { id: 'attack', name: 'Attack', cls: null, aim: 'weapon', cost: () => 0, icon: 'attack', weaponSpeed: true, desc: 'Use your equipped weapon.', info: () => [] };

export const SKILLS = S;
/** How hard a skill that goes by your weapon hits, as a multiple of one blow, with what your gear adds to that skill. s: your stats */
export const hard = (s, id, l) => (S[id].pct(l) / 100) * (s.boost?.(id) || 1);
// What gear can do for one skill alone: levels, damage and recharging. They are stats like any other: lv_mine, sd_mine, cd_mine
for (const { id, name, own, type, cls, cd } of Object.values(S)) { if (!cls || own) continue; STATS[`lv_${id}`] = (v) => `+${v} to ${name}`; if (type !== 'passive') STATS[`sd_${id}`] = (v) => `+${v}% ${name} Damage`; if (cd) STATS[`cd_${id}`] = (v) => `${name} Recharges ${v}% Faster`; }
export const classSkills = (cls) => Object.values(S).filter((s) => s.cls === cls);
export const MAX_LEVEL = 70;
export const RESPEC_COST = (lvl) => 100 * lvl;
