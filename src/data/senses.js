// Light and noise: how the swarm finds you, and how loud everything is. Distances are in tiles.

/** How far off a sleeping monster notices you. With your lamp on, that grows with how far it shines. */
export const NOTICE = {
  lamp: 3, perLight: 0.77, // an ordinary lamp (6.5) gives you away at 8
  dark: 3, // lamp off, and nothing else lighting you up
  glow: 6.5, // lamp off, but standing in the light of something else
  boss: 1.12, searching: 1.5, // these look harder
  roused: 1.6, // a noise makes everything that could see you look up, and from this much further off than usual
  friends: 5.5, // how near others have to be to come along when one of them sees you
  desk: 2.6, // staff at their desks in Office Hours, who have work to do. They have to be able to see you too
  lure: 2.1, // something that lies in wait lets you come this close, lamp or no lamp
};
/** What your lamp still shows when it is out: enough to find your feet. */
export const DIM = 2.2;
/** Things in the mine that light you up, and how close you have to stand. */
export const GLOW = { lamp: 3, crystal: 2.2, lode: 1.6, glowsac: 2.2, bulb: 2.2, console: 1.6, vending: 1.8, firedrum: 2.4, neon: 2, heater: 3 };
/** Extra damage for the first hit on something that has not noticed you. */
export const AMBUSH = 1.5;

/** Rock between you and a noise takes away this much of its reach. */
export const MUFFLE = 0.55;
/** The loudest thing there is. */
export const LOUDEST = 14;
/** How far a weapon is heard. */
export const WEAPON_NOISE = { pistol: 7, rifle: 8.5, shotgun: 10, focus: 5, tool: 4, pick: 3.5, blade: 2.5, hammer: 4.5, fist: 2 };
/** Skills with a noise of their own. The others are as loud as the weapon in your hand if they use it, and silent if not. */
export const SKILL_NOISE = {
  rail: 11, charge: 5, slam: 9, rally: 11, grenade: 2,
  ember: 5.5, immolate: 5.5, flare: 5, shard: 4.5, nova: 5, spark: 5, chain: 6, blink: 2,
  hookline: 4, brace: 2, breakthrough: 7, doubleshift: 2, scatter: 4, shoulder: 6, bringdown: 3, // the roof itself is heard further
  drone: 3, turret: 3, flamer: 3, pylon: 3, walker: 5, gas: 4, overclock: 2,
};
export const MACHINE_NOISE = { drone: 4.5, turret: 5.5, flamer: 4.5, pylon: 4.5 };
/** Scenery coming apart. A fuel barrel is as loud as its blast. */
export const BREAK_NOISE = { crack: 13, crate: 3.5, lamp: 3.5, crystal: 5, console: 6, cart: 7, rock: 6, spine: 5, glowsac: 3, bulb: 3, coral: 5, pipe: 7, valve: 7, locker: 6, strip: 3.5, shutter: 12, desk: 5, partition: 4, cabinet: 6.5, plant: 3, cooler: 5, vending: 8, sofa: 3.5, table: 6, stall: 5, wagon: 9, conduit: 8, skip: 8, tyres: 3, firedrum: 6, neon: 4, heap: 6, timber: 6, lode: 6, main: 8, manger: 4, sandbag: 3.5, heater: 6, extinguisher: 7 };
/** A blast of this radius. */
export const blastNoise = (r) => Math.min(LOUDEST, 7 + r * 1.6);
