// The Kettle, floors 17 to 20: what every green pipe in the mine leads to. Its rule is pressure, one number for the whole floor, from 0 to 100. Times are in seconds, distances in tiles.
/** Floor looks in this zone. Steam comes up through the grating and nowhere else, so the floor itself says where you are safe. */
export const GRATE = 7, ENAMEL = 17, REFUGE = 18, COPPER = 19;
/**
 * start: where a floor begins. rise: how much it climbs each second by itself. kill, leader, smash, shot, blast: what a death, the death of a leader, a broken thing, a Whistler's shot and a barrel add.
 * Under low it is quiet, from high on it is not, and at 100 the whistle goes. warn: how long it blows before the steam comes. blow: how long the steam lasts. after: what is left when it is over.
 * every: seconds between scalds. hit: to you, foe: to a monster, both at level 1. walk: the furthest any grating is from solid floor, in steps. boss: how much faster it climbs while the Regulator is awake. fall: how much faster than that rise it goes away once it is dead.
 */
export const PRESSURE = { start: 28, rise: 0.36, kill: 1.3, leader: 4, smash: 0.7, shot: 0.8, blast: 4, low: 35, high: 68, warn: 4, blow: 4.5, after: 24, every: 0.5, hit: 3.8, foe: 6, walk: 8, boss: 6, fall: 60 };
/** What working at high pressure pays: % more Rare Tech and credits, and how many times as much falls. */
export const RICH = { find: 70, cash: 40, more: 1.5 };
/** How fast monsters are, and how much of a hit gets through, when pressure is low and when it is high. */
export const HEAT = { low: { pace: 0.86, takes: 0.85 }, high: { pace: 1.16, takes: 1 } };
/** Clinker is brittle rock: hard and slow while it is cool, soft and quick when it is hot. */
export const CLINKER = { low: { pace: 0.72, takes: 0.6 }, high: { pace: 1.3, takes: 1.35 } };
/** A relief valve. vents: how much pressure it lets out. cool: before it can be turned again. reach: how far along the hall the steam goes, both ways. near: how close to the valve it starts. hit, foe: each second, at level 1. */
export const VALVE = { vents: 30, cool: 18, reach: 9, near: 1.7, r: 0.95, time: 1.5, hit: 2.2, foe: 17 };
/** The cloud a Boilerhand leaves. */
export const SCALD = { r: 1.7, time: 1.3, hit: 9, foe: 10 };
/** Lagging lets this share of a hit through. It comes off in steam, or once its owner has lost this much life. */
export const LAGGING = { takes: 0.55, off: 0.5 };
/** A Fire Warden. aim: how long it breathes in. reach: how far off it is heard. haste: how long they hurry. gap: before the next one. */
export const WARDEN = { aim: 0.95, reach: 12, haste: 4.5, gap: 9 };
/** The Stoker. feed: pressure each second at a furnace. time: how long it stays there. rounds: how many furnaces before it has had enough of you. fights: the share of life under which it stops running. coals: tiles between the coals it drops. */
export const STOKER = { feed: 4.2, time: 3, rounds: 7, fights: 0.45, coals: 1.7, near: 1.5, speed: 1.35 };
/** The Regulator. sealed: the share of a hit that gets through its plates unless pressure is high. jet, slam: how far they reach. reads: the life at which it opens your book again. */
export const REGULATOR = { sealed: 0.4, open: 1.1, jet: 9, aim: 0.95, slam: 3.1, reads: [1.01, 0.67, 0.34] };
/** The pads in the last room, from its middle. Each is three tiles across. */
export const PADS = [[0, -6], [6, -2], [4, 5], [-4, 5], [-6, -2]];
/**
 * What goes with each cause of death, in an exhibit and in the Regulator's room. traps: what lies about and how much of it. mons: who is in the exhibit. calls: who the Regulator sends for.
 * lead: the first of them is a leader, or a champion with that affix. bags, barrels: cover, and something to stand well away from. throws: dynamite, for the rest of the fight.
 */
export const STAGE = {
  boss: { mons: [['lagger', 1], ['boilerhand', 3]], lead: true, calls: [['lagger', 1]] },
  crowd: { mons: [['clinker', 10]], calls: [['clinker', 5]] },
  big: { mons: [['lagger', 1]], lead: true, calls: [['lagger', 1]] },
  heat: { mons: [['clinker', 4], ['boilerhand', 2]], traps: ['fire', 4] },
  volt: { mons: [['clinker', 5]], lead: 'charged', traps: ['live', 4] },
  toxin: { mons: [['whistler', 2], ['clinker', 3]], traps: ['gas', 4] },
  shot: { mons: [['whistler', 4]], bags: true, calls: [['whistler', 2]] },
  blast: { mons: [['boilerhand', 4]], barrels: 5, throws: true },
  crush: { mons: [['boilerhand', 3]], traps: ['spikes', 5] },
  cold: { mons: [['clinker', 5]], lead: 'frozen', traps: ['ice', 4] },
};
/** The most exhibits on one floor of the Training Wing. */
export const SHOWS = 6;
