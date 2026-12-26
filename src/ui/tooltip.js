import { itemLines, sellPrice, openTo, enough } from '../game/items.js';
import { setPieces, rivalsOf } from '../game/hero.js';
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const linesHtml = (lines) => lines.map(({ t, c }) => (c?.startsWith?.('#') ? `<div style="color:${c}">${esc(t) || '&nbsp;'}</div>` : `<div class="t-${c || 'plain'}">${esc(t) || '&nbsp;'}</div>`)).join('');
const ctxFor = (G) => ({ level: G.hero.level, attrs: G.S, setPieces: (id) => setPieces(G.hero, id) });

/** Item card, with what you are wearing beside it when that helps. */
export function itemTip(G, it, { worn, price, sell, hint, chips } = {}) {
  const ctx = ctxFor(G), lines = itemLines(it, ctx);
  if (price) lines.push({ t: `Price: ${price} credits`, c: G.hero.credits < price ? 'bad' : 'gold' });
  if (sell) lines.push({ t: `Sells for ${sellPrice(it)} credits`, c: 'gold' });
  if (chips && !it.chip) { const could = openTo(it).filter((p) => enough(p, chips, it.chips.length)); for (const p of could.slice(0, 3)) lines.push({ t: `Your chips can run ${p.name}: ${p.chips.slice(it.chips.length).join(' · ')}`, c: 'proto' }); if (could.length > 3) lines.push({ t: `and ${could.length - 3} more. Sable has the list`, c: 'dim' }); }
  if (hint) lines.push({ t: hint, c: 'hint' });
  let html = `<div class="card">${linesHtml(lines)}</div>`;
  if (!worn && !it.chip && it.known) {
    const all = rivalsOf(G.hero, it), two = all.length > 1 && all.every(([k]) => k.startsWith('module'));
    if (all.length) html += `<div class="worns">${all.map(([k, cur, off]) => `<div class="card worn"><div class="t-hint">Equipped${two ? `, ${k === 'module1' ? 'left' : 'right'}${off ? ' (this one comes off)' : ''}` : ''}</div>${linesHtml(itemLines(cur, ctx))}</div>`).join('')}</div>`;
  }
  return html;
}
