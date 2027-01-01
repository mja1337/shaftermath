// Item pictures for the bag and the floor, and skill icons.
import { makeCanvas, shade, rgba } from './iso.js';
import { BASES } from '../data/bases.js';
import { CHIP } from '../data/named.js';
import { SHEETS, DOTS, PICTURES } from '../data/pictures.js';
import { RELICS } from '../data/relics.js';

export const CELL = 40;
const METAL = ['#8b8d8c', '#6f93b3', '#6a6d7d', '#c3c8da', '#3d2b30', '#7fb9c8', '#1c2233'], TRIM = ['#b06f3a', '#3fc0f0', '#ff8f3c', '#b87bff', '#ff4a3a', '#37e6ff', '#cfeaff'];
const cache = new Map(), urls = new Map();
/** The photographs of every item. The first sheet arrives after the game has started, the second once something from the fifth or seventh tier is shown, and the third once something from the sixth is. */
const albums = [], asked = []; let fresh = null;
/** then: called whenever there are new pictures. */
export async function openAlbum(then, i = 0) {
  if (then) fresh = then; const r = await fetch(SHEETS[i]); if (!r.ok) throw new Error(`No item pictures (${r.status})`);
  albums[i] = await createImageBitmap(await r.blob()); if (!i) { cache.clear(); urls.clear(); } else for (const key in PICTURES) if (PICTURES[key][2] === i) { cache.delete(key); urls.delete(key); } fresh?.(); await printAlbum(i);
}
/** Where an item's photograph is, if its sheet is here. Asking for one is what fetches the second sheet or the third. If that fails, it is tried again half a minute later. */
function found(key) {
  const at = PICTURES[key], i = at?.[2] || 0; if (!at || albums[i]) return at; if (i && albums[0] && Date.now() > (asked[i] || 0)) { asked[i] = Date.now() + 30000; openAlbum(null, i).catch((e) => console.warn('More item pictures unavailable:', e)); } return null;
}
/** Gets every picture ready for the panels a little at a time, so that opening a full shop never has to wait for them. */
async function printAlbum(i) {
  const all = [...Object.keys(PICTURES).filter((k) => !/^(chip|stim|cell)/.test(k) && (PICTURES[k][2] || 0) === i).map((k) => { const [base, kind] = k.split('.'); return { base, rarity: { s: 'set', u: 'unique' }[kind] || kind || 'normal' }; }), ...(i ? [] : Object.keys(CHIP)).map((chip) => ({ base: 'chip', chip, rarity: 'normal' }))];
  for (const it of all) { const key = fileOf(it), c = paint(it), b = await new Promise((ok) => { c.toBlob(ok); }); if (b && !urls.has(key)) urls.set(key, URL.createObjectURL(b)); }
}
/** What an item's photograph is filed under. */
const pictureOf = (it) => (it.relic ? `relic.${it.relic}` : it.chip ? `chip${CHIP[it.chip].rank}` : BASES[it.base].jewel ? `${it.base}.${it.rarity}` : it.rarity === 'unique' || it.protocol ? `${it.base}.u` : it.rarity === 'set' ? `${it.base}.s` : it.base);
const fileOf = (it) => it.chip || pictureOf(it);
/** Until then, or if it never comes: set by the 3D renderer to draw an item from its model in the game. Without that, icons are drawn by hand below. */
let photo = null;
export function setPhotographer(fn) { photo = fn; cache.clear(); urls.clear(); }

