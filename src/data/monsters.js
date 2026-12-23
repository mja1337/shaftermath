import { FLOORS, nth } from './depth.js';

// The swarm. Numbers are for level 1 and grow with monster level (see scale()).
export const scale = (l) => ({ life: 1.15 + 0.46 * (l - 1) + 0.052 * (l - 1) ** 2, dmg: 1 + 0.23 * (l - 1) + 0.004 * (l - 1) ** 2, xp: l ** 1.1 });
/** Monster level by floor for each Threat Level. */
export const floorLevel = (floor, tier) => [0, 1, 3, 5, 7][Math.min(floor, FLOORS)] + [0, 0, 10, 21][tier] + DEEPER * nth(floor);
/** How many levels each floor of Overtime adds. */
const DEEPER = 2;
/** Past this level, the last one in the mine itself, monsters heal no faster. Players stop growing at some point too, and nothing should out-heal them. */
export const FIT = 29;
/**
 * How much tougher the swarm gets for each extra player on the same floor: life and damage for ordinary monsters, the same for
 * bosses and pack leaders, the chance that a waking monster digs up another, and how many more the boss calls.
 * Everyone earns full experience and their own loot, so a group levels at the pace the floors expect.
 */
export const CROWD = { max: 4, life: 0.8, leader: 1.05, dmg: 0.5, leaderDmg: 0.25, extra: 0.3, adds: 2, mf: 20 };
/**
 * How machines draw the swarm away from their owner. walker, machine: how far off they look to a monster, next to a player at 1.
 * Under 1 is a decoy. hunters: the share of the swarm that ignores every machine but the walker. Leaders and bosses always do.
 * hurt: how hard hits land on machines. Check changes with npm run bot.
 */
export const LURE = { walker: 2.1, machine: 2, hunters: 0.85, hurt: 1.1 };
export const TIER_NAMES = [null, 'Threat Level 1', 'Threat Level 2', 'Threat Level Midnight'];

export const MONSTERS = {
  skitter: { name: 'Skitter', look: 'bug', life: 7, dmg: [1, 3], speed: 3.3, r: 0.28, xp: 6, range: 0.75, wind: 0.22, cd: 0.9, pack: [4, 7], w: 10, floors: [1, 4], res: { heat: -20 }, size: 0.72, color: '#7a4b3a', glow: '#ffb054', blood: '#9bbf3a' },
  miner: { name: 'Infested Miner', look: 'husk', life: 18, dmg: [3, 6], speed: 1.55, r: 0.34, xp: 10, range: 0.95, wind: 0.5, cd: 1.3, pack: [3, 5], w: 10, floors: [1, 4], res: { toxin: 30 }, size: 1, color: '#6b6a55', glow: '#ff5c4a', blood: '#7c2b2b' },
  spitter: { name: 'Spitter', look: 'spitter', life: 13, dmg: [2, 5], el: 'toxin', speed: 1.9, r: 0.34, xp: 12, range: 7, ranged: true, wind: 0.45, cd: 2, pack: [2, 3], w: 6, floors: [1, 4], res: { toxin: 60 }, size: 0.95, color: '#4f6b3a', glow: '#b8ff5c', blood: '#9bbf3a' },
  bloater: { name: 'Bloater', look: 'bloater', life: 22, dmg: [6, 10], el: 'toxin', speed: 1.75, r: 0.42, xp: 13, range: 1, wind: 0.55, cd: 9, bursts: true, pack: [1, 3], w: 4, floors: [1, 4], res: { toxin: 75, heat: -30 }, size: 1.1, color: '#7d7a3c', glow: '#d8ff6a', blood: '#b8d040' },
  loader: { name: 'Rogue Loader', look: 'loader', life: 50, dmg: [6, 11], speed: 1.3, r: 0.45, xp: 26, range: 1.25, wind: 0.7, cd: 1.8, pack: [1, 2], w: 4, floors: [1, 4], res: { phys: 20, heat: 25, toxin: 80, volt: -30 }, size: 1.3, color: '#a8842f', glow: '#ff3b30', blood: '#33302a', machine: true },
  stalker: { name: 'Stalker', look: 'stalker', life: 21, dmg: [4, 7], speed: 3, r: 0.36, xp: 18, range: 1, wind: 0.28, cd: 1.1, leap: true, pack: [1, 3], w: 6, floors: [2, 4], res: { cryo: -20, volt: 20 }, size: 1.05, color: '#4a3d5c', glow: '#ff66c4', blood: '#7a3a8a' },
  sac: { name: 'Brood Sac', look: 'sac', life: 32, dmg: [0, 0], speed: 0, r: 0.45, xp: 15, range: 0, wind: 0, cd: 5, spawns: 'skitter', pack: [1, 1], w: 3, floors: [2, 4], res: { heat: -40, phys: 10 }, size: 1.1, color: '#8a4a4a', glow: '#ff8a5c', blood: '#9bbf3a' },
  cutter: { name: 'The Cutter', look: 'cutter', life: 150, dmg: [8, 14], speed: 2.9, r: 0.46, xp: 160, range: 1.35, wind: 0.42, cd: 1, w: 0, floors: [2, 2], res: { phys: 15 }, size: 1.5, color: '#8c3b32', glow: '#ffdd55', blood: '#7c2b2b', unique: true, title: 'Night Shift Butcher', shout: 'Ahh. New stock.' },
  foreman: { name: 'The Foreman', look: 'foreman', life: 250, dmg: [9, 15], speed: 2.1, r: 0.62, xp: 500, range: 1.9, wind: 0.6, cd: 1.5, w: 0, floors: [4, 4], res: { phys: 20, toxin: 40, volt: -10 }, size: 1.95, color: '#6e5a2a', glow: '#ff4a2a', blood: '#7c2b2b', boss: true, title: 'Still On Schedule', shout: 'BACK TO WORK.' },
};

