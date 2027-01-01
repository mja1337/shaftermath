// Voss's shop on a phone. A grid of pictures says little without a cursor to point with, so there is one list to buy from and one to sell from.
// A row stands for a square of the grid it comes from, so everything that works on squares works on rows.
import { baseOf, itemArmour, itemColor, itemName, itemPrice, sellPrice, weaponDamage } from '../game/items.js';
import { equipProblem, rivalsOf } from '../game/hero.js';
import { RELICS } from '../data/relics.js';
import { itemUrl } from '../render/icons.js';
import { fitFor, RANK } from '../game/fit.js';
import { esc, advised, VERDICT } from './tooltip.js';
import { panel } from './panels.js';

/** The one number that says most about a thing, for a list: [what it is, how much]. Nothing for implants, modules and chips. */
export function figure(it) {
  if (it.chip) return null; const b = baseOf(it);
  if (it.dmg) { const [lo, hi] = weaponDamage(it); return ['DPS', Math.round(((lo + hi) / 2) * (b.pellets || 1) * b.speed)]; }
  return it.armour ? ['Armour', itemArmour(it)] : null;
}
/** How much more of it than what you wear there now, or null if there is nothing to compare. */
export function gain(hero, it) {
  const f = figure(it); if (!f || !it.known) return null; const slot = baseOf(it).slot, worn = rivalsOf(hero, it).find(([, cur]) => baseOf(cur).slot === slot && figure(cur)?.[0] === f[0]);
  return f[1] - (worn ? figure(worn[1])[1] : 0);
}
const versus = (n) => (n === null ? '' : n > 0 ? ` <i class="up">▲ ${n}</i>` : n < 0 ? ` <i class="down">▼ ${-n}</i>` : ' <i>=</i>');
/** The same from Fit Check: what it would do for you, in as few words as will do. */
function verdict(hero, it) {
  const f = fitFor(hero, it); if (!f) return ''; const [mark, words] = VERDICT[f.kind], [v, what] = f.dmg >= f.tough ? [f.dmg, 'damage'] : [f.tough, 'toughness'];
  return ` <i class="${{ better: 'up', trade: 'mid', same: '' }[f.kind] ?? 'down'}">${mark} ${f.kind === 'better' && v > 0 ? `${v}% ${what}` : words.replace(/ for you$/, '')}</i>`;
}
function row(G, c, { it, x, y }, price, short) {
  const why = it.known && !it.chip && !it.relic ? equipProblem(G.hero, G.S, it) : null, f = figure(it), what = it.chip ? 'Data Chip' : it.relic ? RELICS[it.relic].kind : !it.known ? 'Unscanned' : baseOf(it).kind;
  return `<button class="ware ${why ? 'cant' : ''}" data-act="cell" data-c="${c}" data-x="${x}" data-y="${y}"><img src="${itemUrl(it)}" alt=""><span><b style="color:${itemColor(it)}">${esc(itemName(it))}</b><small>${esc(what)}${f ? ` · ${f[0]} ${f[1]}${advised() ? '' : versus(gain(G.hero, it))}` : ''}${advised() ? verdict(G.hero, it) : ''}</small>${why && c === 'shop' ? `<small class="why">${esc(why)}</small>` : ''}</span><em class="${short ? 'short' : ''}">${price.toLocaleString()}</em></button>`;
}
/** What Voss has, sorted by whether it is of use to you: what beats yours the most comes first. Then chips, what you sold them, and what you cannot use yet. */
export function sorted(G, items) {
  const { hero } = G, heads = { now: [], chips: [], back: [], later: [] }, all = new Map(Object.entries(heads)), better = new Map();
  for (const e of items) { const { it } = e; all.get(it.back !== undefined ? 'back' : it.chip ? 'chips' : equipProblem(hero, G.S, it) ? 'later' : 'now').push(e); const f = figure(it); const fit = advised() ? fitFor(hero, it) : null; better.set(e, advised() ? (fit ? RANK[fit.kind] * 100 + fit.score : 0) : (gain(hero, it) ?? 0) / Math.max(1, f?.[1] || 1)); }
  heads.now.sort((a, b) => better.get(b) - better.get(a) || itemPrice(b.it) - itemPrice(a.it)); heads.later.sort((a, b) => itemPrice(a.it) - itemPrice(b.it)); heads.back.reverse(); return heads;
}
const HEAD = { now: '', chips: 'Chips', back: 'Sold by you, for the same price', later: 'You cannot use these yet' };
export function buyList(ui, G) {
  const S = sorted(G, ui.shop.items), of = (k) => (S[k].length ? `${HEAD[k] ? `<h3 class="sec">${HEAD[k]}</h3>` : ''}${S[k].map((e) => { const p = e.it.back ?? itemPrice(e.it); return row(G, 'shop', e, p, p > G.hero.credits); }).join('')}` : '');
  return panel('left', 'Voss', `<p class="say">${ui.line}</p><div class="wares">${['now', 'chips', 'back', 'later'].map(of).join('') || '<p class="note">Sold out.</p>'}</div>`);
}
export function sellList(ui, G) {
  const list = [...G.hero.inv.items].sort((a, b) => Boolean(a.it.chip) - Boolean(b.it.chip) || a.y - b.y || a.x - b.x);
  return panel('left', 'Voss', list.length ? `<p class="say">${list.length === 1 ? 'One thing' : `${list.length} things`} in your bag. What you wear is not here.</p><div class="wares">${list.map((e) => row(G, 'inv', e, sellPrice(e.it))).join('')}</div>` : '<p class="note">Your bag is empty.</p>');
}
