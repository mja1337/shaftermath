// Every stat an item, passive or buff can carry, and how it reads in a tooltip.
const plus = (label) => (v) => `+${v} ${label}`;
const pct = (label) => (v) => `+${v}% ${label}`;

export const STATS = {
  might: plus('Might'), reflex: plus('Reflex'), vitality: plus('Vitality'), focus: plus('Focus'),
  attrs: plus('to All Attributes'),
  life: plus('Life'), energy: plus('Energy'), lifePct: pct('Maximum Life'), energyPct: pct('Maximum Energy'),
  armour: plus('Armour'), armourPct: pct('Armour'), defPct: pct('Enhanced Armour'), block: pct('Chance to Block'),
  dmgPct: pct('Enhanced Damage'), allDmg: pct('Damage'), dmgMin: plus('Minimum Damage'), dmgMax: plus('Maximum Damage'),
  heat: plus('Heat Damage'), cryo: plus('Cryo Damage'), volt: plus('Volt Damage'), toxin: plus('Toxin Damage'),
  ias: pct('Attack Speed'), fcr: pct('Cast Speed'), move: pct('Movement Speed'),
  crit: pct('Critical Chance'), critDmg: pct('Critical Damage'),
  spell: pct('Skill Damage'), minionDmg: pct('Drone and Turret Damage'), minionLife: pct('Drone and Turret Life'), minionRegen: (v) => `Machines Repair ${v}% of their Life per Second`,
  lifeSteal: (v) => `${v}% Life Stolen per Hit`, energySteal: (v) => `${v}% Energy Stolen per Hit`,
  lifeRegen: (v) => `Regenerate ${v} Life per Second`, energyRegen: pct('Energy Regeneration'),
  lifeOnKill: plus('Life after each Kill'), energyOnKill: plus('Energy after each Kill'),
  resHeat: pct('Heat Resistance'), resCryo: pct('Cryo Resistance'), resVolt: pct('Volt Resistance'), resToxin: pct('Toxin Resistance'),
  resAll: pct('All Resistances'), dr: (v) => `Damage Taken Reduced by ${v}`, guard: (v) => `${v}% Less Damage Taken`, thorns: (v) => `Attackers Take ${v} Damage`,
  skillAll: plus('to All Skills'), skillMarine: plus('to Marine Skills'), skillPsion: plus('to Psion Skills'), skillEngineer: plus('to Engineer Skills'), skillMiner: plus('to Hewer Skills'),
  mf: pct('Better Chance of Rare Tech'), cf: pct('Credits from Kills'), light: plus('Light Radius'), stimCap: plus('Stim and Cell Capacity'),
  pierce: (v) => `${v}% Chance for Shots to Pierce`,
  wade: () => 'Water Neither Slows You nor Gives You Away', night: pct('Damage in the Dark and After Hours'), sockets: (v) => `Socketed (${v})`,
};

export const PROC_TEXT = {
  frostNova: 'release a Frost Nova', arc: 'chain Lightning', blast: 'cause an Explosion', cloud: 'vent a Toxic Cloud', heal: 'heal 15% of your Life', rage: 'enter a Combat High', shards: 'throw out Broken Glass', hold: 'hold it still for a second', daze: 'knock out everything near you', pocket: 'shake Credits loose',
};

export const fmtStat = (k, v) => (STATS[k] ? STATS[k](v) : `${k} ${v}`);
const PROC_ON = { hit: 'on hit', kill: 'on kill', struck: 'when hit', crit: 'on a critical hit' };
export const fmtProc = (p) => `${p.chance}% chance ${PROC_ON[p.on]} to ${PROC_TEXT[p.fx]}`;
export const ELEMENTS = ['phys', 'heat', 'cryo', 'volt', 'toxin'];
export const ELEMENT_COLOR = { phys: '#e8e2d0', heat: '#ff8a3c', cryo: '#7fd8ff', volt: '#c9a2ff', toxin: '#9be564' };

export const addStats = (into, from) => {
  for (const k in from) into[k] = (into[k] || 0) + from[k];
  return into;
};
