// The small signs on the map. Each kind of thing has a shape of its own, so colour only helps and is never all there is.
/** Drawn in a box from -5 to 5. Holes are cut where shapes overlap. */
const SHAPES = {
  down: 'M-1.7 -4.8H1.7V-.4H4.8L0 4.9L-4.8 -.4H-1.7Z', up: 'M-1.7 4.8H1.7V.4H4.8L0 -4.9L-4.8 .4H-1.7Z', lift: 'M-4.8 -4.8H4.8V4.8H-4.8Z M0 -3.7L2.9 -.7H-2.9Z M0 3.7L2.9 .7H-2.9Z', liftOff: 'M-4.8 -4.8H4.8V4.8H-4.8Z M-3.5 -3.5V3.5H3.5V-3.5Z M-1.9 -.7H1.9V.7H-1.9Z',
  portal: 'M0 -4.9A4.9 4.9 0 1 0 0 4.9A4.9 4.9 0 1 0 0 -4.9Z M0 -3A3 3 0 1 0 0 3A3 3 0 1 0 0 -3Z M0 -1.4A1.4 1.4 0 1 0 0 1.4A1.4 1.4 0 1 0 0 -1.4Z', grave: 'M-1.4 -5H1.4V-2.4H4V.2H1.4V5H-1.4V.2H-4V-2.4H-1.4Z',
  lock: 'M-4.2 -.7H4.2V4.8H-4.2Z M-3.1 -.7V-2.1A3.1 2.9 0 0 1 3.1 -2.1V-.7H1.5V-2A1.5 1.4 0 0 0 -1.5 -2V-.7Z', gap: 'M-4.8 -4.8H-1L-2.4 -1.6L-.7 .6L-2 4.8H-4.8Z M4.8 -4.8H1.7L.7 -1.4L2.3 1L1.1 4.8H4.8Z', crack: 'M-4.8 -4.8H-2L-.2 -1.2L-2.4 .8L-.9 4.8H-4.8Z M4.8 -4.8H-.6L1.2 -1.2L-1 .9L.5 4.8H4.8Z',
  shrine: 'M0 -5.4L1.5 -1.5L5.4 0L1.5 1.5L0 5.4L-1.5 1.5L-5.4 0L-1.5 -1.5Z', person: 'M0 -5A2.3 2.3 0 1 0 0 -.4A2.3 2.3 0 1 0 0 -5Z M-4 4.8C-4 1.6 -2.3 .4 0 .4C2.3 .4 4 1.6 4 4.8Z',
  aid: 'M-4.8 -4.8H4.8V4.8H-4.8Z M-1.3 -3.4H1.3V-1.3H3.4V1.3H1.3V3.4H-1.3V1.3H-3.4V-1.3H-1.3Z', power: 'M1.3 -5.2L-3.6 .9H-.5L-1.5 5.2L3.6 -1.2H.5Z', mask: 'M-4.4 -3.9H4.4V.2C4.4 2.9 2.3 4.9 0 4.9C-2.3 4.9 -4.4 2.9 -4.4 .2Z M-3.1 -2.2H-.7V-.1H-3.1Z M.7 -2.2H3.1V-.1H.7Z M-1.2 1.5H1.2V2.8H-1.2Z',
  cage: 'M-4.8 -4.8H4.8V-3.2H-4.8Z M-4.8 3.2H4.8V4.8H-4.8Z M-4.4 -3.2H-2.8V3.2H-4.4Z M-.8 -3.2H.8V3.2H-.8Z M2.8 -3.2H4.4V3.2H2.8Z', valve: 'M0 -4.9A4.9 4.9 0 1 0 0 4.9A4.9 4.9 0 1 0 0 -4.9Z M-.8 -3.3V-.8H-3.3A3.4 3.4 0 0 1 -.8 -3.3Z M.8 -3.3V-.8H3.3A3.4 3.4 0 0 0 .8 -3.3Z M-.8 3.3V.8H-3.3A3.4 3.4 0 0 0 -.8 3.3Z M.8 3.3V.8H3.3A3.4 3.4 0 0 1 .8 3.3Z', sign: 'M-4.8 -4.6H4.8V1.2H.8V4.9H-.8V1.2H-4.8Z',
  foam: 'M-2.4 -1.6C-2.4 -2.8 -1.4 -3.2 0 -3.2C1.4 -3.2 2.4 -2.8 2.4 -1.6V5H-2.4Z M-.9 -5H4.2V-3.8H.9V-2.8H-.9Z M-1.2 .2H1.2V2.6H-1.2Z', heater: 'M-4.8 -3.6H-3V3.6H-4.8Z M-2.2 -3.6H-.4V3.6H-2.2Z M.4 -3.6H2.2V3.6H.4Z M3 -3.6H4.8V3.6H3Z M-4.8 4.2H4.8V5.2H-4.8Z', hat: 'M-5.2 1.6H5.2V3.4H-5.2Z M-4 1.2C-4 -2 -2.4 -3.6 -.9 -3.8V-4.6H.9V-3.8C2.4 -3.6 4 -2 4 1.2Z', mirror: 'M0 -5.2A3.6 3.6 0 1 0 0 2A3.6 3.6 0 1 0 0 -5.2Z M0 -4A2.4 2.4 0 1 0 0 .8A2.4 2.4 0 1 0 0 -4Z M-.7 2H.7V5.2H-.7Z', bags: 'M-5 1.2H-.2V4.6H-5Z M.2 1.2H5V4.6H.2Z M-2.5 -2.8H2.5V.7H-2.5Z', barrier: 'M-5 -3.4H5V-1.4H-5Z M-5 -.2H5V1.8H-5Z M-3.9 1.8H-2.3V5H-3.9Z M2.3 1.8H3.9V5H2.3Z',
  job: 'M0 -5.6L5.6 0L0 5.6L-5.6 0Z M-.9 -3.2H.9L.6 .7H-.6Z M-.8 1.5H.8V3H-.8Z', elite: 'M-4.6 -4.6L-1.7 -2.4H1.7L4.6 -4.6L3.7 1L0 4.9L-3.7 1Z', star: 'M0 -5.3L1.4 -1.8L5.1 -1.6L2.2 .7L3.1 4.3L0 2.3L-3.1 4.3L-2.2 .7L-5.1 -1.6L-1.4 -1.8Z',
  boss: 'M0 -5C3.1 -5 4.8 -3 4.8 -.5C4.8 1.2 3.9 2.2 2.8 2.7V4.8H-2.8V2.7C-3.9 2.2 -4.8 1.2 -4.8 -.5C-4.8 -3 -3.1 -5 0 -5Z M-3.1 -1.3H-.8V.9H-3.1Z M.8 -1.3H3.1V.9H.8Z',
};
/** What the key on the full map calls them. */
export const MAP_NAMES = { down: 'Way down', up: 'Way up', lift: 'Lift', liftOff: 'Lift, not running yet', portal: 'Beacon', grave: 'Your body', lock: 'Deep Shaft', gap: 'Hole in the wall', crack: 'Cracked wall', shrine: 'Shrine', person: 'Somebody to help', aid: 'First Aid', power: 'Fuse box', mask: 'Gas masks', cage: 'Barrel cage', valve: 'Relief Valve', sign: 'Exhibit', foam: 'Extinguisher', heater: 'Heater', hat: 'Hard hats', mirror: 'Mirror', bags: 'Sandbags', barrier: 'Barrier', job: 'Your contract', elite: 'Elite', star: 'Employee of the Month', boss: 'Boss' };
/** Things on the floor, by type, and the sign each one gets. */
export const SIGN_OF = { down: 'down', up: 'up', lift: 'lift', portal: 'portal', corpse: 'grave', sealed: 'lock', breach: 'gap', crack: 'crack', shrine: 'shrine', aidbox: 'aid', fusebox: 'power', maskbox: 'mask', cage: 'cage', relief: 'valve', placard: 'sign', hatstand: 'hat', heater: 'heater', extinguisher: 'foam', mirror: 'mirror', sandbag: 'bags', barrier: 'barrier' };
/** The thing each safety notice puts up, by its sign. */
export const MEMO_SIGN = { boss: 'aid', crowd: 'barrier', big: 'mirror', heat: 'foam', volt: 'power', toxin: 'mask', shot: 'bags', blast: 'cage', crush: 'hat', cold: 'heater' };
export const SIGNS = Object.keys(SHAPES);
export const shapeOf = (name) => SHAPES[name];

const paths = {};
/** size: how wide it is, in the canvas's own units. */
export function mapIcon(ctx, name, x, y, size, color) {
  const p = (paths[name] ||= new Path2D(SHAPES[name])), k = size / 10; ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = '#05070a'; ctx.stroke(p); ctx.fillStyle = '#05070a'; ctx.fill(p); ctx.fillStyle = color; ctx.fill(p, 'evenodd'); ctx.restore();
}
