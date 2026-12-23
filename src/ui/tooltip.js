import { itemLines, sellPrice } from '../game/items.js';
import { setPieces, slotFor } from '../game/hero.js';
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const linesHtml = (lines) => lines.map(({ t, c }) => (c?.startsWith?.('#') ? `<div style="color:${c}">${esc(t) || '&nbsp;'}</div>` : `<div class="t-${c || 'plain'}">${esc(t) || '&nbsp;'}</div>`)).join('');
const ctxFor = (G) => ({ level: G.hero.level, attrs: G.S, setPieces: (id) => setPieces(G.hero, id) });

/** Item card, with what you are wearing beside it when that helps. */
export function itemTip(G, it, { worn, price, sell, hint } = {}) {
  const ctx = ctxFor(G), lines = itemLines(it, ctx);
  if (price) lines.push({ t: `Price: ${price} credits`, c: G.hero.credits < price ? 'bad' : 'gold' });
  if (sell) lines.push({ t: `Sells for ${sellPrice(it)} credits`, c: 'gold' });
  if (hint) lines.push({ t: hint, c: 'hint' });
  let html = `<div class="card">${linesHtml(lines)}</div>`;
  if (!worn && !it.chip && it.known) {
    const cur = G.hero.equip[slotFor(G.hero, it)];
    if (cur) html += `<div class="card worn"><div class="t-hint">Equipped</div>${linesHtml(itemLines(cur, ctx))}</div>`;
  }
  return html;
}
