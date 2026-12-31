// The two versions of every skill. With enough points in a skill you choose one, and from then on the skill works differently.
// What each does when used is in game/skills.js, under the same skill: c.f is 0 before you have chosen, then 1 or 2.
import { SKILLS, sd, machineSd, dmgText, turretCount, upTo, droneCount, landText } from './classes.js';
import { BRACE, BRING, pctOf, RHYTHM, SHOULDER, windMost } from './hewer.js';

/** Points in a skill before you choose. Only your own points count, not what gear adds, so taking something off never undoes a choice. */
export const FORM_AT = 5;
const r1 = (v) => Math.round(v * 10) / 10, pc = (v) => `${Math.round(v * 100)}%`;

/** The numbers behind them, for the rules and the cards alike. Shares are of the skill's own damage, times are in seconds and distances in tiles. */
export const V = {
  hop: { share: 0.45, reach: 5 }, dig: { per: 0.12, most: 5, gap: 1.4, guard: 3 }, cluster: { main: 0.6, n: 4, share: 0.25, r: 0.62, out: [1.2, 2] }, implode: { wait: 0.6, more: 1.6 },
  bank: { turns: 2, share: 1 }, breaker: { main: 1.5, r: 1.8, share: 0.45, stun: 0.6 }, full: { share: 0.64, reach: 0.35, stun: 0.3 }, wave: { share: 0.6, far: 5, wide: 0.75 },
  burn: { share: 0.3, t: 3, r: 0.75, gap: 0.9 }, leap: { t: 0.45, r: 2.2, share: 1.2, stun: 0.8, high: 1.3 }, after: { main: 0.8, share: 0.19, wait: 0.45, wider: [1.25, 1.5], stun: 0.12 }, fault: { far: 7.5, wide: 0.95, share: 1.45 },
  overdose: { k: 1.7, t: 0.4, cost: 0.1 }, nerve: { r: 6, k: 0.2, t: 8, slow: 2 }, stand: { r: 3.2, t: 14, k: 1.5 }, react: { wait: 0.8, r: 2.2 },
  split: { main: 0.9, n: 3, share: 0.36, reach: 4.5 }, held: { t: 1.1, dmg: 2.9, r: [0.9, 1.5], splash: [0.4, 0.45], cost: 1 }, wild: { r: 1.4, t: 3, share: 0.8, most: 12 }, wall: { n: 5, gap: 1.15, r: 0.8, t: 5 },
  shower: { n: 6, share: 0.42, r: 0.62, out: 3, over: 1.4 }, roll: { main: 0.75, share: 0.7, far: 7, speed: 6, r: 0.6 }, icicle: { share: 0.42 }, ringed: { share: 1.1, more: 2 }, front: { r: 3.2 }, black: { t: 5, share: 0.13 },
  shell: { r: 3, freeze: 1.2, base: 9 }, mirror: { base: 5, share: 0.85 }, seek: { turn: 7, share: 0.55 }, ball: { every: 0.3, share: 0.05, r: 2.3, most: 3, speed: 3.2, far: 9 }, clap: { r: 2.1, base: 6, stun: 0.6 }, back: { t: 3 }, loop: { most: 3, share: 0.75 }, charged: { main: 0.8, share: 0.1, wait: 0.8, r: 1.7 },
  shootDown: { every: 1.6, reach: 3.2 }, rebuild: { wait: 8, life: 0.5 }, feed: { gap: 0.25, at: (l) => 0.3 + 0.02 * l }, fence: { reach: 7, every: 0.4, share: 0.4, most: 4 }, capacitor: { r: 1.2, stun: 0.8, share: 0.4 },
  crawl: { sight: 6, speed: 4.4, share: 0.85 }, field: { n: 3, most: 12, share: 0.42, out: 0.75, link: 2.4 }, flammable: { k: 4.5, r: 2.6 }, nerveGas: { share: 0.8, slow: 0.8, k: 0.2 },
  overload: { r: 2.6, base: 11, stun: 0.5 }, patch: { heal: (l) => Math.min(0.8, 0.38 + 0.02 * l), safe: 5, more: 8 },
  // the Hewer. wide.arc: how far to each side, in radians. deep: the bleeding is a share of one cut, over t seconds
  wide: { share: 0.85, reach: 0.3, arc: 1.5 }, deep: { share: 1.2, t: 3, every: 0.5 }, three: { n: 3, r: 2.2, share: 0.7 }, zip: { r: 1.7, stun: 0.8 }, clean: { back: 0.5 }, rock: { r: 2.1, share: 0.5 },
  breath: { r: 5, share: 0.4, alone: 1.1, every: 0.6 }, hungry: { below: 0.6, k: 1.7 }, riposte: { k: 2 }, picks: { window: 0.8, r: 2, guard: 45 }, piece: { per: 0.7, most: 8 }, clock: { r: 2.6, per: 0.32 },
  grit: { t: 3, miss: 0.5 }, heavy: { back: 1.4, share: 1.25 }, tunnel: { t: 5, move: 30, wide: 1.2, every: 0.4 }, ram: { share: 0.75, stun: 0.4, back: 1.2, look: 1.6 }, prop: { k: 2.2 }, cave: { r: 3, share: 0.85 },
};

