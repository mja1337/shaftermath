// Scenery that shots can wear down: how many hits it takes, what it is made of (see STUFF in game/fx.js), and the colour it bursts in.
// Crates and barrels break at the first hit. Chests, lifts and ladders never do.
export const SCENERY = {
  rock: [5, 'stone', '#8d7f6e'], spine: [4, 'bone', '#c9705c'], crystal: [3, 'glass', '#bfe8ff'], glowsac: [2, 'flesh', '#ff7a4a'],
  crack: [6, 'stone', '#8d7f6e'], // a weak piece of wall, with a hidden room behind it
  console: [5, 'metal', '#5cc8ff'], cart: [7, 'metal', '#b08a5a'], lamp: [3, 'metal', '#ffd0a0'],
};
/** The last flash of the ones that gave light. */
export const LAST_LIGHT = { lamp: '#ffd0a0', crystal: '#bfe8ff', glowsac: '#ff7a4a', console: '#5cc8ff' };