const lin = (g, x0, y0, x1, y1, c) => { const l = g.createLinearGradient(x0, y0, x1, y1); l.addColorStop(0, shade(c, 0.32)); l.addColorStop(0.45, c); l.addColorStop(1, shade(c, -0.5)); return l; };
const path = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
function shape(g, pts, c, o = {}) { path(g, pts); const ys = pts.map((p) => p[1]), xs = pts.map((p) => p[0]); g.fillStyle = o.flat ? c : lin(g, Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), c); g.fill(); g.lineWidth = 1.6; g.strokeStyle = '#0b0d10'; g.lineJoin = 'round'; g.stroke(); }
const rect = (g, x, y, w, h, c, o) => shape(g, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], c, o);
function disc(g, x, y, r, c, sq = 1) { g.beginPath(); g.ellipse(x, y, r, r * sq, 0, 0, 7); const l = g.createRadialGradient(x - r * 0.35, y - r * 0.35 * sq, r * 0.1, x, y, r); l.addColorStop(0, shade(c, 0.4)); l.addColorStop(0.6, c); l.addColorStop(1, shade(c, -0.5)); g.fillStyle = l; g.fill(); g.lineWidth = 1.6; g.strokeStyle = '#0b0d10'; g.stroke(); }
const glow = (g, x, y, r, c) => { const l = g.createRadialGradient(x, y, 0, x, y, r); l.addColorStop(0, '#ffffff'); l.addColorStop(0.3, c); l.addColorStop(1, rgba(c, 0)); g.fillStyle = l; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const tilt = (g, W, H, a, fn) => { g.save(); g.translate(W / 2, H / 2); g.rotate(a); fn(); g.restore(); };

// Each draws into a W x H box. m: metal, t: trim, k: tier 0-6
const DRAW = {
  pistol: (g, W, H, m, t, k) => tilt(g, W, H, -0.35, () => { shape(g, [[-6, 2], [6, 2], [2, 24], [-11, 24]], '#3a3330'); rect(g, -25, -12 - k, 50, 14 + k, m); rect(g, 25, -8, 5 + k * 2, 6, shade(m, -0.3)); rect(g, -18, -16 - k, 10, 5, shade(m, -0.2)); g.fillStyle = t; g.fillRect(-8, -7, 24, 3); }),
  rifle: (g, W, H, m, t, k) => tilt(g, W, H, -1.05, () => { shape(g, [[-52, -4], [-28, -7], [-28, 8], [-50, 14]], '#4a3a2c'); rect(g, -30, -9, 46, 16, m); rect(g, 16, -5, 34 + k * 2, 6, shade(m, -0.25)); shape(g, [[-8, 7], [4, 7], [0, 24], [-10, 22]], shade(m, -0.4)); rect(g, -16, -16, 24, 6, shade(m, -0.35)); g.fillStyle = t; g.fillRect(-20, -4, 30, 3); if (k) glow(g, 50 + k * 2, -2, 6 + k, t); }),
  shotgun: (g, W, H, m, t, k) => tilt(g, W, H, -1.05, () => { shape(g, [[-50, -2], [-26, -8], [-26, 8], [-48, 16]], '#5a3d26'); rect(g, -28, -10, 32, 18, m); rect(g, 2, -10, 44, 7, shade(m, -0.15)); rect(g, 2, -2, 44, 7, shade(m, -0.35)); rect(g, 10, -1, 20, 9, '#6b4a2a'); g.fillStyle = t; g.fillRect(-22, -4, 18, 4); if (k > 1) glow(g, 47, -3, 9, t); }),
  blade: (g, W, H, m, t, k) => { const x = W / 2; shape(g, [[x - 5, 78], [x - 6, 22], [x + 1, 6], [x + 7, 24], [x + 5, 78]], k > 1 ? shade(t, 0.15) : m); g.strokeStyle = k ? t : shade(m, 0.4); g.lineWidth = 2; g.beginPath(); g.moveTo(x, 74); g.lineTo(x, 20); g.stroke(); rect(g, x - 11, 77, 22, 6, shade(m, -0.2)); rect(g, x - 4, 83, 8, 24, '#3a2c22'); disc(g, x, 109, 4.5, t); if (k > 1) { g.globalCompositeOperation = 'lighter'; glow(g, x, 45, 26, rgba(t, 0.4).startsWith('rgba') ? t : t); g.globalCompositeOperation = 'source-over'; } },
  hammer: (g, W, H, m, t, k) => { const x = W / 2; rect(g, x - 4, 34, 8, 80, '#5a4030'); rect(g, x - 5, 82, 10, 22, '#2e2620'); shape(g, [[x - 31, 12], [x + 25, 12], [x + 31, 20], [x + 31, 38], [x + 25, 46], [x - 31, 46]], m); rect(g, x - 31, 9, 13, 40, shade(m, -0.25)); g.fillStyle = t; g.fillRect(x - 10, 26, 28, 5); if (k) glow(g, x + 4, 28, 9 + k * 2, t); },
  focus: (g, W, H, m, t, k) => { const x = W / 2, c = ['#8fa8c8', '#5cc8ff', '#ff9a5c', '#b87bff', '#ff4a3a', '#7fe3f2', '#dff2ff'][k]; shape(g, [[x - 8, 52], [x + 8, 52], [x + 5, 74], [x - 5, 74]], shade(m, -0.3)); shape(g, [[x - 13, 46], [x - 4, 54], [x + 4, 54], [x + 13, 46], [x + 9, 58], [x - 9, 58]], m); shape(g, [[x, 6], [x + 11, 26], [x + 6, 50], [x - 6, 50], [x - 11, 26]], c); shape(g, [[x, 6], [x + 3, 28], [x - 6, 50], [x - 11, 26]], shade(c, 0.35)); g.globalCompositeOperation = 'lighter'; glow(g, x, 30, 20, rgba(c, 1) && c); g.globalCompositeOperation = 'source-over'; },
  tool: (g, W, H, m, t, k) => { const x = W / 2; rect(g, x - 5, 40, 10, 68, m); rect(g, x - 6, 74, 12, 32, '#3b3128'); g.fillStyle = t; g.fillRect(x - 2, 46, 4, 22); shape(g, [[x - 14, 8], [x - 6, 6], [x - 5, 24], [x + 5, 24], [x + 6, 6], [x + 14, 8], [x + 13, 30], [x + 6, 42], [x - 6, 42], [x - 13, 30]], shade(m, 0.05)); glow(g, x, 16, 10 + k * 2, ['#8df0ff', '#8df0ff', '#ffb35c', '#c79bff', '#ff5a48', '#37e6ff', '#dff2ff'][k]); },
  pick: (g, W, H, m, t, k) => { const x = W / 2; rect(g, x - 3, 24, 6, 88, k > 1 ? '#23282c' : '#6b4a2c'); rect(g, x - 4.5, 82, 9, 27, '#2e2620'); g.fillStyle = t; for (const y of [88, 95, 102]) g.fillRect(x - 4.5, y, 9, 1.8); shape(g, [[x - 18, 37], [x - 13, 21], [x - 5, 12], [x + 6, 11], [x + 14, 17], [x + 18, 27], [x + 11, 26], [x + 5, 23], [x - 5, 24], [x - 11, 29]], m); rect(g, x - 5.5, 9, 11, 18, shade(m, -0.28)); if (k) glow(g, x, 18, 5 + k * 1.4, t); if (k > 1) glow(g, x - 17, 35, 5 + k, t); },
  shield: (g, W, H, m, t, k) => { shape(g, [[10, 14], [40, 6], [70, 14], [70, 70], [40, 114], [10, 70]], m); shape(g, [[20, 24], [40, 18], [60, 24], [60, 66], [40, 98], [20, 66]], shade(m, -0.25)); rect(g, 26, 34, 28, 12, k ? shade(t, -0.1) : '#20262b'); g.fillStyle = t; g.fillRect(37, 54, 6, 26); if (k > 1) glow(g, 40, 40, 22, t); },
  relay: (g, W, H, m, t, k) => { rect(g, 14, 30, 52, 38, m); rect(g, 21, 37, 26, 20, '#0f2028'); g.strokeStyle = t; g.lineWidth = 2; g.beginPath(); g.moveTo(24, 50); g.lineTo(30, 42); g.lineTo(35, 53); g.lineTo(44, 44); g.stroke(); disc(g, 57, 42, 4, t); disc(g, 57, 55, 4, shade(m, -0.3)); for (const x of [22, 58]) { rect(g, x - 2, 10 - k, 4, 21 + k, shade(m, -0.3)); glow(g, x, 9 - k, 6 + k, t); } },
  helm: (g, W, H, m, t, k) => { g.beginPath(); g.moveTo(12, 50); g.bezierCurveTo(8, 6, 72, 6, 68, 50); g.lineTo(66, 66); g.lineTo(52, 72); g.lineTo(28, 72); g.lineTo(14, 66); g.closePath(); const c = k ? m : '#c79a35'; g.fillStyle = lin(g, 12, 10, 68, 72, c); g.fill(); g.strokeStyle = '#0b0d10'; g.lineWidth = 1.6; g.stroke(); if (k) { shape(g, [[18, 38], [62, 38], [58, 54], [44, 58], [36, 58], [22, 54]], shade(t, -0.1)); g.fillStyle = 'rgba(255,255,255,.4)'; path(g, [[23, 41], [40, 41], [32, 50], [26, 50]]); g.fill(); } else { rect(g, 6, 50, 68, 9, shade(c, -0.2)); disc(g, 40, 32, 8, '#ffe9b0'); } if (k === 3) shape(g, [[36, 4], [44, 4], [43, 32], [37, 32]], t); },
  chest: (g, W, H, m, t, k) => { shape(g, [[14, 14], [30, 10], [40, 20], [50, 10], [66, 14], [74, 40], [62, 46], [62, 106], [40, 114], [18, 106], [18, 46], [6, 40]], k ? m : '#8a6a42'); shape(g, [[22, 34], [38, 38], [38, 66], [22, 60]], shade(k ? m : '#8a6a42', 0.1)); shape(g, [[58, 34], [42, 38], [42, 66], [58, 60]], shade(k ? m : '#8a6a42', -0.12)); for (let i = 0; i < 3; i++) rect(g, 24, 70 + i * 11, 32, 8, shade(k ? m : '#8a6a42', -0.2 - i * 0.05)); if (k) glow(g, 40, 50, 7 + k * 2, t); else { g.fillStyle = '#e8c33a'; g.fillRect(20, 62, 40, 4); } },
  gloves: (g, W, H, m, t, k) => { for (const s of [0, 1]) { g.save(); if (s) { g.translate(80, 8); g.scale(-1, 1); } const c = k ? m : '#8a6238'; shape(g, [[10, 62], [8, 36], [6, 24], [11, 22], [14, 34], [14, 14], [19, 13], [21, 32], [22, 11], [27, 11], [28, 33], [31, 16], [35, 18], [34, 44], [30, 64]], c); rect(g, 8, 56, 25, 12, shade(c, -0.25)); g.fillStyle = t; g.fillRect(11, 60, 19, 3); g.restore(); } },
  belt: (g, W, H, m, t, k) => { rect(g, 3, 12, 74, 16, k ? shade(m, -0.2) : '#6b4a2c'); for (const x of [8, 20, 54, 66]) rect(g, x, 9, 9, 20, k ? m : '#8a6238'); rect(g, 31, 8, 18, 23, m); rect(g, 36, 13, 8, 13, t); },
  boots: (g, W, H, m, t, k) => { for (const s of [0, 1]) { const x = s ? 36 : 4, y = s ? 6 : 0, c = k ? m : '#7a5636'; shape(g, [[x + 6, 10 + y], [x + 24, 10 + y], [x + 24, 42 + y], [x + 40, 54 + y], [x + 40, 66 + y], [x + 4, 66 + y]], c); rect(g, x + 3, 62 + y, 38, 7, '#23262a'); rect(g, x + 5, 16 + y, 20, 7, shade(c, -0.25)); g.fillStyle = t; g.fillRect(x + 8, 32 + y, 14, 3); if (k === 3) glow(g, x + 8, 66 + y, 8, t); } },
  relic: (g, W, H, m, t, k, c) => { rect(g, 6, 8, 28, 25, c === RELICS.transfer.color ? '#eee6d2' : '#4a3226'); g.fillStyle = c === RELICS.transfer.color ? '#2a2c30' : '#d8cba6'; for (let i = 0; i < 4; i++) g.fillRect(10, 12 + i * 4, i === 3 ? 9 : 16, 1.5); disc(g, 27, 27, 5, c); },
  implant: (g, W, H, m, t, k, c) => { g.strokeStyle = shade(c, -0.1); g.lineWidth = 1.6; for (const [x, y] of [[4, 8], [36, 8], [4, 32], [36, 32], [20, 2], [20, 38]]) { g.beginPath(); g.moveTo(20, 20); g.lineTo(x, y); g.stroke(); } disc(g, 20, 20, 11, '#5a6470'); disc(g, 20, 20, 6, c); glow(g, 20, 20, 9, c); },
  module: (g, W, H, m, t, k, c) => { disc(g, 20, 20, 15, '#8a8f98'); g.beginPath(); g.arc(20, 20, 8, 0, 7); g.fillStyle = '#101318'; g.fill(); g.stroke(); for (let i = 0; i < 6; i++) { const a = i * 1.047; g.fillStyle = c; g.beginPath(); g.arc(20 + Math.cos(a) * 11.5, 20 + Math.sin(a) * 11.5, 1.8, 0, 7); g.fill(); } glow(g, 20, 20, 8, c); },
};
export const CHIP_HUE = ['#c9c2b2', '#ff9a5c', '#7fd8ff', '#c9a2ff', '#9be564', '#ffd76a', '#ff6a7a', '#6affd8', '#ffffff', '#ff5ca8', '#ffb000', '#ff3b30'];

export function itemCanvas(it) { const key = fileOf(it); let c = cache.get(key); if (!c) cache.set(key, c = paint(it)); return c; }
function paint(it) {
  const b = BASES[it.base], hue = it.relic ? RELICS[it.relic].color : { magic: '#6a8cff', rare: '#ffe45c', set: '#3fdc5a', unique: '#ffb040' }[it.rarity] || '#8df0ff';
  const at = found(pictureOf(it)), album = albums[at?.[2] || 0], k = at ? DOTS / CELL : 2, c = makeCanvas(b.w * CELL * k, b.h * CELL * k);
  const g = c.getContext('2d'); g.scale(k, k);
  const W = b.w * CELL, H = b.h * CELL, pic = at ? album : photo?.(it, it.chip ? CHIP[it.chip].rank - 1 : 0, c.width, c.height);
  if (pic) {
    if (at) g.drawImage(album, at[0], at[1], c.width, c.height, 0, 0, W, H); else g.drawImage(pic, 0, 0, W, H);
    if (it.chip) { g.fillStyle = CHIP_HUE[CHIP[it.chip].rank - 1]; g.font = '700 10px ui-monospace, Menlo, monospace'; g.textAlign = 'center'; g.shadowColor = '#000'; g.shadowBlur = 4; g.fillText(it.chip, 20, 23.5); }
  } else if (it.chip) {
    const h = CHIP_HUE[CHIP[it.chip].rank - 1];
    g.fillStyle = '#c9a24a'; for (let i = 0; i < 4; i++) { g.fillRect(9 + i * 6.5, 3, 3, 34); g.fillRect(3, 9 + i * 6.5, 34, 3); }
    rect(g, 7, 7, 26, 26, '#23292f'); g.fillStyle = h; g.font = '700 10px ui-monospace, Menlo, monospace'; g.textAlign = 'center'; g.fillText(it.chip, 20, 23.5); g.fillRect(11, 27, 18, 1.6);
  } else {
    const special = it.rarity === 'unique' || it.protocol, set = it.rarity === 'set';
    DRAW[b.type](g, W, H, special ? shade('#b08a48', b.tier * 0.06) : set ? '#5f9a6a' : METAL[b.tier], special ? '#ffcf5a' : set ? '#7dffa0' : TRIM[b.tier], b.tier, hue);
  }
  return c;
}
export function itemUrl(it) { const key = fileOf(it); let u = urls.get(key); if (!u) urls.set(key, u = itemCanvas(it).toDataURL()); return u; }

/** A stim or an energy cell of some grade, for the HUD. Null until the photographs are here. */
export function supplyUrl(kind, grade) {
  const key = kind + grade, at = found(key), album = albums[0]; if (!at) return null; let u = urls.get(key);
  if (!u) { const c = makeCanvas(DOTS, DOTS); c.getContext('2d').drawImage(album, at[0], at[1], DOTS, DOTS, 0, 0, DOTS, DOTS); urls.set(key, u = c.toDataURL()); } return u;
}

const GLYPH = {
  twincut: '<path d="M4 3c7 2 12 7 14 14M20 3C13 5 8 10 6 17"/><path d="M20 21l-5-3 5-3zM4 21l5-3-5-3z" class="f"/>', hookline: '<path d="M2 22l3-3"/><circle cx="7.500" cy="16.500" r="2.300"/><circle cx="11.500" cy="12.500" r="2.300"/><path d="M13.500 10.500 17 7M12 5c1-3 5-4 8-2 3 3 2 8-2 9"/><path d="M20 13l-4 1 1-4z" class="f"/>',
  breakthrough: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/><path d="M13 3l-3 6 4 3-4 4 2 5M1 12h6"/><path d="M6 9l5 3-5 3z" class="f"/>', secondwind: '<path d="M12 21C5 16 2 12 3 8c1-4 6-5 9-1 3-4 8-3 9 1 1 4-2 8-9 13z" class="f"/><path d="M1 13h6l2-4 3 7 2-4h9" stroke="#0b0d10"/>',
  brace: '<path d="M5 21 18 8M19 21 6 8"/><path d="M14 4c4-1 8 1 8 6M10 4c-4-1-8 1-8 6"/><path d="M12 9V2M9 3l1 2M15 3l-1 2"/>', doubleshift: '<circle cx="12" cy="12" r="8"/><path d="M12 7v5l4 2M4 2 1 6M20 2l3 4M8 22l-1 1M16 22l1 1"/>',
  scatter: '<circle cx="12" cy="12" r="3.500" class="f"/><path d="M12 5V1M12 23v-4M5 12H1M23 12h-4M7 7 4 4M20 20l-3-3M17 7l3-3M4 20l3-3"/>', shoulder: '<path d="M2 7h6M1 12h7M2 17h6"/><path d="M12 4c7 0 10 4 10 8s-3 8-10 8c3-5 3-11 0-16z" class="f"/>',
  bringdown: '<path d="M1 3h22M4 3l3 5 3-5M13 3l3 7 4-7M2 21h20"/><path d="M6 13l4-1 3 3-2 4-5-1zM15 16l3-2 3 3-2 3h-3z" class="f"/>',
  attack: '<path d="M4 20 16 8m-1-3 4 4M13 4l7 7M6 15l3 3"/>', burst: '<path d="M3 7h9M3 12h13M3 17h9"/><path d="M14 5l3 2-3 2zM18 10l3 2-3 2zM14 15l3 2-3 2z" class="f"/>',
  grenade: '<circle cx="11" cy="14" r="6" class="f"/><path d="M11 8V5h5l3 4M11 5H8"/>', rail: '<path d="M2 12h20" stroke-width="3"/><path d="M6 7l4 5-4 5M13 7l4 5-4 5"/>',
  strike: '<path d="M5 19 13 11"/><path d="M11 5l8 8 2-4-6-6z" class="f"/><path d="M4 8l3 1M8 3l1 3"/>', charge: '<path d="M3 8h7M2 12h9M3 16h7"/><path d="M12 5l9 7-9 7z" class="f"/>',
  slam: '<path d="M12 2v9M8 8l4 5 4-5"/><path d="M3 20c2-4 5-5 9-5s7 1 9 5" /><path d="M5 14l-2-2M19 14l2-2"/>', stims: '<path d="M5 19l4-4M8 12l4 4 6-6-4-4zM15 4l5 5M12 8l2 2"/>',
  plating: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z" class="f"/><path d="M12 3v18M4 11h16" stroke="#0b0d10"/>', rally: '<path d="M4 10v4h4l7 5V5L8 10z" class="f"/><path d="M18 8c2 2 2 6 0 8M20 5c4 4 4 10 0 14"/>',
  ember: '<path d="M4 20 15 9"/><path d="M20 4c0 5-3 8-7 8 0-4 2-8 7-8z" class="f"/>', immolate: '<path d="M12 3c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 1-3-1-6 1-10z" class="f"/><path d="M3 21h18"/>',
  flare: '<circle cx="8" cy="16" r="5" class="f"/><path d="M12 12l8-9M14 16l7-6M8 10l5-7"/>', shard: '<path d="M4 20 8 8l3 9zM12 20l1-14 4 13zM18 18l2-9 2 8z" class="f"/>',
  nova: '<path d="M12 2v20M3 7l18 10M21 7 3 17"/><circle cx="12" cy="12" r="3" class="f"/>', barrier: '<path d="M12 2l8 5v10l-8 5-8-5V7z"/><path d="M12 7l4 2.500v5L12 17l-4-2.500v-5z" class="f"/>',
  spark: '<path d="M3 12l5-5 1 5 5-6 0 6 7-4M5 18l5-3 2 3 6-4"/>', blink: '<circle cx="6" cy="17" r="3"/><circle cx="17" cy="7" r="4" class="f"/><path d="M8 14l5-4" stroke-dasharray="2 2"/>', chain: '<path d="M13 2 6 12h5l-3 10 10-13h-6z" class="f"/>',
  drone: '<path d="M4 7h5M15 7h5M6 7l4 4M18 7l-4 4"/><circle cx="12" cy="13" r="4" class="f"/><path d="M12 17v4"/>', repair: '<path d="M12 5v14M5 12h14" stroke-width="4"/><circle cx="12" cy="12" r="10"/>',
  walker: '<path d="M5 6h12l3 3-3 4H5z" class="f"/><path d="M8 13l-3 4 1 4M15 13l3 4-1 4M20 9h3"/>', turret: '<path d="M6 7h9v6H6z" class="f"/><path d="M15 9h7M15 11h7M10 13v3M4 21l6-5 6 5"/>',
  flamer: '<path d="M4 8h7v6H4z" class="f"/><path d="M8 14v3M3 21l5-4 5 4"/><path d="M12 11c4-5 6 1 10-3-2 6-5 7-10 5z" class="f"/>', pylon: '<circle cx="12" cy="5" r="3" class="f"/><path d="M12 8v12M7 21h10M8 13h8M6 3 3 5M18 3l3 2M7 9l-3 1M17 9l3 1"/>',
  mine: '<path d="M4 15c0-5 16-5 16 0z" class="f"/><path d="M3 18h18M12 6v4M7 8l1 2M17 8l-1 2"/>', gas: '<path d="M8 6h6v3l2 2v9H6v-9l2-2z" class="f"/><path d="M18 5c2 0 2 3 4 3M18 9c2 0 2 3 4 3M9 3h4"/>',
  overclock: '<circle cx="12" cy="13" r="8"/><path d="M12 13l5-5M9 2h6M12 2v3" /><circle cx="12" cy="13" r="2" class="f"/>',
};
/** The small marks for the two versions of a skill: what is different about it, at a glance. */
const SIGNS = {
  hop: '<path d="M2 14 7 5l4 8 5-9M16 4l-4 1M16 4l1 4"/>', plant: '<path d="M10 2v9M6 8l4 4 4-4M3 17h14"/>', many: '<g class="f"><circle cx="10" cy="4.500" r="2.500"/><circle cx="4.500" cy="14" r="2.500"/><circle cx="15.500" cy="14" r="2.500"/></g>', pull: '<path d="M2 10h5M5 7l3 3-3 3M18 10h-5M15 7l-3 3 3 3M10 2v3M10 18v-3"/>',
  bank: '<path d="M3 17 9 4l5 11M14 15l-4-1M14 15l1-4M2 2h16"/>', one: '<circle cx="10" cy="10" r="5.500" class="f"/>', round: '<path d="M16.500 8A7 7 0 1 0 17 11.500M17.500 3.500v5h-5"/>', wave: '<path d="M3 5c4 3 4 7 0 10M8 4c5 4 5 8 0 12M13 3c6 5 6 9 0 14"/>',
  fire: '<path d="M10 2c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-6 2 1 3 2 3 4 1-2 1-5 0-8z" class="f"/>', leap: '<path d="M2 16C5 3 13 3 16 13M12 11l4 3 2-5"/>', line: '<path d="M2 10h16" stroke-width="4"/>', speed: '<path d="M3 4l6 6-6 6M10 4l6 6-6 6"/>', heal: '<path d="M10 3v14M3 10h14" stroke-width="4"/>',
  burst: '<path d="M10 1v5M10 14v5M1 10h5M14 10h5M4 4l3 3M13 13l3 3M16 4l-3 3M7 13l-3 3"/>', shield: '<path d="M10 2l7 3v5c0 4-3 7-7 8-4-1-7-4-7-8V5z" class="f"/>', frail: '<path d="M10 2l7 3v5c0 4-3 7-7 8-4-1-7-4-7-8V5zM11 4l-3 5 4 2-3 5"/>', split: '<path d="M2 10h6M8 10l8-7M8 10h9M8 10l8 7"/>', held: '<circle cx="10" cy="10" r="7.500"/><circle cx="10" cy="10" r="3" class="f"/>',
  spread: '<circle cx="6" cy="13" r="4" class="f"/><circle cx="14.500" cy="6" r="2.500" class="f"/><circle cx="16" cy="14.500" r="1.500" class="f"/>', roll: '<circle cx="12.500" cy="10" r="5.500"/><path d="M1 7h4M1 12h4M12.500 10l3-3"/>', aim: '<circle cx="10" cy="10" r="6"/><path d="M10 1v5M10 14v5M1 10h5M14 10h5"/>', frost: '<path d="M10 2v16M3 6l14 8M17 6 3 14"/>',
  mirror: '<path d="M16 2v16M3 5l10 5-10 5M3 15l4 1M3 15l1-4"/>', ball: '<circle cx="10" cy="10" r="4" class="f"/><path d="M10 6l-2-4M14 9l4-2M12 14l2 4M6 11l-4 2"/>', back: '<path d="M4 8h8a4.500 4.500 0 0 1 0 9H7M8 3 3 8l5 5"/>', loop: '<path d="M10 10C7 5 2 6 2 10s5 5 8 0 8-4 8 0-5 5-8 0z"/>',
  fist: '<path d="M4 9V6h3V5h3v1h3v1h3v6l-3 4H7l-3-4z" class="f"/>', far: '<path d="M2 17C5 6 11 3 17 9M17 9l-1-5M17 9l-5 0"/><circle cx="3" cy="17" r="1.500" class="f"/>', legs: '<path d="M7 7h6v5H7zM7 10 2 7v9M13 10l5-3v9M8 12l-3 5M12 12l3 5"/>',
};
export const sign = (name) => `<svg class="sign" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SIGNS[name] || ''}</svg>`;
export const hasSign = (name) => Object.hasOwn(SIGNS, name);
export const EL_TINT = { phys: '#e6dcc0', heat: '#ff9450', cryo: '#86dcff', volt: '#cda8ff', toxin: '#a4ea6c' };
let painter = null; const painted = new Map();
/** Set by the 3D renderer: paints a skill icon. Without it, the line drawings above are used. */
export function setPainter(fn) { painter = fn; }
/** extra: for the plain attack, the type of weapon held. */
export function glyph(icon, el, extra) {
  const key = `${icon}.${el}.${extra || ''}`; let u = painted.get(key);
  if (!u && painter) { const c = painter(icon, el, extra); if (c) painted.set(key, u = c.toDataURL()); }
  if (u) return `<img class="art" alt="" draggable="false" src="${u}">`;
  const c = EL_TINT[el] || '#9fe8d8';
  return `<svg viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="--c:${c}">${GLYPH[icon] || ''}</svg>`;
}
