// Item bases. Seven tiers per type, unlocked by item level (lvl). The last three also wait for a Threat Level (from). Size is in inventory cells.
import { HEWER } from './hewer.js';

const TIER_LVL = [1, 6, 14, 24, 26, 41, 57];
const TIER_REQ = [1, 5, 12, 20, 30, 42, 57];
/** The Threat Level that each tier waits for: the fifth is only found from Threat Level 2 on, the sixth from Threat Level 3, and the seventh only on Threat Level Midnight. */
const TIER_FROM = [1, 1, 1, 1, 2, 3, 4];
const B = {};

function family(type, common, names, rows) {
  names.forEach((name, t) => {
    const id = `${type}${t + 1}`;
    B[id] = { id, type, tier: t, name, lvl: TIER_LVL[t], reqLvl: TIER_REQ[t], from: TIER_FROM[t], ...common, ...rows(t) };
  });
}
const DMG = {
  pistol: [[3, 6], [6, 12], [13, 22], [24, 40], [34, 57], [49, 82], [70, 116]],
  rifle: [[4, 9], [9, 18], [20, 36], [37, 66], [53, 94], [76, 135], [108, 192]],
  shotgun: [[2, 4], [4, 7], [8, 14], [15, 25], [21, 36], [31, 51], [44, 72]],
  blade: [[4, 8], [8, 16], [17, 30], [31, 54], [44, 77], [64, 111], [91, 158]],
  hammer: [[9, 15], [18, 30], [38, 62], [70, 112], [100, 160], [144, 230], [205, 327]],
  focus: [[3, 5], [5, 9], [10, 17], [18, 30], [26, 43], [37, 62], [53, 88]],
  tool: [[4, 9], [9, 17], [18, 32], [32, 56], [46, 80], [66, 115], [94, 164]],
  pick: [[4, 7], [7, 14], [15, 27], [27, 48], [39, 69], [55, 99], [78, 141]],
};
/** The very best of these have room for a Protocol of three. */
const HEADS = (t) => ({ sockets: t > 4 ? 3 : 2 });
const REQ = [0, 16, 32, 54, 74, 96, 120], WEARS = [0, 13, 26, 43, 56, 70, 86];
const weapon = (type, attr, extra = {}) => (t) => ({ dmg: DMG[type][t], req: REQ[t] ? { [attr]: REQ[t] } : {}, ...(extra.implicit ? { implicit: extra.implicit(t) } : {}) });

family('pistol', { slot: 'weapon', w: 2, h: 2, hands: 1, ranged: true, speed: 1.75, range: 9, sockets: 3, kind: 'One-Handed Gun' },
  ['Sidearm', 'Autopistol', 'Heavy Pistol', 'Gauss Pistol', 'Plasma Magnum', 'Hailstone Pistol', 'Nova Pistol'], weapon('pistol', 'reflex'));
family('rifle', { slot: 'weapon', w: 2, h: 3, hands: 2, ranged: true, speed: 1.55, range: 11, sockets: 4, kind: 'Two-Handed Gun' },
  ['Carbine', 'Pulse Rifle', 'Gauss Rifle', 'Rail Rifle', 'Particle Lance', 'Icebreaker Rifle', 'Starfall Rifle'], weapon('rifle', 'reflex'));
family('shotgun', { slot: 'weapon', w: 2, h: 3, hands: 2, ranged: true, speed: 1.05, range: 6, pellets: 5, sockets: 4, kind: 'Two-Handed Gun' },
  ['Scattergun', 'Riot Shotgun', 'Flechette Cannon', 'Breach Cannon', 'Thunderhead', 'Avalanche Cannon', 'Worldbreaker'], weapon('shotgun', 'reflex'));
family('blade', { slot: 'weapon', w: 1, h: 3, hands: 1, speed: 1.6, range: 1.5, sockets: 3, kind: 'One-Handed Melee' },
  ['Cutter Blade', 'Vibro Blade', 'Plasma Edge', 'Monofilament Sabre', 'Photon Blade', 'Winterblade', 'Sunsplitter'], weapon('blade', 'might'));
