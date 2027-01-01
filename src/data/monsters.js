import { FLOORS, nth, zoneOf } from './depth.js';

// The swarm. Numbers are for level 1 and grow with monster level (see scale()).
export const scale = (l) => ({ life: TOUGHER * (1.15 + 0.46 * (l - 1) + 0.052 * (l - 1) ** 2), dmg: TOUGHER * (1 + 0.23 * (l - 1) + 0.004 * (l - 1) ** 2), xp: l ** 1.1 });
/** The one dial for the whole game, on every floor and Threat Level: how much more it costs you than the numbers below say. 1.15 is 15% harder. */
export const HARDER = 1;
/** Fights last longer and every hit lands harder, and the two multiply. So monsters, bosses and hazards get the square root of it on each. */
export const TOUGHER = Math.sqrt(HARDER);
const CLIMB = [[0, 1, 3, 5, 7, 9, 11, 13, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27], [0, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42]];
/**
 * Monster level by floor for each Threat Level. All but the first climb evenly, and the upper ones are the second, moved up by LATER. New characters grow fast and then slower, so the first climbs that way too.
 * Checked with npm run bot: heroes should start a Threat Level about nine levels ahead and finish it a few ahead.
 */
export const floorLevel = (floor, tier) => (tier ? CLIMB[Math.min(tier, 2) - 1][Math.min(floor, FLOORS)] + LATER[tier] + (nth(floor) && DEEPER * nth(floor) - 1) : 0);
/** How many levels each floor of Overtime adds. The first adds one less: players still gain a few levels in the Kettle, but the items they find there no longer improve. */
const DEEPER = 2, LATER = [0, 0, 0, 15, 31];
/** Past this level, shortly before Threat Level 3 begins, monsters heal no faster. Players stop growing at some point too, and nothing should out-heal them. */
export const FIT = 33;
/**
 * How much tougher the swarm gets for each extra player on the same floor: life and damage for ordinary monsters, the same for
 * bosses and pack leaders, the chance that a waking monster digs up another, and how many more the boss calls.
 * fewer: from the fourth player on, what each adds to life and to damage, as a share of what the one before added. 1 is in full.
 * Everyone on their feet earns full experience, and everyone gets their own loot, so a group levels at the pace the floors expect.
 */
export const CROWD = { life: 0.8, leader: 1.05, dmg: 0.5, leaderDmg: 0.25, extra: 0.3, adds: 2, mf: 20, fewer: { life: 1, dmg: 0.5 } };
/** How many more players there are than one, when everybody after the third counts for less than the one before: 1 is in full. */
export const heads = (n, less = 1) => { let s = Math.min(n, 3) - 1; for (let i = 4; i <= n; i++) s += less ** (i - 3); return s; };
/** Leaders who shoot fire three at once, in a fan. Close to them all three would land, which made them far worse for whoever fights with a pick than for anybody else. So for `gap` seconds after the first one hits you, the others of that leader do only `rest` of their damage. */
export const FAN = { n: 3, gap: 0.35, rest: 0.25 };
/**
 * The swarm keeps pace with you, in two ways. What a monster is worth does not change. Check changes with npm run bot and npm run team.
 * Your lead: rest is how many levels you may be ahead of a floor, on each Threat Level, before its monsters start to catch up. More on the upper ones, so that whoever goes there early
 * finds them no harder than their level says. dmg, life: the share of every level beyond that which they gain. most: the most levels that ever counts for, so floors you have long outgrown stay easy enough.
 * Your level: gear and skills multiply, so a hero grows faster than levels say. From level `from`, sharp and stout are how much more damage and life monsters have for each level of yours.
 * boss: the share of the extra damage that bosses get, because they hit hard enough already.
 * over: the share of your level that counts in Overtime, which gets harder with every floor as it is.
 * Damage more than life in both, so that fights get more dangerous rather than longer.
 */
export const PACE = { rest: [0, 2, 4, 4, 4], dmg: 1, life: 0.6, most: 10, from: 18, sharp: 0.03, stout: 0.015, boss: 0.5, over: 0.3 };
/** How much more life and damage the monsters of a floor have for heroes of some level. lvl: the level of the floor. over: it is in Overtime. */
export function pace(level, lvl, tier, over = false) {
  const up = Math.max(0, Math.min(PACE.most, level - lvl - PACE.rest[tier])), more = Math.max(0, level - PACE.from) * (over ? PACE.over : 1), a = scale(lvl);
  return { life: (scale(lvl + up * PACE.life).life / a.life) * (1 + more * PACE.stout), dmg: (scale(lvl + up * PACE.dmg).dmg / a.dmg) * (1 + more * PACE.sharp) };
}
/**
 * How machines draw the swarm away from their owner. walker, machine: how far off they look to a monster, next to a player at 1.
 * Under 1 is a decoy. hunters: the share of the swarm that ignores every machine but the walker. Leaders and bosses always do.
 * hurt: how hard hits land on machines. Check changes with npm run bot.
 */
