// Magic and rare affixes. [name, group, minItemLevel, {stat: [min, max]}, where, weight?, the one class that finds it?]
// An item never takes two affixes from the same group.
import { WEAPON_TYPES, GUN_TYPES, MELEE_TYPES, ARMOUR_TYPES } from './bases.js';
import { HEWER } from './hewer.js';
const W = WEAPON_TYPES, G = GUN_TYPES, M = MELEE_TYPES, A = ARMOUR_TYPES, ARMS = [...G, 'blade', 'hammer'];
const J = ['implant', 'module'];
const CAST = ['focus', 'tool', 'relay', 'helm', 'implant'];
const PIERCE = ['pistol', 'rifle', 'shotgun', 'focus', 'module'];
const ALL = [...W, ...A, ...J];
const mk = (kind) => ([name, group, lvl, stats, types, w = 10, only]) => ({ kind, name, group, lvl, stats, types, w, only, id: `${kind}:${name}` });

export const PREFIXES = [
  ['Honed', 'dmg', 1, { dmgPct: [10, 25] }, W, 14], ['Military', 'dmg', 5, { dmgPct: [26, 45] }, W, 12],
  ['Vicious', 'dmg', 11, { dmgPct: [46, 70] }, W], ['Merciless', 'dmg', 18, { dmgPct: [71, 100] }, W, 7], ['Annihilating', 'dmg', 26, { dmgPct: [101, 140] }, W, 3],
  ['Plated', 'def', 1, { defPct: [15, 30] }, A, 14], ['Reinforced', 'def', 6, { defPct: [31, 55] }, A, 12],
  ['Hardened', 'def', 14, { defPct: [56, 85] }, A], ['Impervious', 'def', 24, { defPct: [86, 130] }, A, 5],
  ['Heated', 'elem', 1, { heat: [2, 5] }, [...W, 'module']], ['Blazing', 'elem', 9, { heat: [7, 15] }, W, 8], ['Solar', 'elem', 20, { heat: [22, 42] }, W, 5],
  ['Chilled', 'elem', 1, { cryo: [2, 4] }, [...W, 'module']], ['Glacial', 'elem', 10, { cryo: [6, 12] }, W, 8], ['Absolute', 'elem', 21, { cryo: [18, 34] }, W, 5],
  ['Charged', 'elem', 1, { volt: [2, 6] }, [...W, 'module']], ['Voltaic', 'elem', 9, { volt: [7, 17] }, W, 8], ['Tempest', 'elem', 20, { volt: [20, 48] }, W, 5],
  ['Septic', 'elem', 3, { toxin: [3, 6] }, W], ['Venomous', 'elem', 12, { toxin: [10, 20] }, W, 7],
  ['Tuned', 'spell', 1, { spell: [6, 12] }, CAST], ['Resonant', 'spell', 8, { spell: [13, 22] }, CAST, 8], ['Harmonic', 'spell', 18, { spell: [23, 38] }, CAST, 5],
  ['Linked', 'minion', 1, { minionDmg: [8, 16] }, ['tool', 'relay', 'implant', 'gloves']], ['Networked', 'minion', 9, { minionDmg: [17, 30], minionLife: [10, 20] }, ['tool', 'relay', 'implant'], 7],
  ["Marine's", 'skills', 5, { skillMarine: [1, 1] }, [...ARMS, 'helm', 'implant'], 4], ["Commander's", 'skills', 17, { skillMarine: [2, 2] }, [...ARMS, 'implant'], 2],
  ["Psion's", 'skills', 5, { skillPsion: [1, 1] }, ['focus', 'helm', 'implant'], 5], ["Oracle's", 'skills', 17, { skillPsion: [2, 2] }, ['focus', 'implant'], 2],
  ["Engineer's", 'skills', 5, { skillEngineer: [1, 1] }, ['tool', 'relay', 'helm', 'implant'], 5], ["Architect's", 'skills', 17, { skillEngineer: [2, 2] }, ['tool', 'relay', 'implant'], 2],
  ["Hewer's", 'skills', 5, { skillMiner: [1, 1] }, ['pick', 'helm', 'implant'], 5, HEWER], ["Overman's", 'skills', 17, { skillMiner: [2, 2] }, ['pick', 'implant'], 2, HEWER],
  ['Insulated', 'res', 4, { resAll: [4, 8] }, ['shield', 'chest', 'implant', 'module'], 7], ['Shielded', 'res', 14, { resAll: [9, 16] }, ['shield', 'chest', 'implant', 'module'], 5], ['Prismatic', 'res', 24, { resAll: [17, 25] }, ['shield', 'implant'], 2],
  ['Capacitive', 'energy', 1, { energy: [6, 14] }, [...J, 'focus', 'tool', 'relay', 'helm', 'belt']], ['Reactor', 'energy', 10, { energy: [18, 36] }, [...J, 'focus', 'tool', 'relay', 'helm'], 7], ['Fusion', 'energy', 21, { energy: [40, 70] }, [...J, 'focus', 'relay'], 4],
  ['Lucky', 'mf', 3, { mf: [6, 14] }, [...J, 'helm', 'boots', 'gloves'], 7], ["Prospector's", 'mf', 13, { mf: [15, 28] }, [...J, 'boots'], 4],
  ['Piercing', 'pierce', 6, { pierce: [15, 30] }, PIERCE, 6], ['Skewering', 'pierce', 17, { pierce: [32, 50] }, PIERCE, 4],
  // The deepest floors: what makes an item from down there better than one of the same base from further up
  ['Cataclysmic', 'dmg', 34, { dmgPct: [141, 180] }, W, 3], ['Final', 'dmg', 47, { dmgPct: [181, 230] }, W, 2], ['Unbreakable', 'def', 34, { defPct: [131, 170] }, A, 4], ['Starforged', 'def', 47, { defPct: [171, 220] }, A, 3],
  ['Coronal', 'elem', 36, { heat: [50, 92] }, W, 4], ['Lightless', 'elem', 37, { cryo: [40, 74] }, W, 4], ['Magnetar', 'elem', 36, { volt: [46, 106] }, W, 4], ['Blighted', 'elem', 24, { toxin: [24, 44] }, W, 5], ['Ruinous', 'elem', 38, { toxin: [50, 90] }, W, 4],
  ['Symphonic', 'spell', 32, { spell: [39, 54] }, CAST, 4], ['Celestial', 'spell', 47, { spell: [55, 72] }, CAST, 3], ['Swarming', 'minion', 22, { minionDmg: [31, 46], minionLife: [20, 34] }, ['tool', 'relay', 'implant'], 5], ['Sovereign', 'minion', 40, { minionDmg: [47, 66], minionLife: [35, 55] }, ['tool', 'relay', 'implant'], 3],
  ["Field Marshal's", 'skills', 42, { skillMarine: [3, 3] }, ARMS, 1], ["Prophet's", 'skills', 42, { skillPsion: [3, 3] }, ['focus'], 1], ["Founder's", 'skills', 42, { skillEngineer: [3, 3] }, ['tool'], 1], ["First Miner's", 'skills', 42, { skillMiner: [3, 3] }, ['pick'], 1, HEWER],
  ['Auroral', 'res', 40, { resAll: [26, 33] }, ['shield', 'chest', 'implant', 'module'], 3], ['Ageless', 'res', 61, { resAll: [34, 41] }, ['shield', 'chest', 'implant', 'module'], 3], ['Stellar', 'energy', 38, { energy: [72, 105] }, [...J, 'focus', 'tool', 'relay', 'helm'], 4],
  // And what only Threat Level Midnight has
  ['World-Ending', 'dmg', 62, { dmgPct: [231, 285] }, W, 2], ['Eternal', 'def', 62, { defPct: [221, 275] }, A, 3], ['Infinite', 'spell', 62, { spell: [73, 92] }, CAST, 3], ['Omnipresent', 'minion', 60, { minionDmg: [67, 88], minionLife: [56, 78] }, ['tool', 'relay', 'implant'], 3],
  ['Hypernova', 'elem', 60, { heat: [95, 160] }, W, 4], ['Sunless', 'elem', 61, { cryo: [76, 128] }, W, 4], ['Quasar', 'elem', 60, { volt: [90, 185] }, W, 4], ['Extinct', 'elem', 61, { toxin: [92, 155] }, W, 4], ['Galactic', 'energy', 59, { energy: [106, 145] }, [...J, 'focus', 'tool', 'relay', 'helm'], 4],
].map(mk('prefix'));

