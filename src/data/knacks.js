// What the best gear does besides adding numbers. An item or a full set names a knack and how strong it is, in data/named.js.
// Here is what each says on the item. What they do is in game/knacks.js.

/** Seconds, tiles and shares that the text below and the rules have in common. */
export const K = {
  notice: { wait: 120, life: 0.4, reach: 4.5, freeze: 3 }, teabreak: { reach: 6 }, second: { gap: 0.22 }, surface: { reach: 3.4, dps: 1 }, trail: { gap: 0.75, r: 0.8, dps: 1.1, t: 2.5 },
  streak: { most: 10, t: 5 }, act: { every: 4, reach: 8, most: 10, dmg: 1.6 }, punch: { every: 5 }, ninth: { every: 9 }, tremor: { gap: 5, reach: 2.4, dmg: 0.8, stun: 0.5 },
  flare: { wait: 30, reach: 6, stun: 2.5 }, tank: { wait: 45, life: 0.35 }, low: 0.34, brace: { t: 1 }, untouched: { t: 5 }, kneel: { reach: 4.5 }, bolt: { t: 2 }, prey: { most: 50 }, seam: { most: 60 }, stimrage: { t: 8 },
  boil: { reach: 2.6, dmg: 1.6 }, momentum: { up: 3, down: 2 }, pressure: { hit: 4, machine: 2, gap: 0.1, wait: 4, cool: 12, reach: 4, dmg: 4.5, stun: 1.5 }, button: { wait: 12, reach: 6, freeze: 3, t: 8, speed: 50, r: 3.4, dmg: 3 }, ppe: { most: 4 },
};

export const KNACKS = {
  // One of a kind: these change how you play
  notice: () => `A blow that would kill you leaves you with ${K.notice.life * 100}% life and freezes everything near you. Once every ${K.notice.wait / 60} minutes`,
  redundancy: (v) => `Whatever you kill explodes, for ${v}% of the life it had`,
  second: (v) => `${v}% chance to use an attacking skill a second time, free`,
  crew: (v) => `You can run ${v} more of every machine, the Siege Walker too`,
  surface: () => 'While your lamp is on, monsters near you burn in the daylight',
  teabreak: (v) => `Using a stim stops everything around you for ${v} seconds`,
  trail: () => 'You leave fire behind you wherever you run',
  streak: (v) => `Each kill makes you attack, cast and run ${v}% faster for ${K.streak.t} seconds, up to ${v * K.streak.most}%`,
  act: () => 'Every fourth hit brings lightning down on everything you can see',
  double: () => 'Every shot is fired twice',
  pressure: (v) => `Every hit builds up your pressure, for up to ${v}% more damage. When it is full it bursts, and scalds and stuns everything near you`,
  button: () => `Using an energy cell presses the button. It does something different each time. Once every ${K.button.wait} seconds`,
  // The rest of the uniques
  punch: () => 'Every fifth hit does double damage',
  canary: () => 'Toxic clouds and toxin burns cannot hurt you',
  bolt: (v) => `When something hits you, you run ${v}% faster for ${K.bolt.t} seconds`,
  company: (v) => `${v}% more damage while a teammate or one of your machines is beside you`,
  quota: (v) => `Every ${v}th kill drops something extra`,
  stimrage: (v) => `Using a stim also makes you do ${v}% more damage for ${K.stimrage.t} seconds`,
  bounce: () => 'Shots that stop in a monster jump on to another one near it',
  execute: (v) => `Anything but a boss dies at once when you hit it down to ${v}% life`,
  cap: (v) => `No single blow can take more than ${v}% of your life`,
  chill: (v) => `${v}% more damage to anything chilled or frozen`,
  ninth: () => 'Every ninth hit from your machines explodes',
  greed: (v) => `1% more damage for every 1,000 credits you carry, up to ${v}%`,
  untouched: (v) => `${v}% more damage while nothing has hit you for ${K.untouched.t} seconds`,
  cornered: (v) => `${v}% more damage while you are under half of your life`,
  snap: () => 'Using a stim also fills your energy',
  flare: () => `When you fall below a third of your life, your lamp flares and stuns everything near. Once every ${K.flare.wait} seconds`,
  brace: (v) => `Stand still for a second and you take ${v}% less damage`,
  way: () => 'The way down is always marked on your map',
  mole: (v) => `Monsters have to be ${v}% nearer to notice you`,
  tooth: (v) => `Picking up credits heals ${v}% of your life`,
  eye: () => 'Monsters show on your map, even through walls',
  tremor: () => 'Every few steps shake the ground and stun what is near',
  seam: (v) => `${v}% more damage for every floor you are below the surface, up to ${K.seam.most}%`,
  overtime: (v) => `Time and a half: ${v}% more damage to bosses, pack leaders and anything with a name`,
  ghost: (v) => `Your machines take ${v}% less damage`,
  oven: () => 'Fire on the ground and burns cannot hurt you',
  tread: (v) => `Traps, steam and whatever is on the ground do you ${v}% less harm`,
  momentum: (v) => `Keep moving and your damage builds up, to ${v}% more after ${K.momentum.up} seconds`,
  boil: (v) => `Every ${v}th hit lets off a burst of steam where it lands`,
  // Full sets
  ppe: (v) => `${v}% more damage and ${v / 2}% less harm to you for every safety memo in force on the floor`,
  luck: (v) => `Every chest holds ${v === 1 ? 'one more item' : `${v} more items`}`,
  prey: (v) => `Each hit on the same monster does ${v}% more damage than the last, up to ${K.prey.most}%`,
  free: (v) => `${v}% of your skills cost no energy`,
  lastwork: () => 'A machine that is destroyed or runs down explodes',
  tank: () => `When you fall below a third of your life, you get another third back. Once every ${K.tank.wait} seconds`,
  ambush: (v) => `Ambushes do ${v}% more damage`,
  kneel: () => 'Monsters that come near you are slowed',
};
export const fmtKnack = ([id, v]) => KNACKS[id](v);
