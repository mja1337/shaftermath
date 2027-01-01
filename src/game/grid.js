// The D2 packing puzzle: items with shapes in a grid. A container is { w, h, items: [{ it, x, y }] }.
import { baseOf, RARITY } from './items.js';

export const makeGrid = (w, h) => ({ w, h, items: [] });
const size = (it) => baseOf(it);

export function overlapping(g, it, x, y, ignore) {
  const { w, h } = size(it);
  return g.items.filter((e) => e.it !== ignore && x < e.x + size(e.it).w && x + w > e.x && y < e.y + size(e.it).h && y + h > e.y);
}
export const inBounds = (g, it, x, y) => x >= 0 && y >= 0 && x + size(it).w <= g.w && y + size(it).h <= g.h;
export const canPlace = (g, it, x, y) => inBounds(g, it, x, y) && overlapping(g, it, x, y).length === 0;
export const entryAt = (g, x, y) => g.items.find((e) => x >= e.x && x < e.x + size(e.it).w && y >= e.y && y < e.y + size(e.it).h) || null;

export function findSpot(g, it) {
  for (let x = 0; x < g.w; x++) for (let y = 0; y < g.h; y++) if (canPlace(g, it, x, y)) return { x, y };
  return null;
}
export function autoPlace(g, it) {
  const s = findSpot(g, it);
  if (s) g.items.push({ it, ...s });
  return Boolean(s);
}
export function removeItem(g, it) {
  const i = g.items.findIndex((e) => e.it === it);
  if (i >= 0) g.items.splice(i, 1);
  return i >= 0;
}

/** Repacks the grid, biggest first. Leaves everything where it was if the new packing would not fit. */
export function sortGrid(g) {
  const TYPE_ORDER = ['rifle', 'shotgun', 'hammer', 'shield', 'chest', 'pick', 'blade', 'tool', 'pistol', 'relay', 'helm', 'gloves', 'boots', 'focus', 'belt', 'implant', 'module', 'relic', 'chip'];
  const list = g.items.map((e) => e.it).sort((a, b) => {
    const A = size(a), Bs = size(b);
    return Bs.h - A.h || Bs.w * Bs.h - A.w * A.h || TYPE_ORDER.indexOf(A.type) - TYPE_ORDER.indexOf(Bs.type) || RARITY[b.rarity].rank - RARITY[a.rarity].rank || (a.chip || '').localeCompare(b.chip || '');
  });
  const next = makeGrid(g.w, g.h);
  if (!list.every((it) => autoPlace(next, it))) return false;
  g.items = next.items;
  return true;
}
