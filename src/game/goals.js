// What there is to do now, in a few words, for the list under the map.
import { jobText, finished, jobFloors } from '../data/contracts.js';
import { FLOORS, ZONES, MIDNIGHT, nth, zoneOf, liftOn, floorLabel } from '../data/depth.js';
import { TIER_NAMES } from '../data/monsters.js';
import { clockText } from '../data/daily.js';
import { HOLD_TEXT, progress } from './contract.js';
import { overLine } from './overtime.js';
import { clockLine } from './office.js';
import { motionLine } from './staff.js';
import { trainLine } from './skully.js';
import { gaugeLine } from './kettle.js';

const lower = (who) => who.replace(/^The /, 'the '), have = (z) => (z.boss === 'board' ? 'have' : 'has');
/** The last boss is dead. What is next: the Threat Level after this one, or Overtime. */
function onward(G) {
  const t = G.run.tier + 1, up = G.level.town ? '' : 'Go up to town. '; if (t > MIDNIGHT) return { name: 'Shift done', say: G.level.town ? 'Take the lift down to Overtime' : 'Climb down to Overtime' };
  return { name: `${TIER_NAMES[t]} is open`, say: `${up}${G.guest ? 'The host can start it' : G.hero.mines[t] ? 'Go back to it' : 'Start it'} at the Mine Lift` };
}
/** The reason you are here: find the next boss, and kill them. */
function story(G) {
  const { run, level: L } = G, f = L.floor, next = ZONES.find((z) => !run.cleared[z.boss]);
  if (L.town) {
    if (!next || (run.daily && run.cleared[ZONES[0].boss])) return run.daily ? null : onward(G);
    return { name: `Kill ${lower(next.who)}`, say: `Take the Mine Lift. They are on floor ${next.to}` };
  }
  const z = ZONES[zoneOf(f)]; if (f !== z.to) return { name: `Find the way down`, say: `${z.who} ${z.boss === 'board' ? 'are' : 'is'} on floor ${z.to}` };
  if (!run.cleared[z.boss]) return { name: `Kill ${lower(z.who)}`, say: `${z.who} ${have(z)} the key to the way down` };
  if (run.daily) return null; if (f === FLOORS) return onward(G);
  return { name: 'Go down', say: 'The way down is open' };
}
function contract(G) {
  const job = G.run.job, T = G.level.task; if (!job || nth(G.level.floor)) return null;
  const J = jobText(job), floors = jobFloors(job), name = `${J.short} ${job.done.length}/${floors.length}`; if (finished(job)) return G.run.daily && !G.run.cleared.foreman ? { name: 'Contract done', say: 'Now the Foreman' } : null;
  if (T && !T.done) { const wait = T.on && HOLD_TEXT[T.id]?.[T.hold]; return { name, say: `${T.on && T.id !== 'boxes' ? `${J.thing} ${Math.floor(progress(T) * 100)}%` : J.find}${wait ? `. ${wait}` : ''}` }; }
  return { name, say: `Next: floor ${floors.find((f) => !job.done.includes(f))}` };
}
/** What you know of the ways off this floor. lift: 'lost' if you have not found it, 'off' if it is not running yet, or 'on'. down: 'lost', 'shut' or 'open'. It never says where they are. */
export function ways(G) {
  const L = G.level, out = {}, known = (o) => L.explored[(o.y | 0) * L.w + (o.x | 0)]; if (L.town || L.arena) return out;
  for (const o of L.objs) if (o.type === 'lift') out.lift = liftOn(G.run, o) ? 'on' : known(o) ? 'off' : 'lost'; else if (o.type === 'down') out.down = known(o) || G.S.knack?.way ? 'open' : 'lost'; else if (o.type === 'sealed') out.down = known(o) ? 'shut' : 'lost';
  return out;
}
/** Pay you have earned and not picked up, from this shift or an earlier one. Said for as long as Dot has it, and no longer. */
const pay = (G) => { const n = G.hero.owed?.length; return n ? { name: n > 1 ? `Pay for ${n} contracts` : 'Contract done', say: G.level.town ? 'Dot has your pay, at the desk' : 'Dot in town has your pay' } : null; };
/** Somebody is walled in on this floor. */
function rescue(L) {
  const o = L.objs.find((q) => q.lost); if (!o) return null;
  return L.objs.some((q) => q.knock && q.type === 'crack') ? { name: 'Rescue', say: 'Somebody is knocking. Find the cracked wall, and break it' } : { name: 'Rescue', say: `Go to ${o.name}` };
}
/** Your gear, if it lies on your body somewhere. It says so until you have it back. */
function body(G) {
  const l = G.bodies.map((c) => c.floor), here = l.includes(G.level.floor); if (!l.length) return null;
  return { name: 'Fetch your gear', say: here && !G.level.town ? 'Your body is on this floor. The cross on the map shows where' : l.includes(0) ? `Your body is ${G.level.town ? '' : 'in town, '}next to the Mine Lift` : `Your body is on ${floorLabel(Math.max(...l)).replace(/^Floor/, 'floor')}` };
}
/** @returns [{ k, name, say, bad }], the most pressing first. k tells them apart. bad: a danger, shown in red. */
export function goals(G) {
  const { run, level: L } = G, out = [], put = (k, e) => { if (e) out.push({ k, ...e }); }; if (L.arena) return out; put('body', body(G));
  if (nth(L.floor)) { const [name, say] = overLine(L).split(' · '); put('over', { name, say }); } else { put('job', contract(G)); put('pay', pay(G)); if (!L.town) put('lost', rescue(L)); if (!run.over) put('story', story(G)); else if (L.town) put('story', { name: 'Overtime', say: 'Take the Mine Lift down' }); }
  if (run.daily) put('daily', { name: 'Daily shift', say: run.finish ? `Done in ${clockText(run.finish)}` : clockText(run.clock) });
  put('clock', trainLine(G) || motionLine(L) || clockLine(L) || gaugeLine(L));
  return out;
}
/** The same in one line. */
export const goalLine = (G) => goals(G).map((e) => [e.name, e.say].filter(Boolean).join(': ')).join(' · ');