export const LURE = { walker: 2.1, machine: 2, hunters: 0.85, hurt: 1.1 };
/** That share for a monster of this level. Past level 57, where only Midnight goes, machines hold more of them back: nothing else an Engineer has keeps up with how hard they hit there. */
export const hunters = (lvl) => Math.max(0.5, LURE.hunters - 0.025 * Math.max(0, lvl - 57));
export const TIER_NAMES = [null, 'Threat Level 1', 'Threat Level 2', 'Threat Level 3', 'Threat Level Midnight'];

/**
 * Fields that need explaining. swims: how fast it is in water and out of it, as a share of its speed. leap: jumps at you. spawns: what keeps coming out of it.
 * rises: killed in water, it gets up again once. guard: the share of a hit that its shell lets through from the front. turn: how fast it turns round, next to the others.
 * chills: every hit slows you. lurks: until you come close it looks like something else. floats: hangs over the ground.
 * cap: the most of your life that one hit can take. The staff of Head Office, whose numbers are in office.js: staff: sits at a desk in Office Hours, and goes looking for you After Hours.
 * term: let go a while after it wakes. stamps: its hits mark you. fines: its hits take credits. round: never sits down, and only sees what its torch lights up. prints: makes copies of the dead.
 * delegates: hands its hurt to the staff around it. brings: who comes with it. solo: never leads a pack. seat: what it does on the Board.
 * The Deep Seam, whose numbers are in seam.js: shrieks: the first of the flock to see you wakes others. digs: clears fallen roof out of its way. throws: dynamite. charges: runs in a straight line.
 * holds: the roof over it comes down when it dies. burrows: goes under the floor and comes up beside you. drills: the machine that sticks in the rock.
 * The Kettle, whose numbers are in kettle.js: brittle: pressure changes it more than the rest. scalds: leaves a cloud of steam. whistles: each shot adds pressure, and is steam, which no armour stops, so it does about half of what a blow here does. lagged: insulated, until steam gets at it.
 * assembles: blows a whistle that everything hurries to. stokes: runs from furnace to furnace. governs: its plates open only at high pressure.
 */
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
  // The waterworks
  nipper: { name: 'Nipper', look: 'nipper', life: 8, dmg: [2, 4], speed: 3.2, swims: [1.15, 1], r: 0.28, xp: 7, range: 0.75, wind: 0.22, cd: 0.95, pack: [4, 7], w: 10, floors: [5, 8], res: { volt: -20, cryo: 20 }, size: 0.74, color: '#2f7d86', glow: '#7dfff0', blood: '#3fb8b0' },
  drowned: { name: 'Drowned Hand', look: 'drowned', life: 23, dmg: [4, 7], speed: 1.5, swims: [1.1, 1], r: 0.34, xp: 13, range: 0.95, wind: 0.52, cd: 1.35, chills: true, rises: true, pack: [3, 5], w: 9, floors: [5, 8], res: { cryo: 50, volt: -10 }, size: 1.02, color: '#5c7a72', glow: '#9fffe0', blood: '#2f6a62' },
  jolter: { name: 'Jolter', look: 'jelly', life: 16, dmg: [3, 6], el: 'volt', speed: 1.8, swims: [1, 1], floats: true, r: 0.36, xp: 14, range: 6.5, ranged: true, wind: 0.55, cd: 2.1, pack: [2, 3], w: 6, floors: [5, 8], res: { volt: 75, cryo: -20 }, size: 1, color: '#7a8fd0', glow: '#8fd8ff', blood: '#8fb0ff' },
  gulper: { name: 'Gulper', look: 'gulper', life: 27, dmg: [5, 9], speed: 2.5, swims: [1.35, 0.8], r: 0.38, xp: 20, range: 1.05, wind: 0.3, cd: 1.25, leap: true, pack: [1, 3], w: 6, floors: [5, 8], res: { cryo: 30, heat: -20 }, size: 1.1, color: '#34506a', glow: '#ffd76a', blood: '#3a6a8a' },
  shellback: { name: 'Shellback', look: 'shellback', life: 56, dmg: [7, 12], speed: 1.3, swims: [1, 1], r: 0.48, xp: 30, range: 1.3, wind: 0.7, cd: 1.8, guard: 0.35, turn: 0.28, pack: [1, 2], w: 4, floors: [5, 8], res: { phys: 10, volt: -25 }, size: 1.35, color: '#7a5a3c', glow: '#ff9a5c', blood: '#3fb8b0' },
  clutch: { name: 'Clutch', look: 'clutch', life: 36, dmg: [0, 0], speed: 0, r: 0.45, xp: 16, range: 0, wind: 0, cd: 5, spawns: 'nipper', pack: [1, 1], w: 3, floors: [6, 8], res: { heat: -30, volt: -30, phys: 10 }, size: 1.1, color: '#3f8a86', glow: '#7dffe0', blood: '#3fb8b0' },
  angler: { name: 'The Angler', look: 'angler', life: 175, dmg: [9, 15], speed: 2.7, swims: [1.2, 1], r: 0.5, xp: 220, range: 1.4, wind: 0.42, cd: 1.05, leap: true, lurks: true, w: 0, floors: [6, 6], res: { cryo: 30, phys: 10 }, size: 1.55, color: '#3a4f5c', glow: '#ffb45a', blood: '#3a6a8a', unique: true, title: 'Lost and Found', shout: 'Ooh. Shiny.' },
  officer: { name: 'The Safety Officer', look: 'officer', life: 391, dmg: [10, 16], speed: 1.9, swims: [1, 1], r: 0.62, xp: 700, range: 2, wind: 0.62, cd: 1.5, w: 0, floors: [8, 8], res: { phys: 20, volt: 60, cryo: 40, heat: -10 }, size: 2, color: '#a87a2c', glow: '#ffd76a', blood: '#2f6a62', boss: true, title: 'Zero Days Since Last Incident', shout: 'MIND. THE. WET. FLOOR.' },
