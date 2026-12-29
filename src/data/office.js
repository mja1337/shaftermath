// Head Office runs to a timetable. Times are in seconds.
/**
 * open: how long Office Hours last. The lights are on, and staff at their desks leave you alone unless you come close, make a noise or hit one.
 * shut: how long After Hours lasts. It is dark, the shutters are up, and staff go looking for you.
 * bell: the warning before either ends. first: how far into Office Hours a floor is when you find it, so the first bell is not long coming.
 */
export const HOURS = { open: 40, shut: 25, bell: 3, first: 12 };
export const CYCLE = HOURS.open + HOURS.shut;
/** After Hours, staff walk and hit this much faster, and this far from anyone they come straight for them. near: within this they are just up and about. */
export const NIGHT = { haste: 1.2, reach: 10, near: 22 };
/** How far off you are seen under a strip light. It makes no difference whether your lamp is on. */
export const STRIP = { reach: 6.6, seen: 10.5 };
/** What a shutter does to anything it comes down on, and the shredders in the floor: see traps.js. slam: for a level-1 player and monster. */
export const SHUTTER = { hit: 12, foe: 16 };
/** A Clerk's stamp. For this long, everything this near knows where you are. */
export const STAMP = { time: 5, reach: 9 };
/** Security's torch: how far it reaches, and half of how wide it is. */
export const TORCH = { reach: 7.5, half: 0.36, feel: 1.8 };
/** How long a Temp has from the moment it wakes. */
export const TERM = 15;
/** An Auditor's fine for each hit at level 1, growing with its level, and the most of your credits one hit can take. It leaves after this many shots. */
export const AUDIT = { fine: 6, most: 0.04, shots: 6 };
/** A Middle Manager hands what hurts it to this many staff within reach. */
export const DELEGATE = { reach: 6.5, most: 3 };
/** The Copier: how near something has to die for it to have a go at it, how often it prints, the most copies at once, and how they compare. */
export const COPY = { reach: 8, gap: 4, most: 3, life: 0.6, dmg: 0.8 };
/** The Board votes this often, and reads the motion out this long before it applies. last: how long it stays in force. idle: under No Standing Still, how long you can, and how much of your life each reminder takes. */
export const VOTE = { every: 20, notice: 3, last: 8, idle: 1, hurt: 0.07 };
/** What the Board can vote for. say: read out before it starts. tip: what it means for you, while it lasts. */
export const MOTIONS = {
  dark: { name: 'Lights Out', say: 'To save electricity', tip: 'It is dark, so watch your step', color: '#8fb0ff' },
  still: { name: 'No Standing Still', say: 'Everybody look busy', tip: 'Keep moving or it hurts', color: '#ffb45a' },
  level: { name: 'Restructure', say: 'Their life is about to be shared out evenly', tip: 'The Board shares its life out evenly', color: '#c98bff' },
};
/** What each member of the Board can do, and how long between. When one dies, the others can do it as well. temps: the most at once. guard: the share of a hit that a shield lets through. */
export const POWERS = { gavel: { gap: 4.6, reach: 3.3, far: 2.1 }, shield: { gap: 9, time: 4.5, guard: 0.3 }, temps: { gap: 12, most: 8 } };
/**
 * What the Replacement does with each of your skills: [the kind of thing it is, damage type, colour].
 * There are eight kinds, and they work the same for everyone: see doubleAI in game/staff.js.
 */
export const TRICKS = {
  burst: ['volley', 'phys', '#ffd070'], grenade: ['bomb', 'heat', '#ff8a3c'], rail: ['beam', 'phys', '#a8d8ff'], strike: ['dash', 'phys', '#ffd27a'], charge: ['dash', 'heat', '#ff8a3c'], slam: ['slam', 'phys', '#ffcf8a'], stims: ['haste', '', '#7dff9a'], rally: ['haste', '', '#ffb347'],
  ember: ['volley', 'heat', '#ff8a3c'], immolate: ['bomb', 'heat', '#ff8a3c'], flare: ['bomb', 'heat', '#ff8a3c'], shard: ['volley', 'cryo', '#9be4ff'], nova: ['slam', 'cryo', '#9be4ff'], barrier: ['shield', '', '#c8f2ff'], spark: ['spray', 'volt', '#c9a2ff'], blink: ['blink', '', '#c9a2ff'], chain: ['beam', 'volt', '#cbb0ff'],
  drone: ['spray', 'phys', '#9dffe0'], walker: ['bomb', 'heat', '#d8a24a'], turret: ['volley', 'phys', '#9dffe0'], flamer: ['volley', 'heat', '#ff8a3c'], pylon: ['slam', 'volt', '#cbb0ff'], mine: ['bomb', 'phys', '#ffd9a0'], gas: ['bomb', 'toxin', '#9be564'], overclock: ['haste', '', '#ffb347'],
  twincut: ['dash', 'phys', '#d3e27c'], hookline: ['beam', 'phys', '#cfd6c0'], breakthrough: ['slam', 'phys', '#ffe0a0'], brace: ['shield', '', '#d3e27c'], doubleshift: ['haste', '', '#d3e27c'], scatter: ['spray', 'phys', '#b8a888'], shoulder: ['dash', 'phys', '#b8a888'], bringdown: ['bomb', 'phys', '#cdb99a'],
};
/** What it does if you have not learned enough to copy, by weapon. */
export const SPARE_TRICKS = { blade: ['strike', 'charge'], hammer: ['strike', 'slam'], pick: ['twincut', 'breakthrough'], fist: ['strike', 'slam'], focus: ['ember', 'nova'], tool: ['turret', 'mine'], pistol: ['burst', 'grenade'], rifle: ['burst', 'grenade'], shotgun: ['burst', 'grenade'] };
/** What goes dark when somebody pulls the fuse. Fire, gas, and whatever grows down here does not care. */
/** Ground that hurts and needs the mains to do it. With the power off it is only a cable, or a hole with paper in it. */
export const MAINS = ['live', 'shredder'];
export const ELECTRIC = new Set(['lamp', 'console', 'lift', 'drillrig', 'bench', 'fabricator', 'sealed', 'vending', 'stall', 'neon', 'conduit', 'up', 'down', 'notice', 'aidbox', 'maskbox', 'mirror', 'placard', 'board', 'turbine', 'gauge', 'clockdesk', 'maptable', 'strip']);