family('hammer', { slot: 'weapon', w: 2, h: 3, hands: 2, speed: 1.0, range: 1.8, sockets: 4, kind: 'Two-Handed Melee' },
  ['Rock Breaker', 'Piston Maul', 'Seismic Hammer', 'Graviton Maul', 'Tectonic Maul', 'Iceberg Maul', 'Mountainfall'], weapon('hammer', 'might'));
family('pick', { slot: 'weapon', w: 1, h: 3, hands: 1, speed: 1.6, range: 1.45, sockets: 3, kind: 'One-Handed Pick, Hewers Only' },
  ['Hand Pick', 'Carbide Pick', 'Sonic Pick', 'Monolith Pick', 'Mantle Pick', 'Permafrost Pick', 'Corebreaker'], weapon('pick', 'might'));
family('focus', { slot: 'weapon', w: 1, h: 2, hands: 1, ranged: true, psi: true, speed: 1.5, range: 9, sockets: 3, kind: 'Psi Focus' },
  ['Crystal Shard', 'Tuned Focus', 'Resonator', 'Void Prism', 'Pulsar Focus', 'Frozen Comet', 'Captive Star'], weapon('focus', 'focus', { implicit: (t) => ({ spell: [10, 18, 28, 40, 80, 130, 190][t], energy: [8, 16, 28, 45, 66, 92, 124][t], ...(t > 3 && { skillPsion: t - 3 }) }) }));
family('tool', { slot: 'weapon', w: 1, h: 3, hands: 1, arc: true, speed: 1.4, range: 1.7, sockets: 3, kind: 'Engineer Tool, Melee' },
  ['Arc Wrench', 'Welding Lance', 'Servo Torch', 'Nanoforge', 'Quantum Forge', 'Polar Forge', 'Genesis Engine'], weapon('tool', 'focus', { implicit: (t) => ({ minionDmg: [12, 20, 32, 48, 80, 120, 172][t], block: [14, 18, 22, 26, 29, 32, 35][t], ...(t > 3 && { skillEngineer: t - 3 }) }) }));

const armour = (vals, attr, extra, more) => (t) => ({ ...more?.(t), armour: vals[t], req: attr && WEARS[t] ? { [attr]: WEARS[t] } : {}, ...(extra ? { implicit: extra(t) } : {}) });
family('shield', { slot: 'offhand', w: 2, h: 3, sockets: 3, kind: 'Shield' },
  ['Blast Shield', 'Riot Shield', 'Bulwark Plate', 'Aegis Projector', 'Phalanx Field', 'Tundra Wall', 'Eclipse Wall'], armour([[8, 12], [18, 26], [38, 54], [70, 96], [104, 142], [150, 205], [214, 292]], 'might', (t) => ({ block: [15, 19, 23, 28, 32, 36, 40][t] })));
family('relay', { slot: 'offhand', w: 2, h: 2, kind: 'Off-Hand Relay' },
  ['Signal Relay', 'Command Relay', 'Neural Relay', 'Hive Relay', 'Overmind Relay', 'Polar Relay', 'Constellation Relay'], armour([[2, 4], [5, 8], [10, 16], [18, 28], [28, 42], [42, 62], [62, 90]], 'focus', (t) => ({ energy: [10, 20, 35, 55, 78, 105, 138][t], minionLife: [15, 25, 38, 55, 75, 100, 130][t] }), HEADS));
family('helm', { slot: 'helm', w: 2, h: 2, kind: 'Helmet' },
  ['Hard Hat', 'Combat Helmet', 'Recon Visor', 'Titan Helm', 'Warden Helm', 'Tundra Helm', 'Eclipse Helm'], armour([[4, 7], [10, 15], [22, 32], [42, 58], [62, 86], [90, 125], [130, 180]], 'might', null, HEADS));
family('chest', { slot: 'chest', w: 2, h: 3, sockets: 4, kind: 'Body Armour' },
  ["Miner's Vest", 'Flak Armour', 'Combat Rig', 'Powered Plate', 'Colossus Plate', 'Tundra Plate', 'Eclipse Plate'], armour([[9, 15], [24, 36], [52, 76], [98, 138], [145, 204], [212, 298], [306, 430]], 'might'));
family('gloves', { slot: 'gloves', w: 2, h: 2, sockets: 0, kind: 'Gloves' },
  ['Work Gloves', 'Grip Gloves', 'Servo Gauntlets', 'Titan Fists', 'Gravity Gauntlets', 'Tundra Fists', 'Eclipse Fists'], armour([[2, 4], [6, 9], [13, 19], [24, 34], [36, 50], [52, 73], [75, 105]], 'might'));