export const SUFFIXES = [
  ['of Might', 'might', 1, { might: [2, 5] }, ALL], ['of the Ox', 'might', 9, { might: [6, 11] }, ALL, 8], ['of the Titan', 'might', 20, { might: [12, 20] }, ALL, 4],
  ['of Reflex', 'reflex', 1, { reflex: [2, 5] }, ALL], ['of the Hawk', 'reflex', 9, { reflex: [6, 11] }, ALL, 8], ['of the Ghost', 'reflex', 20, { reflex: [12, 20] }, ALL, 4],
  ['of Focus', 'focus', 1, { focus: [2, 5] }, ALL], ['of the Savant', 'focus', 9, { focus: [6, 11] }, ALL, 8], ['of the Overmind', 'focus', 20, { focus: [12, 20] }, ALL, 4],
  ['of Health', 'life', 1, { life: [5, 12] }, [...A, ...J], 14], ['of Vigour', 'life', 8, { life: [14, 28] }, [...A, ...J]], ['of the Colossus', 'life', 19, { life: [32, 60] }, [...A, ...J], 6],
  ['of Haste', 'speed', 3, { ias: [8, 14] }, [...W, 'gloves']], ['of Fury', 'speed', 14, { ias: [16, 26] }, [...W, 'gloves'], 6],
  ['of Channelling', 'cast', 3, { fcr: [8, 14] }, ['focus', 'tool', 'relay', ...J]], ['of the Conduit', 'cast', 14, { fcr: [16, 24] }, ['focus', 'tool', 'implant'], 6],
  ['of Pace', 'move', 2, { move: [6, 10] }, ['boots'], 14], ['of Sprinting', 'move', 11, { move: [12, 18] }, ['boots'], 9], ['of the Slipstream', 'move', 22, { move: [20, 28] }, ['boots'], 5],
  ['of Leeching', 'steal', 5, { lifeSteal: [2, 4] }, [...G, ...M, 'module', 'gloves'], 7], ['of the Parasite', 'steal', 16, { lifeSteal: [5, 7] }, [...M, ...G], 4],
  ['of Siphoning', 'esteal', 5, { energySteal: [2, 4] }, [...G, ...M, 'module'], 6],
  ['of Precision', 'crit', 4, { crit: [3, 6] }, [...G, ...M, 'gloves', 'implant'], 8], ['of the Marksman', 'crit', 15, { crit: [7, 11] }, [...G, ...M, 'gloves'], 5], ['of Ruin', 'critd', 12, { critDmg: [20, 45] }, W, 5],
  ['of Heat Shielding', 'rheat', 1, { resHeat: [8, 18] }, [...A, ...J]], ['of the Furnace', 'rheat', 13, { resHeat: [20, 34] }, [...A, ...J], 6],
  ['of Warmth', 'rcryo', 1, { resCryo: [8, 18] }, [...A, ...J]], ['of the Glacier', 'rcryo', 13, { resCryo: [20, 34] }, [...A, ...J], 6],
  ['of Grounding', 'rvolt', 1, { resVolt: [8, 18] }, [...A, ...J]], ['of the Dynamo', 'rvolt', 13, { resVolt: [20, 34] }, [...A, ...J], 6],
  ['of Filtration', 'rtox', 1, { resToxin: [8, 18] }, [...A, ...J]], ['of the Hazmat', 'rtox', 13, { resToxin: [20, 34] }, [...A, ...J], 6],
  ['of Mending', 'regen', 3, { lifeRegen: [1, 2] }, [...A, ...J], 7], ['of Regrowth', 'regen', 15, { lifeRegen: [3, 6] }, ['chest', 'belt', ...J], 5],
  ['of Recharge', 'eregen', 4, { energyRegen: [15, 30] }, ['focus', 'tool', 'relay', 'helm', ...J], 7],
  ['of the Reaper', 'onkill', 6, { lifeOnKill: [2, 5] }, [...W, 'gloves'], 6], ['of Harvest', 'eonkill', 6, { energyOnKill: [1, 3] }, ['focus', 'tool', 'relay'], 6],
  ['of Greed', 'credits', 1, { cf: [15, 40] }, [...J, 'gloves', 'boots', 'belt'], 7], ['of Beacons', 'light', 1, { light: [1, 2] }, ['helm', 'implant'], 6],
  ['of Spikes', 'thorns', 3, { thorns: [3, 8] }, ['shield', 'chest', 'gloves'], 6], ['of Deflection', 'block', 6, { block: [4, 9] }, ['shield'], 8],
  ['of Absorption', 'dr', 8, { dr: [1, 3] }, ['chest', 'shield', 'helm'], 5], ['of Storage', 'stim', 2, { stimCap: [2, 4] }, ['belt'], 10],
  ['of Bedrock', 'might', 34, { might: [21, 30] }, ALL, 3], ['of the World', 'might', 47, { might: [31, 42] }, ALL, 2], ['of the Blur', 'reflex', 34, { reflex: [21, 30] }, ALL, 3], ['of Nowhere', 'reflex', 47, { reflex: [31, 42] }, ALL, 2],
  ['of the Many', 'focus', 34, { focus: [21, 30] }, ALL, 3], ['of the Stars', 'focus', 47, { focus: [31, 42] }, ALL, 2], ['of the Leviathan', 'life', 33, { life: [62, 92] }, [...A, ...J], 5], ['of the Deep', 'life', 46, { life: [94, 135] }, [...A, ...J], 3],
  ['of Frenzy', 'speed', 34, { ias: [28, 36] }, [...W, 'gloves'], 4], ['of the Stream', 'cast', 34, { fcr: [26, 34] }, ['focus', 'tool', 'implant'], 4], ['of the Executioner', 'crit', 36, { crit: [12, 16] }, [...G, ...M, 'gloves'], 3], ['of Oblivion', 'critd', 36, { critDmg: [48, 80] }, [...G, ...M], 4],
  ['of the Corona', 'rheat', 34, { resHeat: [36, 46] }, [...A, ...J], 4], ['of Zero', 'rcryo', 34, { resCryo: [36, 46] }, [...A, ...J], 4], ['of the Storm', 'rvolt', 34, { resVolt: [36, 46] }, [...A, ...J], 4], ['of the Sealed Room', 'rtox', 34, { resToxin: [36, 46] }, [...A, ...J], 4],
  ['of Renewal', 'regen', 34, { lifeRegen: [7, 12] }, ['chest', 'belt', ...J], 4],
  ['of the End', 'might', 62, { might: [43, 56] }, ALL, 2], ['of No Return', 'reflex', 62, { reflex: [43, 56] }, ALL, 2], ['of Everything', 'focus', 62, { focus: [43, 56] }, ALL, 2], ['of the Abyss', 'life', 61, { life: [137, 185] }, [...A, ...J], 3],
  ['of the Singularity', 'speed', 60, { ias: [37, 43] }, [...W, 'gloves'], 3], ['of the Second Sun', 'cast', 60, { fcr: [35, 42] }, ['focus', 'tool', 'implant'], 3], ['of Extinction', 'critd', 60, { critDmg: [81, 115] }, [...G, ...M], 3], ['of the Long Sleep', 'regen', 60, { lifeRegen: [13, 20] }, ['chest', 'belt', ...J], 4],
].map(mk('suffix'));

export const RARE_FIRST = ['Hive', 'Grim', 'Rust', 'Void', 'Carrion', 'Iron', 'Null', 'Ash', 'Bone', 'Cinder', 'Dread', 'Shard', 'Gore', 'Static', 'Black', 'Hollow', 'Plague', 'Raven', 'Storm', 'Wraith'];
export const RARE_LAST = {
  weapon: ['Bite', 'Verdict', 'Whisper', 'Hail', 'Reckoning', 'Fang', 'Spite', 'Roar', 'Edict', 'Sting'],
  offhand: ['Ward', 'Bastion', 'Echo', 'Wall', 'Signal'], helm: ['Gaze', 'Crown', 'Brow', 'Mask', 'Visage'], chest: ['Shell', 'Carapace', 'Hide', 'Cage', 'Shroud'],
  gloves: ['Grasp', 'Claw', 'Clutch', 'Knuckle'], belt: ['Coil', 'Strap', 'Cinch', 'Lash'], boots: ['Tread', 'Stride', 'March', 'Spur'],
  implant: ['Synapse', 'Lobe', 'Thought', 'Dream'], module: ['Loop', 'Core', 'Circuit', 'Knot'],
};