// Head Office
  temp: { name: 'Temp', look: 'temp', life: 10, dmg: [3, 6], speed: 3.1, r: 0.28, xp: 7, range: 0.75, wind: 0.24, cd: 0.95, staff: true, term: true, pack: [5, 7], w: 10, floors: [9, 12], res: {}, size: 0.88, color: '#8fa3b8', glow: '#fff0b0', blood: '#7c2b2b' },
  clerk: { name: 'Clerk', look: 'clerk', life: 48, dmg: [8, 13], speed: 1.55, r: 0.38, xp: 22, range: 1.05, wind: 0.6, cd: 1.6, staff: true, stamps: true, pack: [1, 3], w: 7, floors: [9, 12], res: { phys: 10, volt: -15 }, size: 1.12, color: '#6f7f5c', glow: '#ff6a5a', blood: '#7c2b2b' },
  auditor: { name: 'Auditor', look: 'auditor', life: 23, dmg: [5, 9], speed: 2.5, r: 0.34, xp: 19, range: 7, ranged: true, wind: 0.5, cd: 2, staff: true, fines: true, pack: [1, 2], w: 6, floors: [9, 12], res: { cryo: 20, heat: -20 }, size: 1, color: '#3a3f4c', glow: '#ff5a5a', blood: '#7c2b2b' },
  security: { name: 'Security', look: 'guard', life: 54, dmg: [8, 14], el: 'volt', speed: 2.3, r: 0.4, xp: 28, range: 1.15, wind: 0.42, cd: 1.3, round: true, pack: [1, 1], w: 3, floors: [9, 12], res: { phys: 15, volt: 30, toxin: -20 }, size: 1.18, color: '#2f4468', glow: '#fff2c0', blood: '#7c2b2b' },
  copier: { name: 'Copier', look: 'copier', life: 44, dmg: [0, 0], speed: 0, r: 0.46, xp: 18, range: 0, wind: 0, cd: 5, prints: true, pack: [1, 1], w: 3, floors: [9, 12], res: { toxin: 80, heat: 20, volt: -30 }, size: 1.15, color: '#b9beb8', glow: '#8dffb0', blood: '#33302a', machine: true },
  manager: { name: 'Middle Manager', look: 'manager', life: 34, dmg: [0, 0], speed: 2.2, r: 0.36, xp: 34, range: 0, wind: 0, cd: 1, staff: true, delegates: true, solo: true, brings: ['temp', 3, 5], pack: [1, 1], w: 3, floors: [10, 12], res: {}, size: 1.05, color: '#8c5a6e', glow: '#ffd0e0', blood: '#7c2b2b' },
  double: { name: 'The Replacement', look: 'double', life: 235, dmg: [11, 17], speed: 2.9, r: 0.36, xp: 280, range: 1.3, wind: 0.42, cd: 1.1, cap: 0.25, w: 0, floors: [10, 10], res: { phys: 15, heat: 15, cryo: 15, volt: 15 }, size: 1.12, color: '#9aa4b0', glow: '#ff5a5a', blood: '#7c2b2b', unique: true, title: 'Has Your Job, and Your Coat', shout: 'Hello. I am you now.' },
  chair: { name: 'The Chair', look: 'chair', life: 270, dmg: [13, 20], speed: 1.9, r: 0.56, xp: 420, range: 1.9, wind: 0.62, cd: 1.5, seat: 'gavel', w: 0, floors: [12, 12], res: { phys: 25, volt: 20, cryo: 20, heat: 20 }, size: 1.8, color: '#4a2f3a', glow: '#ffcf6a', blood: '#7c2b2b', boss: true, title: 'Has the Gavel', shout: 'This meeting will come to ORDER.' },
  treasurer: { name: 'The Treasurer', look: 'treasurer', life: 220, dmg: [10, 17], speed: 1.8, r: 0.52, xp: 380, range: 7.5, ranged: true, wind: 0.55, cd: 1.9, seat: 'shield', w: 0, floors: [12, 12], res: { phys: 20, volt: -10, cryo: 20, heat: 20 }, size: 1.65, color: '#3f5a3a', glow: '#ffe27a', blood: '#7c2b2b', boss: true, title: 'Holds the Purse', shout: 'That is coming out of your pay.' },
  skully: { name: 'Skully', look: 'skully', life: 440, dmg: [17, 24], speed: 2.25, r: 0.4, xp: 380, range: 1.3, wind: 0.5, cd: 1.35, cap: 0.22, w: 0, floors: [9, 11], res: { toxin: 75, cryo: 25, phys: 5, heat: -10 }, size: 1.34, color: '#ff7416', glow: '#ffb640', blood: '#e9e2cc', unique: true, title: 'Head of Compliance. No Body of Compliance', shout: 'WHO let you in without a visitor pass?' },
  secretary: { name: 'The Secretary', look: 'secretary', life: 180, dmg: [9, 15], speed: 2.3, r: 0.46, xp: 360, range: 7, ranged: true, wind: 0.45, cd: 1.6, seat: 'temps', w: 0, floors: [12, 12], res: { volt: 20, cryo: 20, heat: -10 }, size: 1.5, color: '#5a4a72', glow: '#d8b0ff', blood: '#7c2b2b', boss: true, title: 'Takes the Minutes', shout: 'Do you have an appointment?' },
  // The Deep Seam
  canary: { name: 'Canary', look: 'canary', life: 9, dmg: [3, 6], speed: 3.5, r: 0.25, xp: 7, range: 0.75, wind: 0.2, cd: 0.9, floats: true, shrieks: true, pack: [5, 7], w: 9, floors: [13, 16], res: { toxin: -40 }, size: 0.72, color: '#d9b52c', glow: '#fff07a', blood: '#e8cf5a' },
  hewer: { name: 'Collier', look: 'hewer', life: 36, dmg: [6, 11], speed: 1.75, r: 0.36, xp: 18, range: 1.05, wind: 0.48, cd: 1.3, digs: true, pack: [3, 5], w: 10, floors: [13, 16], res: { phys: 5, toxin: 20 }, size: 1.06, color: '#6a5f50', glow: '#8dffb0', blood: '#7c2b2b' },
  shotfirer: { name: 'Shotfirer', look: 'shotfirer', life: 25, dmg: [7, 11], el: 'heat', speed: 2.1, r: 0.34, xp: 22, range: 7, ranged: true, throws: true, wind: 0.6, cd: 2.9, pack: [1, 2], w: 5, floors: [13, 16], res: { heat: 40, cryo: -20 }, size: 1, color: '#8a4a34', glow: '#ff9a4c', blood: '#7c2b2b' },
  birdcage: { name: 'Birdcage', look: 'birdcage', life: 46, dmg: [0, 0], speed: 0, r: 0.42, xp: 18, range: 0, wind: 0, cd: 5, spawns: 'canary', pack: [1, 1], w: 3, floors: [13, 16], res: { toxin: 80, phys: 10, volt: -30 }, size: 1.12, color: '#8c7a4a', glow: '#fff07a', blood: '#33302a', machine: true },
  pony: { name: 'Pit Pony', look: 'pony', life: 52, dmg: [8, 13], speed: 2.5, r: 0.42, xp: 28, range: 1.1, wind: 0.4, cd: 1.4, charges: true, pack: [1, 3], w: 6, floors: [14, 16], res: { cryo: 20, volt: -15 }, size: 1.15, color: '#5a4638', glow: '#ffb45a', blood: '#7c2b2b' },
  timberman: { name: 'Timberman', look: 'timberman', life: 84, dmg: [11, 18], speed: 1.15, r: 0.48, xp: 38, range: 1.35, wind: 0.75, cd: 1.9, holds: true, pack: [1, 1], w: 4, floors: [13, 16], res: { phys: 15, heat: -30, toxin: 30 }, size: 1.42, color: '#7a5a34', glow: '#ffd076', blood: '#6b4a2a' },
  mole: { name: 'The Mole', look: 'mole', life: 255, dmg: [12, 19], speed: 2.7, r: 0.46, xp: 340, range: 1.35, wind: 0.42, cd: 1.1, burrows: true, w: 0, floors: [14, 14], res: { phys: 10, cryo: 20, toxin: 20 }, size: 1.5, color: '#4a4048', glow: '#ff9ab0', blood: '#7c2b2b', unique: true, title: 'Reports Directly to Head Office', shout: 'I KNEW you would come this way. I put it in writing.' },
  contractor: { name: 'The Contractor', look: 'contractor', life: 560, dmg: [14, 22], speed: 1.9, r: 0.66, xp: 1000, range: 2, wind: 0.6, cd: 1.5, guard: 0.3, turn: 0.42, drills: true, w: 0, floors: [16, 16], res: { phys: 20, heat: 30, toxin: 30, volt: -10 }, size: 2.05, color: '#a8792c', glow: '#ffd04a', blood: '#33302a', boss: true, title: 'Paid by the Metre', shout: 'You are standing on MY NEXT METRE.' },
  // The Kettle
  clinker: { name: 'Clinker', look: 'clinker', life: 17, dmg: [4, 8], speed: 2.75, r: 0.3, xp: 10, range: 0.8, wind: 0.26, cd: 1, brittle: true, pack: [4, 6], w: 10, floors: [17, 20], res: { heat: 35, cryo: -30 }, size: 0.8, color: '#3c3634', glow: '#ff7a2c', blood: '#ff8a3c' },
  boilerhand: { name: 'Boilerhand', look: 'boilerhand', life: 46, dmg: [8, 13], speed: 1.7, r: 0.38, xp: 23, range: 1.05, wind: 0.5, cd: 1.35, scalds: true, pack: [2, 4], w: 9, floors: [17, 20], res: { heat: 25, cryo: -15 }, size: 1.12, color: '#7a5648', glow: '#ffd0a0', blood: '#7c2b2b' },
  whistler: { name: 'Whistler', look: 'whistler', life: 29, dmg: [3, 5.5], el: 'heat', speed: 2.1, r: 0.34, xp: 23, range: 7, ranged: true, whistles: true, wind: 0.55, cd: 2.2, pack: [1, 3], w: 6, floors: [17, 20], res: { heat: 25, volt: -20 }, size: 1.02, color: '#b87a3c', glow: '#e8f4f2', blood: '#33302a', machine: true },
  lagger: { name: 'Lagger', look: 'lagger', life: 86, dmg: [12, 18], speed: 1.25, r: 0.5, xp: 42, range: 1.4, wind: 0.75, cd: 1.9, lagged: true, pack: [1, 1], w: 4, floors: [17, 20], res: { heat: 10, cryo: 30, volt: 20 }, size: 1.45, color: '#cfc4a4', glow: '#ff9a5c', blood: '#7c2b2b' },
  warden: { name: 'Fire Warden', look: 'warden', life: 42, dmg: [7, 12], speed: 2.2, r: 0.36, xp: 30, range: 1.05, wind: 0.4, cd: 1.3, assembles: true, solo: true, brings: ['clinker', 3, 4], pack: [1, 1], w: 3, floors: [17, 20], res: { heat: 35 }, size: 1.06, color: '#d8c02c', glow: '#ffe45c', blood: '#7c2b2b' },
  leak: { name: 'Slow Leak', look: 'leak', life: 54, dmg: [0, 0], speed: 0, r: 0.45, xp: 20, range: 0, wind: 0, cd: 5, spawns: 'clinker', pack: [1, 1], w: 3, floors: [18, 20], res: { heat: 50, phys: 10, cryo: -30 }, size: 1.12, color: '#5f8a6c', glow: '#ff9a4c', blood: '#ff8a3c', machine: true },
  stoker: { name: 'The Stoker', look: 'stoker', life: 300, dmg: [13, 20], speed: 2.55, r: 0.48, xp: 420, range: 1.45, wind: 0.42, cd: 1.1, stokes: true, w: 0, floors: [18, 18], res: { heat: 35, phys: 10, cryo: -10 }, size: 1.5, color: '#4a3630', glow: '#ff7a2c', blood: '#7c2b2b', unique: true, title: 'Has Never Once Let It Go Out', shout: 'NOT NOW. Can you not see I am WORKING?' },
  regulator: { name: 'The Regulator', look: 'regulator', life: 520, dmg: [14, 21], speed: 1.8, r: 0.68, xp: 1300, range: 2, wind: 0.62, cd: 1.5, governs: true, w: 0, floors: [20, 20], res: { phys: 10, heat: 45, volt: 10, toxin: 30 }, size: 2.1, color: '#4f7a62', glow: '#7dffb0', blood: '#33302a', boss: true, title: 'Has Read Your File', shout: 'THIS IS FOR YOUR OWN GOOD.' },
};
/** Who is waiting in each boss room, by the name it goes by in saves (see ZONES in depth.js). */
export const PITS = { foreman: ['foreman'], officer: ['officer'], board: ['chair', 'treasurer', 'secretary'], contractor: ['contractor'], regulator: ['regulator'] };
/** Which boss room a boss belongs to. */
export const pitOf = (key) => Object.keys(PITS).find((k) => PITS[k].includes(key));
/** The small biting things of a floor, for whatever calls or breeds them. */
export const small = (floor) => ['skitter', 'nipper', 'temp', 'canary', 'clinker'][zoneOf(floor)] || 'skitter';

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
  mending: { name: 'Mending', desc: 'Heals all the time', color: '#7dff9a', regen: 0.021 },
  hoarder: { name: 'Hoarder', desc: 'Tougher, and carries twice the loot', color: '#ffd76a', life: 1.3, loot: 2 },
  /** Steps through the air to land beside you. */
  phasing: { name: 'Phasing', desc: 'Steps through the air to land beside you', color: '#e07aff' },
  /** Heals with every bite. */
  vampiric: { name: 'Vampiric', desc: 'Heals with every bite', color: '#ff2f5a', leech: 0.05, share: true, near: true },
  /** Everything around it takes far less damage, but it does not protect itself. */
  warding: { name: 'Warding', desc: 'Protects everything near it, but not itself', color: '#ffe9b0', aura: 4.5, guard: 0.45 },
  /** Its pack moves and bites faster while it lives. */
  rallying: { name: 'Rallying', desc: 'Its pack is faster while it lives', color: '#ffb000', aura: 5.5, haste: 1.3 },
  /** Standing close to it chills you. */
  chilling: { name: 'Chilling', desc: 'Slows you when you stand close', color: '#5fa8ff', aura: 2.6, res: { cryo: 50 } },
  /** Leaves burning ground behind it. */
  scorching: { name: 'Scorching', desc: 'Leaves burning ground behind it', color: '#ff6a2c', res: { heat: 75 } },
  /** Bursts into the small biting things of its floor when it dies. */
  brooding: { name: 'Brooding', desc: 'Bursts into small biting things when it dies', color: '#9bdf3a' },
};
/** Whether a kind of monster can have an affix. */
export const suits = (id, d) => !(ELITE_MODS[id].near && (d.ranged || d.bursts)) && !(ELITE_MODS[id].plate && d.res.phys > 0);
/** Kinds with more life than this heal a smaller share of it, so none of them outpaces the damage it takes. */
export const HEARTY = 22;
/** The most of any one kind of damage that affixes can make a monster shrug off. */
export const WALL = 75;
export const ELITE_FIRST = ['Gnash', 'Rust', 'Marrow', 'Skull', 'Grist', 'Vile', 'Scab', 'Shale', 'Bile', 'Slag', 'Sump', 'Tar'];
export const ELITE_LAST = ['maw', 'claw', 'hook', 'jaw', 'spine', 'gut', 'tooth', 'husk', 'eater', 'digger', 'lung', 'fist'];