/** How each machine shoots: how far, how many times a second, and its base damage. The second line of each pair is what a version changes. */
export const KIT = {
  drone: { range: 7, rate: 1.5, base: 2.8 }, drone1: { range: 3.4, rate: 2, sight: 8 }, drone2: { base: 2.8 * 0.7 },
  walker: { range: 6.5, rate: 0.55, base: 12 }, walker1: { range: 1.5, rate: 0.85, base: 10, sight: 6.5, r: 1.8, stun: 0.3, life: 1.1 }, walker2: { range: 10, rate: 0.36, base: 19, r: 2.2 },
  turret: { range: 8, rate: 2.7, base: 2.6 }, turret1: { base: 2.6 * 0.75, life: 1.3 }, turret2: { range: 10, rate: 1, base: 2.6 * 3.2, life: 2.5, pierce: 3, stun: 0.35, back: 0.4 },
  flamer: { range: 3, rate: 8, base: 7.5 / 8 }, flamer1: { range: 2.9, base: (7.5 / 8) * 0.65 }, flamer2: { range: 6, rate: 0.8, base: 7.5 * 0.5, r: 1.1, t: 2.5 },
  pylon: { range: 4.8, rate: 1, base: 9 }, pylon1: { most: 3 }, pylon2: { range: 7, rate: 0.4, base: 9 * 3.8 },
};
const kits = {}; export const kitOf = (kind, f) => (kits[kind + (f || '')] ||= { ...KIT[kind], ...(f ? KIT[kind + f] : null) });

const spell = (base, l, s, el, k = 1) => dmgText(base * k, l, s, el), minion = (base, l, s, el) => dmgText(base, l, s, el, true), old = (id) => (l, s) => SKILLS[id].info(l, s), and = (id, ...more) => (l, s) => [...old(id)(l, s), ...more];
const lifeOf = (base, l, s) => `${Math.round(machineSd(base, l) * s.minionLifeMult)} life`, shards = (l) => 3 + Math.floor(l / 6), bolts = (l) => 3 + Math.floor(l / 3);
/** Without the line that no longer holds. */
const less = (id, no, ...more) => (l, s) => [...old(id)(l, s).filter((t) => !no.test(t)), ...more];

/** The Hewer's own skills in fewer words, so that two cards fit a phone. */
const beat = (l, s) => old('twincut')(l, s).filter((t) => /^Each beat/.test(t)), hook = (l, s) => old('hookline')(l, s).map((t) => t.replace(/: it pulls.*/, '')), run = less('shoulder', /^Goes/, 'Breaks what is in the way');

