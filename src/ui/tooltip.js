import { baseOf, itemLines, sellPrice, openTo, enough } from '../game/items.js';
import { setPieces, rivalsOf } from '../game/hero.js';
import { fitFor, beats, wasted } from '../game/fit.js';
import { settings } from '../core/save.js';
import { placesOf } from './pieces.js';
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const linesHtml = (lines) => lines.map(({ t, c }) => (c?.startsWith?.('#') ? `<div style="color:${c}">${esc(t) || '&nbsp;'}</div>` : `<div class="t-${c || 'plain'}">${esc(t) || '&nbsp;'}</div>`)).join('');
const ctxFor = (G) => ({ cls: G.hero.cls, level: G.hero.level, attrs: G.S, setPieces: (id) => setPieces(G.hero, id), places: (id) => placesOf(G.hero, id) });

/** Fit Check is on unless you ask for the classic cards. */
export const advised = () => settings.advice !== 'classic';
/** The green arrow: this beats what you wear, and you can wear it now. */
export const better = (hero, it) => advised() && beats(hero, it);
export const VERDICT = { better: ['▲', 'Better for you'], trade: ['◆', 'Trade-off'], same: ['=', 'About the same for you'], worse: ['▼', 'Worse for you'], not: ['▼', 'Not for your build'] };
const signed = (v, what) => (v ? `${v > 0 ? '+' : '-'}${Math.abs(v)}% ${what}` : ''), ASIDE = { move: 'movement speed', mf: 'rare finds' };
/** Which side things you wear two of are drawn on. */
const LEFT = ['module1', 'weapon'];
/** What changes, in a few words: '+8% damage, -2% toughness'. */
export const fitWords = (f) => [signed(f.dmg, 'damage'), signed(f.tough, 'toughness'), ...[...f.more, ...f.less].map(([k, v]) => signed(v, ASIDE[k])), f.loses ? 'loses a special power' : ''].filter(Boolean).join(', ');
/** What Fit Check has to say about a thing, or nothing. */
export function fitHtml(G, it) {
  const f = advised() ? fitFor(G.hero, it) : null; if (!f) return ''; const [mark, words] = VERDICT[f.kind], say = f.room && f.kind === 'worse' ? 'Worse as it is' : words, nums = [signed(f.dmg, 'damage'), signed(f.tough, 'toughness'), ...[...f.more, ...f.less].map(([k, v]) => signed(v, ASIDE[k]))].filter(Boolean).join(', ');
  const notes = [f.why, f.spare ? `With your other weapon${it.dmg ? ' replaced' : ''}: ${[signed(f.spare.dmg, 'damage'), signed(f.spare.tough, 'toughness')].filter(Boolean).join(', ')}` : '', f.two ? `In place of your ${LEFT.includes(f.slot) ? 'left' : 'right'} ${it.dmg ? baseOf(it).type : 'module'}` : '', f.loses ? 'You would lose a special power' : '', f.gains ? 'Its special power is not counted' : '', f.room ? `${f.room} empty socket${f.room > 1 ? 's' : ''} to fill` : ''].filter(Boolean);
  return `<div class="fit ${f.kind}"><b>${mark} ${f.later ? `${f.later}: ${say[0].toLowerCase()}${say.slice(1)}` : say}</b>${nums ? `<span>${nums}</span>` : ''}${notes.map((t) => `<small>${esc(t)}</small>`).join('')}</div>`;
}

/** Item card, with what you are wearing beside it when that helps. */
export function itemTip(G, it, { worn, price, sell, hint, chips } = {}) {
  const ctx = ctxFor(G), lines = itemLines(it, ctx);
  if (price) lines.push({ t: `Price: ${price} credits`, c: G.hero.credits < price ? 'bad' : 'gold' });
  if (sell) lines.push({ t: `Sells for ${sellPrice(it)} credits`, c: 'gold' });
  if (chips && !it.chip) { const could = openTo(it).filter((p) => enough(p, chips, it.chips.length)); for (const p of could.slice(0, 3)) lines.push({ t: `Your chips can run ${p.name}: ${p.chips.slice(it.chips.length).join(' · ')}`, c: 'proto' }); if (could.length > 3) lines.push({ t: `and ${could.length - 3} more. Sable has the list`, c: 'dim' }); }
  if (hint) lines.push({ t: hint, c: 'hint' });
  if (advised()) for (const l of lines) if (l.k && wasted(G.hero, l.k)) l.c = 'off';
  const fit = worn ? '' : fitHtml(G, it), to = fit && fitFor(G.hero, it).slot; let html = `<div class="card">${fit}${linesHtml(lines)}</div>`;
  if (!worn && !it.chip && it.known) {
    const all = rivalsOf(G.hero, it), two = all.length > 1 && all.some(([, , off]) => !off); if (two && to) for (const r of all) r[2] = r[0] === to;
    if (all.length) html += `<div class="worns">${all.map(([k, cur, off]) => `<div class="card worn"><div class="t-hint">Equipped${two ? `, ${LEFT.includes(k) ? 'left' : 'right'}${off ? ' (this one comes off)' : ''}` : ''}</div>${linesHtml(itemLines(cur, ctx))}</div>`).join('')}</div>`;
  }
  return html;
}