family('belt', { slot: 'belt', w: 2, h: 1, sockets: 0, kind: 'Belt' },
  ['Utility Belt', 'Ammo Belt', 'Field Harness', 'Power Girdle', 'Reactor Belt', 'Tundra Girdle', 'Eclipse Girdle'], armour([[2, 3], [5, 8], [11, 16], [20, 28], [30, 42], [44, 61], [63, 88]], null, (t) => ({ stimCap: [2, 4, 6, 8, 10, 12, 14][t] })));
family('boots', { slot: 'boots', w: 2, h: 2, sockets: 0, kind: 'Boots' },
  ['Work Boots', 'Combat Boots', 'Mag Boots', 'Thruster Boots', 'Phase Boots', 'Tundra Treads', 'Eclipse Treads'], armour([[2, 4], [6, 9], [13, 19], [24, 34], [36, 50], [52, 73], [75, 105]], 'might', (t) => ({ move: [0, 4, 8, 12, 15, 18, 21][t] })));

B.implant1 = { id: 'implant1', type: 'implant', tier: 0, name: 'Neural Implant', slot: 'implant', w: 1, h: 1, lvl: 1, reqLvl: 1, req: {}, sockets: 0, kind: 'Implant', jewel: true };
B.module1 = { id: 'module1', type: 'module', tier: 0, name: 'Module', slot: 'module', w: 1, h: 1, lvl: 1, reqLvl: 1, req: {}, sockets: 0, kind: 'Module', jewel: true };
B.chip = { id: 'chip', type: 'chip', tier: 0, name: 'Data Chip', slot: null, w: 1, h: 1, lvl: 1, reqLvl: 1, req: {}, sockets: 0, kind: 'Data Chip' };
B.relic = { id: 'relic', type: 'relic', tier: 0, name: 'Paperwork', slot: null, w: 1, h: 1, lvl: 1, reqLvl: 1, req: {}, sockets: 0, kind: 'Paperwork' };

export const BASES = B;
/** Two pistols at once, for a Marine. They take turns, and speed is how much quicker the pair fires than one on its own. */
export const PAIR = { cls: 'marine', type: 'pistol', speed: 1.2 };
/** And two picks at once, for a Hewer, in the same way. */
export const PICKS = { cls: HEWER, type: 'pick', speed: 1.2 };
/** The rule for holding two of these, or null if nobody can. */
export const pairFor = (type) => [PAIR, PICKS].find((q) => q.type === type) || null;
/** Whether a class cannot use this kind of thing at all: only a Hewer knows what to do with a pick, and a Hewer never carries a gun. Without a class, a pick is not for them. */
export const barred = (cls, type) => (type === PICKS.type ? cls !== PICKS.cls : cls === PICKS.cls && GUN_TYPES.includes(type));
export const WEAPON_TYPES = ['pistol', 'rifle', 'shotgun', 'blade', 'hammer', 'focus', 'tool', 'pick'];
export const GUN_TYPES = ['pistol', 'rifle', 'shotgun'];
export const MELEE_TYPES = ['blade', 'hammer', 'pick'];
export const ARMOUR_TYPES = ['shield', 'relay', 'helm', 'chest', 'gloves', 'belt', 'boots'];
/** How often each type turns up when an item drops. A Hewer finds picks and no guns, everybody else the other way round. */
export const TYPE_WEIGHT = { pistol: 8, rifle: 8, shotgun: 7, blade: 8, hammer: 7, focus: 9, tool: 8, pick: 16, shield: 8, relay: 6, helm: 11, chest: 11, gloves: 10, belt: 9, boots: 10, implant: 4, module: 7 };
export const SLOTS = ['weapon', 'offhand', 'helm', 'chest', 'gloves', 'belt', 'boots', 'implant', 'module1', 'module2'];
export const SLOT_NAME = { weapon: 'Weapon', offhand: 'Off-hand', helm: 'Helmet', chest: 'Armour', gloves: 'Gloves', belt: 'Belt', boots: 'Boots', implant: 'Implant', module1: 'Module', module2: 'Module' };
