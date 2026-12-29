// What a new player is told, and when: one thing at a time, at the moment it helps. Each is said once.
// keep: 'browser' for the basics, so a second character is not taught again, or 'hero' for what a class or a new character should hear.
// now: does not wait for a quiet moment. soon: waits for the fight to end, but not for other messages to clear. basic: only for characters under level 10. [Q] is drawn as a key.
import { canDisarm } from '../game/traps.js';
import { canDig } from '../game/hewer.js';
import { RHYTHM } from '../data/hewer.js';
import { spareEmpty, unspent } from '../game/hero.js';
import { working } from '../game/office.js';
import { boils } from '../game/kettle.js';
import { MEMOS } from '../data/memos.js';
import { SKILLS } from '../data/classes.js';
import { picksOf } from '../data/forms.js';
import { dist } from '../core/util.js';
import { cap } from './buttons.js';
import { learning } from './lessons.js';
import { forgets, lastBackup, GAP } from '../core/keep.js';

/** What to look out for with each safety notice. */
const MEMO_PROP = { boss: 'aidbox', crowd: 'barrier', big: 'mirror', heat: 'extinguisher', volt: 'fusebox', toxin: 'maskbox', shot: 'sandbag', blast: 'cage', crush: 'hatstand', cold: 'heater' };

