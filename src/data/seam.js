// The Deep Seam: the real mine, under Head Office. Its rule is what you bring down. Times are in seconds, distances in tiles.
/**
 * Pit props hold up patches of bad roof. Break one and the roof over it falls.
 * reach: how wide the smallest patch is, and how much wider the largest. warn: how long it creaks first. hit: to you, foe: to a monster, both at level 1.
 * boss: the share of that a boss takes. stun: how long it knocks a monster flat. heard: how far off a fall is noticed.
 */
export const ROOF = { reach: 1.9, more: 0.6, warn: 1.35, hit: 12, foe: 23, boss: 1, stun: 1, heard: 11 };
/** How wide the patch over a prop is. */
export const span = (o) => ROOF.reach + ROOF.more * (o.seed ?? 0.5);
/** What comes down blocks the way for this long, and then slumps into stones you can walk over. gap: how close to anybody a stone will land, and loot: to anything lying there. most: the most at once from one fall. */
export const PILE = { time: 12, gap: 0.85, loot: 0.8, most: 14 };
/** A Collier clears stones this many times faster than waiting does, from this close, and comes to them from this far off when they are in its way. */
export const DIG = { rate: 7, near: 1.35, far: 7 };
/** How far the first Canary to see you can be heard. */
export const SHRIEK = 8.5;
/** A Shotfirer's dynamite. fuse: from when it lands. r: how wide. foe: to a level-1 monster, whoever it works for. color: how a stick in the air is told from anything else. */
export const STICK = { fuse: 1.05, r: 1.75, foe: 11, color: '#d0483a' };
/** A Pit Pony's charge. aim: how long it paws the ground. far, close: from how far off it will try. time: how long it runs. daze: how long it sees stars if it meets a wall or a prop. */
export const CHARGE = { aim: 0.7, speed: 10.5, time: 0.95, far: 8.5, close: 2.4, gap: 3.6, daze: 1.5, hit: 1.5 };
/** How wide the patch is that a Timberman holds up. */
export const HOLDS_UP = 2.3;
/** The Mole. speed: under the floor. up: how long it stays out. least, most: how long it stays under. warn: before it comes up. r: how wide it comes up. tell: how far it can be heard telling on you. flushed: how long it lies there if the roof falls on it down there. */
export const MOLE = { speed: 5.4, up: 5.5, least: 1.1, most: 4, warn: 0.7, r: 1.45, tell: 13, flushed: 2.6 };
/** The Contractor and its drill. stuck: how long it is wedged in the rock. jam: how long a fall stops it. props: how many its crew puts back. */
export const DRILL = { aim: 0.95, speed: 12.5, time: 1.25, stuck: 3.2, jam: 1.6, hit: 1.45, slam: 3.2, props: 4 };
/** What a piece of scenery is drawn as. Once the Contractor is dead there is no door on floor 16, only the hole the drill was cutting. */
export const guise = (o, G) => ((o.type === 'sealed' || o.type === 'down') && G.level.floor === 16 && G.run?.cleared?.contractor ? 'breach' : o.type);
