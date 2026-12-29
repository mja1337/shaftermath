// The lift, which only takes you places, and Dot's desk, which is where a new shift is chosen. HTML, like panels.js.
import { RULES } from '../data/rules.js';
import { jobText, PAY, BIG, finished, jobFloors, jobDesc } from '../data/contracts.js';
import { TIER_NAMES, floorLevel } from '../data/monsters.js';
import { FLOOR_NAMES, FLOORS, ZONES, FIRST, nth, floorLabel, floorName } from '../data/depth.js';
import { OVER, rulesOn } from '../data/overtime.js';
import { dayKey, dayName, dailyShift, clockText, howDone } from '../data/daily.js';
import { btn, panel } from './panels.js';
import { cap } from './buttons.js';
import { bookTab } from './book.js';

const ruleName = (id) => `<b style="color:${RULES[id].color}">${RULES[id].name}</b>`;
const lower = (f) => floorLabel(f).replace('Floor', 'floor');

// ---------- the lift ----------
/**
 * The floor the lift offers first, and why: where your body is, then where the contract wants you, then the deepest lift you have found.
 * It is always a lift that is already running, at or above the floor you need.
 */
export function nextStop(G) {
  const { run } = G, lifts = [...run.lifts].sort((a, b) => a - b), above = (f) => lifts.filter((l) => l <= f).at(-1);
  const body = G.bodies.map((c) => c.floor).filter((f) => f && above(f)).sort((a, b) => b - a)[0]; if (body) return { floor: above(body), why: above(body) === body ? 'Your body is here' : `Your body is on ${lower(body)}` };
  const job = run.job && !finished(run.job) && jobFloors(run.job).find((f) => !run.job.done.includes(f)); if (job && above(job)) return { floor: above(job), why: above(job) === job ? `${jobText(run.job).name} is here` : `${jobText(run.job).name} is on floor ${job}` };
  return { floor: lifts.at(-1), why: '' };
}
/** Whether there is nothing left to go down for on this shift. */
export const worked = (run) => (run.daily ? Boolean(run.finish) : !run.over && run.tier < 3 && Boolean(run.cleared[ZONES.at(-1).boss]));

/** The shift you are on, in one line. Nothing if there is nothing special about it. */
function current(run) {
  const { job } = run, bits = [run.daily && `Daily shift, ${dayName(run.daily)}`, run.over && 'Overtime', job && `<b>${jobText(job).name}</b> ${finished(job) ? 'done' : `${job.done.length} of ${jobFloors(job).length}`}`].filter(Boolean);
  return bits.length ? `<div class="note">${bits.join(' · ')}</div>` : '';
}
export function liftPanel(ui, G) {
  const { run } = G, here = G.level.floor, stop = here ? null : nextStop(G), main = here ? 0 : stop.floor;
  // Of the lifts in Overtime, the first and the deepest few
  const deep = run.lifts.filter(nth).sort((a, b) => a - b), kept = new Set(deep.filter((f, i) => f === FIRST || i >= deep.length - 3));
  const others = run.lifts.filter((f) => f !== main && f !== here && (!nth(f) || kept.has(f))).sort((a, b) => a - b);
  const small = here ? `${FLOOR_NAMES[0]}. The lift will be here when you come back` : [nth(main) ? '' : floorName(main), stop.why].filter(Boolean).join('. ');
  const go = btn('ride', `<b>${here ? 'Up to town' : `Go down to ${lower(main)}`}</b>${small ? `<small>${small}</small>` : ''}`, { d: { f: main }, cls: `primary go ${worked(run) && !here ? 'spent' : ''}` });
  const list = others.length ? `<h3 class="sec">${here ? 'Other floors' : 'Or another floor'}</h3><div class="rides">${others.map((f) => btn('ride', `<b>${floorLabel(f)}</b><small>${nth(f) ? (run.met >= f ? 'Quota met' : 'Quota not met') : FLOOR_NAMES[f]}</small>`, { d: { f }, cls: 'left-t' })).join('')}</div>` : '';
  const hint = !others.length && !here && run.lifts.length < 2 ? '<div class="note center">Find the lift on a floor and it will stop there too.</div>' : '';
  const rules = here ? rulesOn(run, here).map((id) => `<div class="note">${ruleName(id)} ${RULES[id].desc}</div>`).join('') : '';
  const paid = G.hero.owed?.length, desk = here ? '' : `<div class="desk-link">${worked(run) && !paid ? '<div class="note center">This mine is worked out. Dot can start you on a fresh one.</div>' : ''}${btn('desk', paid ? 'Dot has your pay' : G.guest ? 'Talk to Dot' : 'New shift or contract', { cls: `wide ${paid || worked(run) ? 'primary' : ''}` })}</div>`;
  return panel('left lift', 'Mine Lift', `${current(run)}${rules}${go}<div class="scroll">${list}${hint}</div>${desk}`, here ? floorLabel(here) : TIER_NAMES[run.tier]);
}