const seen = (G, o) => G.level.seen[(o.y | 0) * G.level.w + (o.x | 0)], awake = (m) => m.life > 0 && !m.hidden && !['sleep', 'dead'].includes(m.state);
/** Whether anything is after you, so nobody has to read in a fight. */
export const calm = (G) => !G.level.mons.some((m) => awake(m) && dist(m, G.p) < 9);
const low = (G, k) => !G.level.town && G.p.life < G.S.maxLife * k, fresh = (G) => !G.hero.kills && G.hero.level === 1;
export const HINTS = [
  { id: 'backup', keep: 'browser', when: (G) => G.level.town && G.hero.level > GAP.forgets && !lastBackup() && forgets(), say: (G, pad, touch) => `This browser deletes saves you leave for about a week. ${pad || touch ? 'Open the menu' : 'Press [Esc]'}, then Saves, to keep a copy somewhere safe` },
  { id: 'heal', keep: 'browser', basic: true, now: true, when: (G) => low(G, 0.5) && G.hero.stims > 0, say: (G, pad, touch) => `${touch ? 'Tap the red stim' : `Press [${pad ? cap('LB') : 'Q'}]`} to heal. That uses a stim, and you have ${G.hero.stims}` },
  { id: 'retreat', keep: 'browser', basic: true, now: true, when: (G) => low(G, 0.5) && !G.hero.stims && G.hero.beacons > 0, say: (G, pad, touch) => `You are out of stims. ${touch ? 'Tap the beacon at the top left' : `Press [${pad ? 'D-pad up' : 'T'}]`} for a way back to town, where Doc Imre patches you up for free` },
  { id: 'fight', keep: 'browser', basic: true, now: true, when: (G) => !G.level.town && !G.hero.kills && G.level.mons.some((m) => awake(m) && seen(G, m) && dist(m, G.p) < 9), say: (G, pad, touch) => (touch ? 'Hold the big button to attack. The smaller one is your skill, and sliding off it aims' : pad ? `[${cap('A')}] attacks, and [${cap('X')}] uses your skill` : 'Click a monster to attack it, and right click to use your skill. On a trackpad, [Space] and [Shift] do the same') },
  { id: 'traps', keep: 'hero', now: true, when: (G) => G.level.traps.some((o) => canDisarm(G, o) && dist(o, G.p) < 5 && seen(G, o)), say: (G, pad, touch) => `You can disarm that trap: ${touch ? 'tap it' : pad ? `walk up to it and press [${cap('A')}]` : 'click it, or walk up and press [F]'}. Or leave it on, for them` },
  { id: 'stones', keep: 'hero', now: true, when: (G) => G.level.piles.some((q) => canDig(G, q) && !q.by && dist(q, G.p) < 4), say: (G, pad, touch) => `You can clear those stones: ${touch ? 'tap them' : pad ? `walk up to them and press [${cap('A')}]` : 'click them, or walk up and press [F]'}. It is quick, and a fall that came down near you is worth experience` },
  { id: 'beats', keep: 'hero', soon: true, when: (G) => G.p.beats >= 6, say: () => `Every swing that lands makes the next one quicker, and your picks heat up to show it. After ${RHYTHM.idle} seconds without a hit they cool down again` },
  { id: 'setup', keep: 'hero', now: true, when: (G) => Boolean(G.p.act?.set), say: (G, pad, touch) => `${touch ? 'Keep the button held' : 'Stand still'} until the bar is full and the machine is yours. Walking off stops the work, and then it costs no energy` },
  { id: 'recharge', keep: 'hero', when: (G) => Object.keys(G.p.cds).some((k) => G.p.cds[k] > 1.2), say: () => 'Your strongest skills need a few seconds to recharge. The number on the icon counts down, and if you keep the button held it goes off as soon as it is ready' },
  { id: 'ruin', keep: 'hero', now: true, when: (G) => G.p.ruined > 0 && G.time - G.p.ruined < 4, say: () => 'Live cables and steam wreck your machines. Disarm them, cut the power if there is a fuse box, or lead your machines round' },
  { id: 'leak', keep: 'hero', now: true, when: (G) => G.p.leaked > 0 && G.time - G.p.leaked < 3, say: () => 'Your Siege Walker is taking in water. It is fine while it wades, but not when it stands still, and it stands when you do' },
  { id: 'shrine', keep: 'browser', when: (G) => G.level.objs.some((o) => o.type === 'shrine' && !o.open && dist(o, G.p) < 7 && seen(G, o)), say: (G, pad, touch) => `That is a shrine. ${touch ? 'Tap it' : pad ? `Stand by it and press [${cap('A')}]` : 'Click it'} for a boost that lasts a minute${G.party?.size > 1 ? '. Everyone nearby gets it too' : ''}` },
  { id: 'notice', keep: 'browser', when: (G) => G.level.objs.some((o) => o.type === 'notice' && dist(o, G.p) < 6 && seen(G, o)), say: (G, pad, touch) => `Your accident has been written up. The board says what is different down here now: ${touch ? 'tap it' : pad ? `stand by it and press [${cap('A')}]` : 'click it'}` },
  ...Object.keys(MEMO_PROP).map((id) => ({ id: `fit-${id}`, keep: 'browser', when: (G) => G.level.memos?.some((m) => m.id === id) && G.level.objs.some((o) => o.type === MEMO_PROP[id] && dist(o, G.p) < 6 && seen(G, o)), say: (G) => { const m = G.level.memos?.find((q) => q.id === id) || { rev: 1 }, M = MEMOS[id]; return `Here because you were ${M.was.toLowerCase()}: ${M.tip(m.rev)}${m.cert ? '' : `. The catch: ${M.but}`}`; } })), // the first time you see each thing that a safety notice has put up
  { id: 'office', keep: 'browser', when: (G) => G.level.clock >= 0 && !G.level.held && working(G.level), say: () => 'While the lights are on, staff stay at their desks unless you come close. When the clock on the right runs out it goes dark, and they come looking for you' },
  { id: 'pressure', keep: 'browser', when: (G) => boils(G.level) && G.level.psi > 34 && !(G.level.whistle > 0) && !(G.level.steam > 0), say: () => 'The pressure is rising: see the list on the right. The higher it gets, the more monsters drop. At 100% steam comes up through the grating, so know where the solid floor is' },
  { id: 'valve', keep: 'browser', when: (G) => G.level.objs.some((o) => o.type === 'relief' && dist(o, G.p) < 6 && seen(G, o)), say: (G, pad, touch) => `That is a relief valve. ${touch ? 'Tap it' : pad ? `Stand by it and press [${cap('A')}]` : 'Click it'} to let some pressure out. Steam goes both ways along the wall, but not where you stand, so wait until they are close` },
  { id: 'exhibit', keep: 'browser', when: (G) => G.level.objs.some((o) => o.type === 'placard' && dist(o, G.p) < 6 && seen(G, o)), say: () => 'The Training Wing shows people what not to do, and most of it is you. Beat an exhibit about your own accident to certify that memo: you keep what helps and lose the catch' },
  { id: 'friends', keep: 'browser', when: (G, ui) => G.party?.team.size > 0 && ui.here > 6, say: (G, pad, touch) => (touch ? 'Tap the speech bubble at the top to wave, call for help or type to the others' : pad ? 'Hold [D-pad down] to wave, call for help or show off to the others' : 'Hold the middle mouse button or [V] to wave or call for help, and press [Enter] to type to the others') },
  { id: 'move', keep: 'browser', basic: true, when: (G, ui) => fresh(G) && ui.still > 4, say: (G, pad, touch) => (touch ? 'Put your left thumb down anywhere on the left, and slide it to walk' : pad ? 'Walk with the left stick' : 'Click the ground to walk there, or use [W] [A] [S] [D]') },
  { id: 'lift', keep: 'browser', basic: true, when: (G, ui) => fresh(G) && G.level.town && ui.here > 30, say: () => 'When you are ready, the Mine Lift takes you down' },
  { id: 'forms', keep: 'hero', soon: true, when: (G) => picksOf(G.hero).length > 0, say: (G, pad, touch) => `${SKILLS[picksOf(G.hero)[0]]?.name || 'A skill'} can work in a new way now. ${touch ? 'Open Skills' : `Press [${pad ? 'D-pad right' : 'K'}]`} and choose which` },
  { id: 'points', keep: 'browser', basic: true, when: (G) => { const n = unspent(G.hero); return G.hero.level > 1 && (n.attrs || n.skills); }, say: (G, pad, touch) => `You have points to spend: ${touch ? 'the gold button at the top right makes you stronger, and the Skills tab beside it is for skills' : `[${pad ? 'D-pad left' : 'C'}] makes you stronger, [${pad ? 'D-pad right' : 'K'}] is for skills`}. It gets harder every floor, so do not save them` },
  { id: 'loot', keep: 'browser', basic: true, when: (G) => !G.picked && G.level.items.some((g) => g.kind === 'item' && g.t > 0.5 && seen(G, g) && dist(g, G.p) < 6), say: (G, pad, touch) => (touch ? 'Tap an item to pick it up, or walk up to it and use the big button' : pad ? `Stand by an item and press [${cap('A')}] to pick it up` : 'Click an item to pick it up, or stand by it and press [F]') },
  { id: 'wear', keep: 'browser', basic: true, when: (G) => G.wore, say: (G, pad, touch) => `New gear goes straight on if its place is empty. To swap something, ${touch ? 'open your bag, tap it and choose Equip' : `press [${pad ? cap('View') : 'I'}] and ${pad ? `press [${cap('X')}] on` : 'right click'} it`}` },
  { id: 'scan', keep: 'browser', basic: true, when: (G) => G.hero.scans > 0 && G.hero.inv.items.some((e) => !e.it.known), say: (G, pad, touch) => `Something in your bag is unscanned. ${touch ? 'Open your bag, tap it and choose Scan' : `Press [${pad ? cap('View') : 'I'}] and ${pad ? `press [${cap('X')}] on` : 'right click'} it`} to see what you got` },
  { id: 'full', keep: 'browser', basic: true, soon: true, when: (G) => G.full, say: (G, pad, touch) => `Your bag is full. ${touch ? 'Tap the beacon at the top left' : `Press [${pad ? 'D-pad up' : 'T'}]`} for a way back to town, and sell what you do not need to Voss` },
  { id: 'sets', keep: 'browser', when: (G) => !spareEmpty(G.hero) && G.hero.kills > 14, say: (G, pad, touch) => `${touch ? 'The button with two arrows is there' : pad ? 'Click the right stick' : 'Press [X]'} to swap between your two weapon sets` },
  { id: 'lamp', keep: 'hero', when: (G) => !G.level.town && G.hero.kills > 24, say: (G, pad, touch) => `${touch ? 'Tap the lamp at the top left' : pad ? 'Click the left stick' : 'Press [L]'} to put your lamp out. What sleeps down here notices light and noise` },
];
/** How long a hint stays up, and how long until the next one that can wait. In seconds. */
export const HINT = { show: 7, gap: 10 };
/** How long after a new level it is mentioned that its points are still there, in seconds. */
const WAIT = 25;
const many = (n, what) => `${n} ${what} point${n === 1 ? '' : 's'}`;
/** What is left to spend, and where. */
function left(G, pad, touch) {
  const n = unspent(G.hero), a = n.attrs && many(n.attrs, 'attribute'), s = n.skills && many(n.skills, 'skill'), what = [s, a].filter(Boolean).join(' and '); if (touch) return `You have ${what} to spend. Tap the gold button at the top right`;
  return `You have ${what} to spend: ${[s && `[${pad ? 'D-pad right' : 'K'}] for skills`, a && `[${pad ? 'D-pad left' : 'C'}] to get stronger`].filter(Boolean).join(', ')}`;
}
/**
 * What to say now, or null. @param told what this browser has already said, { heal: true }
 * @param quiet nothing else is being said, and the last hint was a while ago
 * During the tutorial only what cannot wait is said, and nothing it is teaching at that moment.
 */
export function nextHint(G, ui, told, quiet) {
  const { hero, level } = G; if (G.p.dead || G.duel || level.arena) return null; const taught = learning(hero), peace = quiet && calm(G) && !taught;
  for (const h of HINTS) if (!(h.keep === 'hero' ? hero.told?.[h.id] : told[h.id]) && (!h.basic || hero.level < 10) && (h.now ? !taught || (h.id !== 'fight' && h.id !== ui.lesson?.on && !(h.id === 'setup' && ui.lesson?.on === 'skill')) : peace || (h.soon && !taught && calm(G))) && h.when(G, ui)) return h;
  // Points nobody has spent: once after each level, and once on every visit to town
  const n = unspent(hero), was = ui.nagged || {}; if (peace && (told.points || hero.level >= 10) && (n.attrs || n.skills) && (level.town ? was.visit !== ui.visits : was.level !== hero.level && G.time - (G.rose ?? -WAIT) >= WAIT)) return { id: 'saved', say: left };
  return null;
}
