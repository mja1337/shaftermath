// The Hewer: what makes fighting up close work without armour or guns. The skills themselves are in classes.js, and what they do is in game/hewer.js. Times are in seconds, distances in tiles.
/** Which class this is. Its name in the code is not "hewer", because one of the monsters of the Deep Seam has always been called that in there. */
export const HEWER = 'miner';
/**
 * Every swing that lands adds a beat. most: how many there can be. faster: how much quicker you swing for each. idle: how long without landing one before they go, and drain: how many go in a second.
 * steady: how much less everything hurts you for each, in percent. It is what makes stopping dangerous: whoever stands still, or walks off, loses it.
 * alone: as far as swings get you by themselves. The rest comes from landing the other skills, more: this many for each, and those beats go again after hot seconds, however much you swing. So one button is never all there is to it.
 * hotter: how much harder everything you do hits for each beat over that, and calmer: how much less you are hurt for each of those, on top of steady.
 */
export const RHYTHM = { most: 10, faster: 0.025, idle: 3, drain: 5, steady: 3, alone: 6, more: 2, hot: 5, hotter: 0.12, calmer: 2 };
/** How hard they hit, in percent of weapon damage: at the first point, and for each point after it. What waits to recharge gets far more out of a point than Twin Cut, which never has to, so that points are worth as much in any of them. beat: Breakthrough, for each beat it spends. */
export const PCT = { twincut: [120, 5], hookline: [120, 26], breakthrough: [170, 19], beat: [85, 16], brace: [230, 48], scatter: [140, 29], shoulder: [180, 36], bringdown: [460, 105] };
export const pctOf = (id, l) => PCT[id][0] + PCT[id][1] * (l - 1);
/**
 * Second Wind: life for swings that land, while there are beats. It never goes by how hard they land, so plates and shells do not starve you, and one boss gives no more than one monster.
 * most: the most in a second, as a share of the life this class has at your level without any gear, at no points, and per: how much more with each point of your own. sip: the share of that for one swing, and beat: how much more with each beat.
 */
export const WIND = { most: 0.07, per: 0.0015, sip: 0.12, beat: 0.022 };
/** What each point of your own in Second Wind adds to you besides: life, and armour and resistances in percent. With RHYTHM.steady this is all the toughness the class has. To try it without, make these and that one 0. */
export const TOUGH = { life: 12, armourPct: 8, resAll: 2 };
/** What Second Wind gives at most in a second. Neither gear nor levels from gear change it. life: what the class has at this level by itself. l: points of your own. */
export const windMost = (life, l) => (l > 0 ? life * (WIND.most + WIND.per * l) : 0);
/** Hook Line. small: nothing wider than this comes to you. fly: how fast something is pulled. gap: how much room is left in between. hold: how long the chain stays in a boss, and slack: how far off that lets you be. */
export const HOOK = { range: 7, wide: 0.45, small: 0.42, fly: 15, gap: 0.55, stun: 0.5, hold: 3, slack: 1.15 };
/** Brace. window: how long you are ready for a blow. gain: beats for one that is answered. stun: for whoever struck it, if it can be stunned. duel: how much longer it takes to be ready again when the other one is a player. */
export const BRACE = { window: 0.5, gain: 3, stun: 0.8, reach: 1.1, duel: 2 };
/** Breakthrough. leave: how many beats it never touches. loose: how long armour stays open after a blow with every beat there is. keep: how long the beats it spent go on protecting you, so that it is not a mistake to use it next to something big. */
export const BREAK = { leave: 4, loose: 2, keep: 2.5 };
/** Scatter: loose stone kicked into everything in front of you. reach: how far. wide: how far to each side of straight ahead, in radians. */
export const SCATTER = { reach: 3.4, wide: 0.72, stun: 0.8, back: 0.25 };
/** Shoulder Through: a run through monsters, scenery and weak walls. wide: how close something has to be to be caught. aside: how far it is thrown out of the way. */
export const SHOULDER = { range: 6, speed: 15, wide: 0.85, stun: 0.5, aside: 0.8 };
/** Bring It Down: a piece of roof comes down where you point. r: how wide. warn: how long it creaks first. It hurts you and your team as much as any other fall, and it wedges the Contractor's drill only in the middle of a charge, and not in two charges running. */
export const BRING = { range: 6, r: 2, warn: 1, stun: 1 };
/** Double Shift: beats stay, swings alone get you to all of them, and nothing slows you: not cold, not water, and not swinging as you walk. time: how long, and per: how much longer with each point. */
export const SHIFT = { time: 6, per: 0.25 };
/** The Board, on floor 12: three bosses who stay close together suit this class better than any other. So they shrug off this share of a Hewer's own blows, on each Threat Level. Only on the first, because on the others the Hewer is no better off there than anybody else. */
export const BOARD = { proof: [0, 0.4, 0, 0] };
/** Digging out from under a fall. near: a player has to be this close to the edge of a fall for its stones to be worth anything. blows: how many swings at them it takes, whatever you swing. The whole fall goes together. */
export const DIGOUT = { near: 3, blows: 2 };
/** What colour the points of the picks are, and the sparks off them, from dull steel to white hot. A teammate's game can tell from it how hot they are. */
export const HEAT = ['#cfd6c0', '#ff8a4c', '#ffb45a', '#fff0d0'];
/** Which of those it is with so many beats. */
export const heatOf = (beats) => Math.min(HEAT.length - 1, Math.floor(beats / 3.3));
