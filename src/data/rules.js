// Special rules a whole shift can carry, such as a blackout. Contracts (contracts.js) come with one or two of them.
// The mine's seed and its rules travel together, in the save and in co-op. To add one, add an entry here.
// Numbers multiply, apart from find, cash and chests, which add.
//   light: how far you see    speed, life, dmg: the monsters'    packs: how many    elites: how many are led by someone with a name
//   hazards: how many    noise: how far it carries    xp: what kills are worth
//   find, cash: % more Rare Tech and credits found    chests: extra supply chests on each floor

/** What each kind of effect is when no rule touches it. */
export const PLAIN = { light: 1, speed: 1, life: 1, dmg: 1, packs: 1, elites: 1, hazards: 1, noise: 1, xp: 1, find: 0, cash: 0, chests: 0 };
/** Each makes the shift harder in one way and better in another. */
export const RULES = {
  blackout: { name: 'Blackout', desc: 'Your lamp reaches a third less far, and gives you away less. Rare finds are likelier.', color: '#8fb4ff', light: 0.65, find: 40 },
  rush: { name: 'Rush Order', desc: 'Everything down there moves faster. Kills teach you more.', color: '#ffd76a', speed: 1.18, xp: 1.3 },
  inspection: { name: 'Failed Inspection', desc: 'Twice the hazards. More credits lying about.', color: '#ff9a4c', hazards: 2, cash: 60 },
  double: { name: 'Double Shift', desc: 'Far more of them, but each one is weaker.', color: '#ff7a6a', packs: 1.6, life: 0.75, dmg: 0.85 },
  sleepers: { name: 'Light Sleepers', desc: 'Noise carries half as far again. More supply chests.', color: '#7de0c0', noise: 1.5, chests: 2 },
  visit: { name: 'Management Visit', desc: 'Twice as many named leaders, and leaders carry the best gear.', color: '#d9a0ff', elites: 3 },
};
/** Only rules this version knows, each once, and three at most. Saves and other players' games are both read through this. */
export const knownRules = (list) => (Array.isArray(list) ? [...new Set(list)].filter((k) => typeof k === 'string' && Object.hasOwn(RULES, k)).slice(0, 3) : []);
/** All of a shift's rules added up, with every effect filled in. */
export function ruleSum(list) {
  const sum = { ...PLAIN };
  for (const id of knownRules(list)) for (const k in PLAIN) { const v = RULES[id][k]; if (v !== undefined) sum[k] = PLAIN[k] ? sum[k] * v : sum[k] + v; }
  return sum;
}
export const ruleNames = (list) => knownRules(list).map((id) => RULES[id].name);