/**
 * Affixes for champions and pack leaders. color marks them in the game. share: a leader's whole pack has it. aura: how far it reaches.
 * near: only for monsters that bite. plate: not for those already armoured, or a healing Loader could never be worn down. desc: for the notice board in town.
 */
export const ELITE_MODS = {
  swift: { name: 'Swift', desc: 'Moves and attacks much faster', color: '#ffe97a', speed: 1.4, cd: 0.65, share: true },
  brutal: { name: 'Brutal', desc: 'Hits far harder', color: '#ff5a4a', dmg: 1.6 },
  armoured: { name: 'Armoured', desc: 'Shrugs off almost half of physical damage', color: '#b8c4d0', res: { phys: 45 }, share: true, plate: true },
  molten: { name: 'Molten', desc: 'Burns you with every hit, and blows up when it dies', color: '#ff8a3c', add: 'heat', res: { heat: 75 }, onDeath: 'blast' },
  frozen: { name: 'Frozen', desc: 'Adds cryo to every hit, and throws ice when it dies', color: '#9be4ff', add: 'cryo', res: { cryo: 75 }, onDeath: 'nova' },
  charged: { name: 'Charged', desc: 'Adds volt to every hit, and throws sparks when it is hurt', color: '#c9a2ff', add: 'volt', res: { volt: 75 }, onHurt: 'sparks' },
  mending: { name: 'Mending', desc: 'Heals all the time', color: '#7dff9a', regen: 0.03 },
  hoarder: { name: 'Hoarder', desc: 'Tougher, and carries twice the loot', color: '#ffd76a', life: 1.3, loot: 2 },
  /** Steps through the air to land beside you. */
  phasing: { name: 'Phasing', desc: 'Steps through the air to land beside you', color: '#e07aff' },
  /** Heals with every bite. */
  vampiric: { name: 'Vampiric', desc: 'Heals with every bite', color: '#ff2f5a', leech: 0.07, share: true, near: true },
  /** Everything around it takes far less damage, but it does not protect itself. */
  warding: { name: 'Warding', desc: 'Protects everything near it, but not itself', color: '#ffe9b0', aura: 4.5, guard: 0.45 },
  /** Its pack moves and bites faster while it lives. */
  rallying: { name: 'Rallying', desc: 'Its pack is faster while it lives', color: '#ffb000', aura: 5.5, haste: 1.3 },
  /** Standing close to it chills you. */
  chilling: { name: 'Chilling', desc: 'Slows you when you stand close', color: '#5fa8ff', aura: 2.6, res: { cryo: 50 } },
  /** Leaves burning ground behind it. */
  scorching: { name: 'Scorching', desc: 'Leaves burning ground behind it', color: '#ff6a2c', res: { heat: 75 } },
  /** Bursts into skitters when it dies. */
  brooding: { name: 'Brooding', desc: 'Bursts into skitters when it dies', color: '#9bdf3a' },
};
/** Whether a kind of monster can have an affix. */
export const suits = (id, d) => !(ELITE_MODS[id].near && (d.ranged || d.bursts)) && !(ELITE_MODS[id].plate && d.res.phys > 0);
/** Kinds with more life than this heal a smaller share of it, so none of them outpaces the damage it takes. */
export const HEARTY = 22;
/** The most of any one kind of damage that affixes can make a monster shrug off. */
export const WALL = 75;
export const ELITE_FIRST = ['Gnash', 'Rust', 'Marrow', 'Skull', 'Grist', 'Vile', 'Scab', 'Shale', 'Bile', 'Slag', 'Sump', 'Tar'];
export const ELITE_LAST = ['maw', 'claw', 'hook', 'jaw', 'spine', 'gut', 'tooth', 'husk', 'eater', 'digger', 'lung', 'fist'];