// ---------- Dot's desk ----------
const TAB = { job: 'Contracts', daily: 'Daily shift', over: 'Overtime', book: 'Accident Book' };
/** What there is to choose from. Overtime once it has been earned, and the Accident Book once there is something in it. In someone else's mine, only the book is yours. */
export const deskTabs = (G) => [...(G.guest ? [] : ['job', 'daily', ...(G.hero.quests.over ? ['over'] : [])]), ...(G.hero.book.length ? ['book'] : [])];
const facts = (rows, cls = '') => `<dl class="facts ${cls}">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
const twists = (ids) => [ids.length > 1 ? 'Twists' : 'Twist', ids.map((id) => `<div>${ruleName(id)}. ${RULES[id].desc}</div>`).join('')];
const payFact = (pay, more) => ['Pay', `<b style="color:${PAY[pay].color}">${PAY[pay].name}</b>. ${PAY[pay].desc}${more ? `. ${more}` : ''}`];
const and = (list) => list.join(', ').replace(/, (?=[^,]*$)/, ' and ');
const span = (f) => `${f[0]} ${f.length > 2 ? 'to' : 'and'} ${f.at(-1)}`;

/** The three contracts, and everything about the one that is picked. The details of all three take up the same space, so the buttons under them never move. */
function jobTab(ui, G, tier) {
  const list = G.offers(tier), on = Math.min(ui.offer ?? 0, list.length - 1);
  const cards = list.map((q, i) => btn('offer', `<span><b>${jobText(q).name}</b><em style="color:${PAY[q.pay].color}">${PAY[q.pay].name}${q.big ? ' +' : ''}</em></span><small>${q.zone ? `<i class="deep">${ZONES[q.zone].name}</i>, floors` : 'Floors'} ${span(jobFloors(q))} · ${q.rules.map(ruleName).join(' and ')}</small>`, { d: { i, ...(i === on && { first: 1 }) }, cls: `wide left-t job ${i === on ? 'sel' : ''}` })).join('');
  return { body: `${cards}<div class="pile">${list.map((q, i) => facts([['Job', jobDesc(q)], twists(q.rules), payFact(q.pay, q.big && BIG)], i === on ? 'on' : '')).join('')}</div>`, start: 'Start this shift', plain: true };
}
/** The daily shift. The same on every computer, all day. */
function dailyTab(ui, G) {
  const d = dailyShift(dayKey()), mine = G.hero.daily?.day === d.day ? G.hero.daily : null, best = mine?.best;
  return { body: `<p class="note">The same mine, monsters and contract for everyone, all day. The clock runs until the contract is done and the Foreman is dead.</p>${facts([['Today', `<b>${dayName(d.day)}</b>`], ['Job', `<b>${jobText(d.job).name}</b>. ${jobDesc({ id: d.job.id })}`], twists(d.rules), payFact(d.job.pay, mine?.paid ? 'You have had today’s extra' : BIG), ['Your best', best ? `<b style="color:#ffe45c">${clockText(best.secs)}</b>, ${howDone(best)}` : 'No time yet']])}`, start: 'Start the daily shift' };
}
/** Straight to Overtime, for those who have beaten the last boss on Midnight. */
function overTab(ui, G) {
  const { deep } = G.hero;
  return { body: `<p class="note">Straight down the hole that the big drill left. Every floor is harder than the last, and pays more.</p>${facts([['Job', `Kill ${Math.round(OVER.quota * 100)}% of a floor to open the way down`], ['Ends', 'When you die. Next time starts from the top, and your body is brought up to town'], ['Your best', deep ? `<b style="color:#ffcf8a">Overtime ${deep}</b>` : 'None yet']])}`, start: 'Start Overtime' };
}
/** What starting a new shift would cost you, if anything. */
function warning(G) {
  const { run } = G, { job } = run, bits = [run.lifts.some((f) => !ZONES.some((z) => z.from === f)) && 'closes the lifts you have found', job && !finished(job) && job.done.length && 'drops the contract you are on', run.corpses.length && 'brings your body up to town', G.party?.size > 1 && 'takes everyone back to town'].filter(Boolean);
  return bits.length ? `<div class="note warn">Starting ${and(bits)}.</div>` : '';
}
export function deskPanel(ui, G) {
  const h = G.hero, say = `<p class="say">${ui.line}</p>`, sub = 'Shift Clerk';
  const owed = h.owed?.length ? `<div class="offer paid"><div><b>Contract done</b><small>${h.owed.map((e) => `${PAY[e.pay]?.name || 'Pay'}${e.big ? ' +' : ''}`).join(', ')}</small></div>${btn('collect', 'Collect your pay', { d: { first: 1 }, cls: 'primary' })}</div>` : '';
  if (G.guest) return panel(`left ${h.book.length ? 'desk' : ''}`, 'Dot', `${say}${owed}<div class="note">This is the host’s mine. Only they can start a new shift.</div>${h.book.length ? `<h3 class="sec">Your Accident Book</h3><div class="scroll choice book">${bookTab(ui, G).body}</div>` : ''}`, sub);
  const tabs = deskTabs(G), at = tabs.includes(ui.desk) ? ui.desk : 'job', tier = ui.tier ?? G.run.tier, T = { job: jobTab, daily: dailyTab, over: overTab, book: bookTab }[at](ui, G, tier);
  const bar = `<div class="kinds">${ui.pad ? `<kbd>${cap('LB')}</kbd>` : ''}${tabs.map((k) => btn('tab', TAB[k], { d: { k }, cls: k === at ? 'sel' : '' })).join('')}${ui.pad ? `<kbd>${cap('RB')}</kbd>` : ''}</div>`;
  if (at === 'book') return panel('left desk', 'Dot', `${owed || `<p class="say">${ui.dot || ui.line}</p>`}${bar}<div class="scroll choice book">${T.body}</div>`, sub);
  // Nobody needs to hear about Threat Levels until there is one to choose
  const levels = h.tierUnlocked < 2 || at === 'over' ? '' : `<div class="tiers"><span>Threat Level<small>Monsters ${floorLevel(1, tier)} to ${floorLevel(at === 'daily' ? ZONES[0].to : FLOORS, tier) + 1}, tougher as you level up</small></span>${[1, 2, 3].map((t) => btn('tier', `${TIER_NAMES[t].replace('Threat Level ', '')}${t > h.tierUnlocked ? `<small>Beat ${ZONES.at(-1).who.replace('The', 'the')}</small>` : ''}`, { d: { t }, off: t > h.tierUnlocked, cls: t === tier ? 'sel' : '' })).join('')}</div>`;
  return panel('left desk', 'Dot', `${owed || say}${bar}${levels}<div class="scroll choice">${T.body}</div>${warning(G)}<div class="row">${btn('newshift', T.start, { d: T.plain ? {} : { first: 1 }, cls: 'primary' })}${T.plain ? btn('plainshift', 'No contract') : ''}</div>`, sub);
}