/** What Overdose gives, for the card and the fight alike. */
const dosed = (l) => ({ ias: Math.round(V.overdose.k * (14 + 2 * l)), move: Math.round(V.overdose.k * (10 + l)), crit: Math.round(V.overdose.k * (2 + Math.floor(l / 2))) });
/** sign: its small mark, see SIGNS in render/icons.js. with: what changes about the skill itself. info: the numbers on the card, in place of the usual ones. */
const F = (name, sign, desc, info, more = {}) => ({ name, sign, desc, with: { ...more, info } });
export const FORMS = {
  // ---------- Marine ----------
  burst: [F('Ricochet', 'hop', 'Every round that hits something jumps on to another enemy close by.', and('burst', `Jumps to 1 more enemy within ${V.hop.reach} tiles for ${pc(V.hop.share)} of the damage`)),
    F('Dig In', 'plant', 'Plant your feet. The bursts come faster and faster, and everything hurts you less. Take a step and you start again.', and('burst', `Each burst fired from one spot makes the next ${pc(V.dig.per)} faster, up to ${pc(V.dig.per * V.dig.most)}`, `Damage taken drops with it, by up to ${V.dig.guard * V.dig.most}%`))],
  grenade: [F('Cluster', 'many', 'The grenade scatters four smaller ones, so it covers far more ground.', (l, s) => [`${spell(14, l, s, 'heat', V.cluster.main)} damage`, `4 small ones for ${spell(14, l, s, 'heat', V.cluster.share)} each`]),
    F('Implosion', 'pull', 'It drags everything nearby into a heap, then goes off.', and('grenade', `Pulls from ${V.implode.more} tiles further out`, `Goes off ${V.implode.wait} seconds after it lands`))],
  rail: [F('Bank Shot', 'bank', 'The slug bounces off the walls, twice, and passes through everything each time.', and('rail', 'Can hit the same enemy again after each bounce')),
    F('Breaker Round', 'one', 'It stops in the first enemy it meets, hits it much harder, and the blast catches whatever stands beside it.', (l) => [`${Math.round((260 + 28 * (l - 1)) * V.breaker.main)}% weapon damage to the first enemy`, `${pc(V.breaker.share)} of a normal hit to those beside it`, `Stuns them for ${V.breaker.stun} seconds`])],
  strike: [F('Full Circle', 'round', 'Swing all the way round, and hit everything next to you. Each takes less than one straight blow would do.', (l) => [`${Math.round((190 + 18 * (l - 1)) * V.full.share)}% weapon damage to everything around you`, `Stuns for ${V.full.stun} seconds`]),
    F('Shockwave', 'wave', 'The blow runs on along the floor, so you can hit things you cannot reach yet.', and('strike', `A wave runs ${V.wave.far} tiles ahead for ${pc(V.wave.share)} of the damage`), { far: 4 })],
  charge: [F('Afterburn', 'fire', 'Your thrusters set the floor alight behind you.', (l, s) => [...old('charge')(l, s), `The trail burns for ${V.burn.t} seconds, ${Math.round((130 + 15 * (l - 1)) * V.burn.share)}% weapon damage a second`]),
    F('Boost Jump', 'leap', 'Go over them instead of through them, and come down hard on whatever is there. Nothing can touch you in the air.', (l) => [`${Math.round((130 + 15 * (l - 1)) * V.leap.share)}% weapon damage where you land`, `Radius ${V.leap.r}`, `Stuns for ${V.leap.stun} seconds`])],
  slam: [F('Aftershock', 'wave', 'Two more shocks follow from the same spot, each reaching further.', (l) => [`${Math.round((190 + 21 * (l - 1)) * V.after.main)}% weapon damage around you`, `Radius ${r1(2.5 + 0.06 * l)}`, 'Stuns for 1 second', `Two aftershocks for ${Math.round((190 + 21 * (l - 1)) * V.after.share)}%, wider each time`]),
    F('Fault Line', 'line', 'The floor splits open in a long line, straight ahead.', (l) => [`${Math.round((190 + 21 * (l - 1)) * V.fault.share)}% weapon damage along the crack`, `Reaches ${V.fault.far} tiles`, 'Stuns for 1 second'], { aim: 'dir' })],
  stims: [F('Overdose', 'speed', 'Much stronger, for less than half the time, and it hurts more.', (l) => [`+${dosed(l).ias}% attack speed`, `+${dosed(l).move}% movement speed`, `+${dosed(l).crit}% critical chance`, `Lasts ${Math.round((14 + l) * V.overdose.t)} seconds`, `Costs ${pc(V.overdose.cost)} of your life`],
    { dur: (l) => Math.round((14 + l) * V.overdose.t), buff: dosed }),
    F('Painkillers', 'heal', 'No speed and no cost. You heal, and everything hurts less.', (l) => [`Damage taken is ${Math.round(12 + 0.6 * l)}% lower`, `Regenerate ${Math.round(2 + 1.4 * l)} life per second`, `Lasts ${14 + l} seconds`, 'Costs no life'], { buff: (l) => ({ guard: Math.round(12 + 0.6 * l), lifeRegen: Math.round(2 + 1.4 * l) }) })],
  plating: [F('Reactive Plates', 'burst', 'When something hits you, a plate blows outwards and hits everything around you.', and('plating'), {}), F('Force Field', 'shield', 'A field takes the first blows for you, and comes back when you have not been hurt for 8 seconds.', and('plating'), {})],
  rally: [F('Break Their Nerve', 'frail', 'Everything that hears the shout is shaken. It slows down and takes more damage from you.', (l, s) => [...old('rally')(l, s), `Enemies within ${V.nerve.r} tiles take ${pc(V.nerve.k)} more damage from you for ${V.nerve.t} seconds`]),
    F('Hold This Spot', 'plant', 'Mark a circle on the floor. You and your teammates are stronger inside it, and get nothing outside it.', (l) => { const b = SKILLS.rally.buff(l); return [`+${Math.round(b.allDmg * V.stand.k)}% damage inside the circle`, `Regenerate ${Math.round(b.lifeRegen * 2)} life per second`, 'Damage taken is 15% lower', 'Stuns nearby enemies for 1 second', `Radius ${V.stand.r}, lasts ${V.stand.t} seconds`]; })],
  // ---------- Hewer ----------
  twincut: [F('Wide Swings', 'round', 'Both cuts go through everything in front of you, and none of it is spared. One enemy alone takes a little less.', (l, s) => [`2 cuts at ${Math.round(pctOf('twincut', l) * V.wide.share)}% weapon damage to everything in front of you`, ...beat(l, s)]),
    F('Deep Cuts', 'frail', 'The second cut leaves a wound that goes on bleeding after you have moved on.', (l, s) => [old('twincut')(l, s)[0], ...beat(l, s), `The wound bleeds for ${Math.round(pctOf('twincut', l) * V.deep.share)}% weapon damage over ${V.deep.t} seconds`])],
  hookline: [F('Three Hooks', 'many', 'Three chains instead of one. Up to three small ones come to you at once.', (l, s) => [...hook(l, s), `Two more small ones come along, for ${pc(V.three.share)} of the damage`]),
    F('Zip Line', 'speed', 'It always takes you to them, however small they are, and you land hard.', (l, s) => [...hook(l, s).filter((t) => !/^Stuns/.test(t)), `Stuns within ${V.zip.r} tiles for ${V.zip.stun} seconds as you arrive`])],
  breakthrough: [F('Clean Cut', 'back', 'If it kills, half of the beats it spent come straight back.', and('breakthrough', `A kill gives ${pc(V.clean.back)} of the beats back`)),
    F('Rockburst', 'burst', 'The blow goes into the ground as well, and hits everything around you.', (l, s) => [...old('breakthrough')(l, s), `${pc(V.rock.share)} of it to everything within ${V.rock.r} tiles`])],
  secondwind: [F('Shared Breath', 'heal', 'Teammates close to you get some of the life that you get back.', (l, s) => [...old('secondwind')(l, s), `Teammates within ${V.breath.r} tiles get ${pc(V.breath.share)} of it as well`, `With nobody there, you get ${pc(V.breath.alone - 1)} more yourself`]),
    F('Hungry', 'held', 'It gives you nothing while you are well, and a great deal more once you are hurt.', (l, s) => [`Up to ${r1(windMost(s?.ownLife || 100, l) * V.hungry.k)} life per second, but only below ${pc(V.hungry.below)} of your life`, ...old('secondwind')(l, s).slice(1)])],
  brace: [F('Riposte', 'one', 'The answer hits twice as hard.', (l, s) => [`Stops one blow from close by, for ${BRACE.window} seconds`, `Answers with ${Math.round(pctOf('brace', l) * V.riposte.k)}% weapon damage`, ...old('brace')(l, s).slice(2)]),
    F('Wall of Picks', 'shield', 'Hold them up for longer. Shots stop as well, and teammates beside you are covered.', (l) => [`Stops one blow from close by, and every shot, for ${V.picks.window} seconds`, `Answers a blow with ${pctOf('brace', l)}% weapon damage`, `+${BRACE.gain} beats for a blow, 1 for a shot`, `Teammates within ${V.picks.r} tiles take ${V.picks.guard}% less while you do it`, 'Not against charges, or anything on the ground'], { time: V.picks.window })],
  doubleshift: [F('Piece Rate', 'loop', 'You are paid by the piece: everything that dies near you makes the shift last longer.', (l, s) => [old('doubleshift')(l, s)[0], 'Beats stay, and nothing slows you', `Every kill close by adds ${V.piece.per} seconds`, `Up to ${V.piece.most} seconds more in all`]),
    F('Clocking Off', 'burst', 'When the shift ends, every beat you still have goes off at once.', (l, s) => [old('doubleshift')(l, s)[0], 'Beats stay, and nothing slows you', `Ends with ${pc(V.clock.per)} weapon damage for each beat`, `Radius ${V.clock.r}, and the beats are gone`])],
  scatter: [F('Grit in the Eye', 'aim', 'They can hardly see. For a while, half of what they aim at you or your team misses.', (l, s) => [...old('scatter')(l, s).slice(0, 3), `They miss ${pc(V.grit.miss)} of the time for ${V.grit.t} seconds. Bosses do not`]),
    F('Heavy Stone', 'fist', 'Bigger stones. They hit harder and throw everything back.', (l, s) => [`${Math.round(pctOf('scatter', l) * V.heavy.share)}% weapon damage to everything in front of you`, ...old('scatter')(l, s).slice(1, 3), `Throws them back ${V.heavy.back} tiles`])],
  shoulder: [F('Tunnel', 'line', 'The way you came stays open for a while. You and your team move faster along it.', (l, s) => [...run(l, s), `+${V.tunnel.move}% movement speed along your path for ${V.tunnel.t} seconds`]),
    F('Battering Ram', 'wave', 'You push them ahead of you, not aside. Whoever ends up against a wall is hurt again.', (l, s) => [...run(l, s).map((t) => (/^Throws/.test(t) ? `Drives them forward and stuns for ${SHOULDER.stun} seconds` : t)), `Into a wall: ${pc(V.ram.share)} more damage, and a longer stun`])],
  bringdown: [F('Pit Prop', 'plant', 'The stones hold for much longer, and nothing shoots through them.', less('bringdown', /^The stones|^Wedges/, `The stones block the way ${V.prop.k} times as long`)),
    F('Cave-In', 'spread', 'Much more of the roof, in smaller pieces. Nothing is left standing to hide behind.', (l) => [`${Math.round(pctOf('bringdown', l) * V.cave.share)}% weapon damage`, `Radius ${V.cave.r}, lands after ${BRING.warn} second, stuns for ${BRING.stun}`, old('bringdown')(l)[1], 'Leaves no stones in the way'])],
  // ---------- Psion ----------
  ember: [F('Splitting Ember', 'split', 'It breaks up when it hits, and the pieces go looking for somebody else.', (l, s) => [`${spell(7.7, l, s, 'heat', V.split.main)} damage`, 'Small burst on impact', `${V.split.n} pieces for ${spell(7.7, l, s, 'heat', V.split.share)} each`]),
    F('Held Flame', 'held', 'Hold the button and it grows. Let go to throw it. A quick tap still throws a small one.', (l, s) => [`${spell(7.7, l, s, 'heat')} damage from a tap`, `Up to ${spell(7.7, l, s, 'heat', 1 + V.held.dmg)} when held for ${V.held.t} seconds`, 'The burst grows as well', 'Full strength costs twice the energy'], { hold: V.held.t })],
  immolate: [F('Wildfire', 'spread', 'Anything that dies burning starts another fire where it falls.', and('immolate', 'New fires burn for 3 seconds')), F('Fire Wall', 'line', 'A long wall of fire across their path, instead of a patch.', (l, s) => [`${spell(6.5, l, s, 'heat')} damage per second`, `${r1(V.wall.n * V.wall.gap)} tiles wide`, `Burns for ${V.wall.t} seconds`])],
  flare: [F('Meteor Shower', 'many', 'Six smaller rocks, all over the place, instead of one.', (l, s) => [`${V.shower.n} rocks for ${spell(30, l, s, 'heat', V.shower.share)} each`, `They land within ${V.shower.out} tiles of where you aim`]),
    F('Runaway Rock', 'roll', 'It does not stop when it lands. It rolls on away from you, burning whatever is in the way.', (l, s) => [`${spell(30, l, s, 'heat', V.roll.main)} damage where it lands`, `${spell(30, l, s, 'heat', V.roll.share)} to everything it rolls over`, `Rolls ${V.roll.far} tiles`])],
  shard: [F('Icicle', 'one', 'One heavy spike instead of a fan. It goes through everything in its way.', (l, s) => [`${spell(4 * shards(l), l, s, 'cryo', V.icicle.share)} damage`, 'Pierces all targets', 'Slows by 40% for 3 seconds']),
    F('Ring of Ice', 'round', 'Shards fly out in every direction at once.', (l, s) => [`${shards(l) * 2 + V.ringed.more} shards, all around you`, `${spell(4, l, s, 'cryo', V.ringed.share)} damage each`, 'Slows by 40% for 2 seconds'], { aim: 'self' })],
  nova: [F('Cold Front', 'aim', 'It goes off where you aim, not around you.', and('nova', 'Reaches 8 tiles'), { aim: 'point', range: 8 }), F('Black Ice', 'frost', 'The floor stays frozen, and slows and hurts whatever walks on it.', (l, s) => [...old('nova')(l, s), `The floor stays frozen for ${V.black.t} seconds, ${spell(9, l, s, 'cryo', V.black.share)} damage per second`])],
  barrier: [F('Burst Shell', 'burst', 'When the shell breaks it goes off, and freezes everything around you.', (l, s) => [...old('barrier')(l, s), `Breaking it does ${spell(V.shell.base, l, s, 'cryo')} damage and freezes for ${V.shell.freeze} seconds`]),
    F('Mirror Ice', 'mirror', 'Shots that hit the shell fly back at whoever fired them.', (l, s) => [`Absorbs ${Math.round((25 + 14 * l + l * l) * V.mirror.share * (1 + (s.spellMult - 1) * 0.5))} damage`, 'Lasts 30 seconds', `Shots fly back for ${spell(V.mirror.base, l, s, 'cryo')} damage`])],
  spark: [F('Seekers', 'aim', 'Fewer bolts, but each one steers itself into an enemy, and then into another.', (l, s) => [`${2 + Math.floor(l / 4)} bolts that steer themselves`, `${spell(4.2, l, s, 'volt', V.seek.share)} damage each`, 'Each passes through one enemy']),
    F('Ball Lightning', 'ball', 'One slow ball that floats through everything and strikes whatever is near it on the way.', (l, s) => [`${spell(4.2 * bolts(l), l, s, 'volt', V.ball.share)} damage, ${r1(1 / V.ball.every)} times a second`, `Strikes up to ${V.ball.most} enemies at a time`, 'Passes through everything'])],
  blink: [F('Thunderclap', 'burst', 'A clap of thunder where you leave, and another where you arrive.', (l, s) => [...old('blink')(l, s), `${spell(V.clap.base, l, s, 'volt')} damage at both ends`, `Stuns for ${V.clap.stun} seconds`], { cd: 2 }), F('Return Ticket', 'back', 'Press it again and you are back where you started, free of charge.', (l, s) => [...old('blink')(l, s), `You have ${V.back.t} seconds to go back`])],
  chain: [F('Closed Circuit', 'loop', 'It can strike the same enemy again, so nothing is wasted when there is only one.', (l, s) => [`${spell(14, l, s, 'volt', V.loop.share)} damage`, `Jumps ${3 + Math.floor(l / 2)} times`, `Up to ${V.loop.most} strikes on the same enemy`]),
    F('Static', 'burst', 'Everything it strikes is left charged, and goes off a moment later.', (l, s) => [`${spell(14, l, s, 'volt', V.charged.main)} damage`, `Jumps to ${3 + Math.floor(l / 2)} targets`, `Each goes off for ${spell(14, l, s, 'volt', V.charged.share)}, and hits those around it`])],
  // ---------- Engineer ----------
  drone: [F('Hunters', 'aim', 'They leave your side, fly straight at the enemy and fire faster from close up.', (l, s) => [upTo(droneCount(l), s, 'drone'), `${minion(KIT.drone.base, l, s, 'damage per shot')}`, `Fire ${pc(KIT.drone1.rate / KIT.drone.rate - 1)} faster`, lifeOf(29, l, s), landText(l, s)]),
    F('Interceptors', 'shield', 'They shoot down the shots that are coming at you, and hit a little less hard themselves.', (l, s) => [upTo(droneCount(l), s, 'drone'), `${minion(KIT.drone2.base, l, s, 'damage per shot')}`, `Each stops a shot every ${V.shootDown.every} seconds`, lifeOf(29, l, s), landText(l, s)])],
  repair: [F('Self-Assembly', 'back', 'A drone or Walker that is destroyed puts itself back together.', and('repair', `Back after ${V.rebuild.wait} seconds, at half life`)), F('Feedback', 'heal', 'Every hit your machines land gives you a little life back.', (l, s) => [...old('repair')(l, s), `${r1(V.feed.at(l))}% of your life per hit, at most ${1 / V.feed.gap} times a second`])],
  walker: [F('Crusher', 'fist', 'No shells. It walks right up to them and stamps.', (l, s) => [...(s?.knack?.crew ? [upTo(1, s, 'Walker')] : []), `${minion(KIT.walker1.base, l, s, 'damage per stamp')}`, `Stuns for ${KIT.walker1.stun} seconds`, lifeOf(100 * KIT.walker1.life, l, s), landText(l, s)]),
    F('Howitzer', 'far', 'It stays back with you and shells them from much further away. Monsters no longer go for it first.', (l, s) => [...(s?.knack?.crew ? [upTo(1, s, 'Walker')] : []), `${minion(KIT.walker2.base, l, s, 'heat damage per shell')}`, `Reaches ${KIT.walker2.range} tiles, radius ${KIT.walker2.r}`, 'Fires more slowly', lifeOf(100, l, s), landText(l, s)])],
  turret: [F('Walking Turret', 'legs', 'It gets up on four legs and comes with you.', (l, s) => [upTo(turretCount(l), s, 'turret'), `${minion(KIT.turret1.base, l, s, 'damage per shot')}`, landText(l, s), 'Runs for 25 seconds']),
    F('Heavy Gun', 'one', 'One big gun instead of several small ones. It stays where you put it, hits far harder, and shoots through whole rows.', (l, s) => [upTo(1, s, 'gun'), `${minion(heavy(l, s), l, s, 'damage per shot')}`, `Reaches ${KIT.turret2.range} tiles, goes through ${KIT.turret2.pierce} enemies`, 'Each hit knocks them back and stuns them for a moment', landText(l, s), 'Runs for 45 seconds'], { time: 0.6 })],
  flamer: [F('Carousel', 'round', 'It spins, and burns everything around it at once.', (l, s) => [upTo(turretCount(l), s, 'turret'), `${minion(KIT.flamer1.base * 8, l, s, 'heat damage per second')}, all round`, landText(l, s), 'Runs for 25 seconds']),
    F('Napalm', 'fire', 'It throws burning fuel twice as far, and the floor stays on fire.', (l, s) => [upTo(turretCount(l), s, 'turret'), `${minion(KIT.flamer2.base, l, s, 'heat damage per second on burning ground')}`, `Reaches ${KIT.flamer2.range} tiles`, landText(l, s), 'Runs for 25 seconds'])],
  pylon: [F('Fence', 'line', 'Two or more pylons join up with a wall of lightning. Anything that crosses it is hurt and slowed.', (l, s) => [upTo(turretCount(l), s, 'pylon'), `${minion(KIT.pylon.base, l, s, 'volt damage per second in the fence')}`, `Joins pylons up to ${V.fence.reach} tiles apart`, 'Each also zaps up to three targets every second', landText(l, s), 'Runs for 25 seconds']),
    F('Capacitor', 'one', 'It saves up, then lets it all go at the toughest enemy in reach.', (l, s) => [upTo(turretCount(l), s, 'pylon'), `${minion(KIT.pylon2.base, l, s, 'volt damage per bolt')}`, `One bolt every ${1 / KIT.pylon2.rate} seconds, stuns ${V.capacitor.stun} seconds`, `Reaches ${KIT.pylon2.range} tiles`, landText(l, s), 'Runs for 25 seconds'])],
  mine: [F('Crawlers', 'legs', 'Mines with legs. Once armed, they run at the nearest enemy.', (l, s) => [`${spell(17, l, s, 'damage', V.crawl.share)}`, 'Radius 1.8', 'Stuns for 0.8 seconds', `They notice enemies ${V.crawl.sight} tiles away`]),
    F('Minefield', 'many', 'Three small mines at a time, and one going off sets off the others beside it.', (l, s) => [`3 mines for ${spell(17, l, s, 'damage', V.field.share)} each`, `Up to ${V.field.most} at once`, 'Radius 1.8', 'Stuns for 0.8 seconds'])],
  gas: [F('Flammable', 'fire', 'Any blast or flame sets the gas off, all of it at once.', (l, s) => [...old('gas')(l, s), `Set alight, it goes off for ${spell(6, l, s, 'heat', V.flammable.k)}`, 'Your mines, shells and flame turrets all do it']),
    F('Nerve Gas', 'frail', 'Whatever breathes it slows down and takes more damage from you and your machines.', (l, s) => [`${spell(6, l, s, 'toxin damage per second', V.nerveGas.share)}`, 'Lingers for 5 seconds', 'Slows by 40%', `Damage taken is ${pc(V.nerveGas.k)} higher`, 'Your drones launch it if any are out, and share the damage'])],
  overclock: [F('Overload', 'burst', 'The moment you press it, every machine lets out a blast of lightning.', (l, s) => [...old('overclock')(l, s), `Each blast does ${minion(V.overload.base, l, s, 'volt damage')}, radius ${V.overload.r}`], { cd: 10 }),
    F('Emergency Power', 'heal', 'It repairs your machines, and for a few seconds nothing can hurt them.', (l, s) => [...old('overclock')(l, s), `Repairs ${pc(V.patch.heal(l))} of their life`, `They cannot be hurt for ${V.patch.safe} seconds`, `Turrets and pylons run ${V.patch.more} seconds longer`], { cd: 12 })],
};
/** The Heavy Gun does the work of every turret you could have out. */
function heavy(l, s) { return KIT.turret2.base * (turretCount(l) + (s?.knack?.crew || 0)) / (1 + (s?.knack?.crew || 0)); }
export const heavyBase = heavy;
/** Reactive Plates: weapon damage of each blast, in percent. Force Field: how much of your life it takes. */
export const plateDmg = (l) => 90 + 8 * l, fieldOf = (l) => Math.min(30, 10 + Math.round(l * 0.6));
FORMS.plating[0].with = { ...FORMS.plating[0].with, info: (l, s) => [...SKILLS.plating.info(l, s), `${plateDmg(l)}% weapon damage within ${V.react.r} tiles, at most every ${V.react.wait} seconds`] };
FORMS.plating[1].with = { ...FORMS.plating[1].with, info: (l, s) => [...SKILLS.plating.info(l, s), `The field takes up to ${fieldOf(l)}% of your life`], knack: (l) => ['plating', fieldOf(l)] };

const made = {};
/** The skill as this version has it. f: 0 for the plain one, 1 or 2. */
export const skillIn = (id, f) => (f && FORMS[id] ? (made[id + f] ||= { ...SKILLS[id], ...FORMS[id][f - 1].with, form: FORMS[id][f - 1] }) : SKILLS[id]);
/** Which version a character uses: 0 if they have not chosen. */
export const formOf = (h, id) => (h.skills[id] >= FORM_AT ? h.forms?.[id] || 0 : 0);
/** Whether there is a choice waiting for this skill. */
export const canPick = (h, id) => Boolean(FORMS[id]) && h.skills[id] >= FORM_AT && !h.forms?.[id];
/** The skills with a choice waiting, the one with the most points first. */
export const picksOf = (h) => Object.keys(h.skills).filter((id) => canPick(h, id)).sort((a, b) => h.skills[b] - h.skills[a]);
/** Keeps only choices that exist and have been earned. */
export const cleanForms = (h) => Object.fromEntries(Object.entries(h.forms && typeof h.forms === 'object' ? h.forms : {}).filter(([id, f]) => Object.hasOwn(FORMS, id) && Object.hasOwn(h.skills, id) && h.skills[id] >= FORM_AT && (f === 1 || f === 2)));
