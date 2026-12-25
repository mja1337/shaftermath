// Scenery that shots can wear down: how many hits it takes, what it is made of (see STUFF in game/fx.js), and the colour it bursts in.
// Crates and barrels break at the first hit. Chests, lifts and ladders never do.
export const SCENERY = {
  rock: [5, 'stone', '#8d7f6e'], spine: [4, 'bone', '#c9705c'], crystal: [3, 'glass', '#bfe8ff'], glowsac: [2, 'flesh', '#ff7a4a'],
  crack: [6, 'stone', '#8d7f6e'], // a weak piece of wall, with a hidden room behind it
  console: [5, 'metal', '#5cc8ff'], cart: [7, 'metal', '#b08a5a'],
  valve: [6, 'metal', '#c9a24a'], pipe: [5, 'metal', '#b87a4a'], locker: [4, 'metal', '#8fb8b0'], coral: [3, 'bone', '#7fd8c8'], bulb: [2, 'flesh', '#7dffe0'],
  stall: [4, 'wood', '#c98a4a'], wagon: [10, 'metal', '#8a5a40'], conduit: [8, 'metal', '#5f8a7c'], skip: [7, 'metal', '#4f7a6a'], tyres: [3, 'wood', '#3a3c40'], firedrum: [2, 'metal', '#ff8a3c'], neon: [2, 'glass', '#ff7ab8'], heap: [5, 'metal', '#8a8078'],
  timber: [3, 'wood', '#a8834f'], // a pit prop, and everything it was holding up: see game/seam.js
  sandbag: [6, 'stone', '#b8a27a'], heater: [4, 'metal', '#ff9a4a'],
  lode: [4, 'stone', '#8dffb0'], main: [9, 'metal', '#5f8a6c'], manger: [3, 'wood', '#a8834f'],
  boiler: [9, 'metal', '#8f9a90'], turbine: [10, 'metal', '#8f9a90'], gauge: [3, 'glass', '#e8f4f2'], wetsign: [1, 'wood', '#ffe45c'], dummy: [3, 'wood', '#d8c49a'],
  lamp: [1, 'metal', '#ffd0a0'], // one shot puts it out
  strip: [1, 'glass', '#eaf6ff'], shutter: [9, 'metal', '#9aa3aa'], // a shutter can be broken in, which everyone hears
  desk: [4, 'wood', '#a8834f'], partition: [3, 'wood', '#6f8296'], cabinet: [5, 'metal', '#8f9a90'], plant: [2, 'wood', '#5f8a4c'], cooler: [2, 'glass', '#9fd8ff'], vending: [7, 'metal', '#d0553a'], sofa: [4, 'wood', '#7a5a4c'], table: [9, 'wood', '#6b3f28'],
};
/** How whole a piece of scenery still is, from 1 down to 0. Anything that cannot wear down, rubble included, counts as whole. */
export const wear = (o) => { const tough = SCENERY[o.type]?.[0]; return tough && o.hp > 0 ? Math.min(1, o.hp / tough) : 1; };
/** The last flash of the ones that gave light. */
export const LAST_LIGHT = { firedrum: '#ff8a3c', neon: '#ff7ab8', bulb: '#7dffe0', lamp: '#ffd0a0', lode: '#8dffb0', crystal: '#bfe8ff', glowsac: '#ff7a4a', console: '#5cc8ff', strip: '#eaf6ff', vending: '#ff9a6a', heater: '#ff9a4a' };
