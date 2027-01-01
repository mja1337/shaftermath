// Finding the people walled into the mine, moving them into town, and what everyone there has to say about you.
import { FOLK, MEALS, due, knownFolk } from '../data/folk.js';
import { TALK } from '../data/talk.js';
import { STORY } from '../data/story.js';
import { ZONES, THREATS } from '../data/depth.js';
import { nearestFree, findPath } from './path.js';
import { burst, flash, float, ring } from './fx.js';
import { sfx } from '../core/audio.js';
import { rng, dist } from '../core/util.js';

const NEWS = 8, CALL = 13;
export const person = (id, x, y, more = {}) => { const { name, title, look, face } = FOLK[id]; return { type: 'npc', npc: id, name, title, look, face, x, y, r: 0.45, solid: true, ...more }; };

/** Fills in what older characters lack, and drops anything from a save file that makes no sense. */
export function cleanFolk(h) {
  const num = (v) => Math.max(0, Math.round(v) || 0), own = (o, fn) => Object.fromEntries(Object.keys(TALK).filter((k) => o?.[k] !== undefined).map((k) => [k, fn(o[k])]));
  h.folk = knownFolk(h.folk); h.news = (Array.isArray(h.news) ? h.news : []).filter((e) => e && typeof e.k === 'string').slice(-NEWS).map((e) => ({ n: num(e.n), k: e.k, name: String(e.name ?? '').slice(0, 60), floor: num(e.floor) }));
  h.heard = own(h.heard, num); h.told = own(h.told, (t) => ({ n: num(t?.n), seed: num(t?.seed) })); h.tales = Object.fromEntries(Object.keys(STORY).filter((k) => h.tales?.[k] !== undefined).map((k) => [k, Math.min(STORY[k].length, num(h.tales[k]))]));
  h.search = h.search ? { seed: num(h.search.seed), who: knownFolk(h.search.who) } : null; h.meal = h.meal && Object.hasOwn(MEALS, h.meal.id) ? { id: h.meal.id, seed: num(h.meal.seed) } : null; h.survey = num(h.survey);
}

/** Who you could find this shift. It is settled as the shift starts, so finding one does not bring the next. none: nobody, whoever is missing. */
export function sought(h, seed, none = false) {
  if (h.search?.seed !== seed) h.search = { seed, who: none ? [] : due(h.folk) };
  return h.search.who.filter((k) => !h.folk.includes(k));
}
/** The stats of what you ate, if it was this shift. */
export const mealStats = (h, seed) => (h.meal?.seed === seed ? MEALS[h.meal.id].stats : null);

/** Puts somebody into a hidden room. Whatever was walled in there is outside instead, asleep under the noise. */
export function settle(L, id, r = rng) {
  const v = L.vaults.find((q) => !q.who), crack = v && L.objs.find((o) => o.type === 'crack' && (o.x | 0) === v.door.x && (o.y | 0) === v.door.y); if (!crack) return null;
  const spots = []; for (let y = v.y; y < v.y + v.h; y++) for (let x = v.x; x < v.x + v.w; x++) if (L.tiles[y * L.w + x] && !L.block[y * L.w + x]) spots.push([Math.hypot(x - v.cx, y - v.cy), x, y]);
  if (!spots.length) return null; spots.sort((a, b) => a[0] - b[0]); const [, x, y] = spots[0];
  v.who = id; crack.knock = true; L.block[y * L.w + x] = 1;
  const o = person(id, x + 0.5, y + 0.5, { lost: true, i: L.objs.reduce((n, q) => Math.max(n, q.i ?? 0), 0) + 1 }); L.objs.push(o);
  // Which way is out: away from the room behind the crack
  const [dx, dy] = crack.dir ? [Math.sign(crack.x - 0.5 - v.cx), 0] : [0, Math.sign(crack.y - 0.5 - v.cy)], outside = (s) => s && (s.x - crack.x) * dx + (s.y - crack.y) * dy > 0.5;
  L.mons = L.mons.filter((m) => {
    if (m.vault !== v) return true;
    for (let i = 0; i < 12; i++) { const s = nearestFree(L, crack.x + dx * r.range(1.5, 3) + (dy ? r.range(-2, 2) : 0), crack.y + dy * r.range(1.5, 3) + (dx ? r.range(-2, 2) : 0), Math.min(m.r, 0.42), 2); if (outside(s) && findPath(L, L.start.x, L.start.y, s.x, s.y)) { m.x = s.x; m.y = s.y; delete m.vault; m.guards = true; return true; } }
    return false;
  });
  return o;
}

/** Knocking you can hear and see through the rock, and a shout once the wall is down. Each player hears it from where they stand. */
export function knocking(G, dt) {
  const L = G.level; if (L.town || L.arena || G.p.dead || (G.knockT = (G.knockT ?? 1.5) - dt) > 0) return; G.knockT = 3.6;
  const o = L.objs.find((q) => q.lost); if (!o) return;
  const wall = L.objs.filter((q) => q.knock && q.type === 'crack').sort((a, b) => dist(a, o) - dist(b, o))[0], at = wall && dist(wall, o) < 8 ? wall : o; if (dist(at, G.p) > CALL) return;
  if (at === wall) { sfx('knock', undefined, 1, at); float(G, at.x, at.y, 'knock knock', '#ffe9b0', 14); } else float(G, o.x, o.y, 'Over here!', '#ffe9b0', 14);
}

/** Takes somebody out of a mine floor. True if they were on it. */
export function leave(L, id) {
  const o = L.objs.find((q) => q.lost && q.npc === id); if (!o) return null;
  L.objs = L.objs.filter((q) => q !== o); L.block[(o.y | 0) * L.w + (o.x | 0)] = 0; return o;
}
export function farewell(G, o) { flash(G, o.x, o.y, 2.6, '#7fd8ff', 0.5); ring(G, o.x, o.y, 1.6, '#7fd8ff', 0.5); burst(G, o.x, o.y, '#bfe8ff', 26, { glow: true, up: 150, life: 0.8 }); sfx('portal'); }

/** Everyone you have rescued stands in town beside their stall. */
export function moveIn(G) {
  const L = G.level, h = G.hero, put = (o) => { L.objs.push(o); L.block[(o.y | 0) * L.w + (o.x | 0)] = 1; };
  for (const id of h.folk) {
    if (L.objs.some((o) => o.npc === id)) continue; const { x, y, stall: [type, sx, sy] } = FOLK[id];
    put(person(id, x + 0.5, y + 0.5)); put({ type, x: sx + 0.5, y: sy + 0.5, r: 0.5, solid: true, turn: 0.7854 });
  }
  const { p } = G; if (L.block[(p.y | 0) * L.w + (p.x | 0)]) Object.assign(p, nearestFree(L, p.x, p.y, 0.32) || L.start);
}

/** Something for the town to talk about. */
export function news(h, k, name = '', floor = 0) { const all = h.news ||= []; all.push({ n: (all.at(-1)?.n || 0) + 1, k, name: String(name).slice(0, 60), floor }); if (all.length > NEWS) all.shift(); }

// ---------- the long version, a chapter at a time: see data/story.js ----------
/** How many zones have opened up below the first, on any Threat Level. */
export const reached = (h) => { const n = ZONES.findIndex((z) => !THREATS.some((t) => h.quests?.[z.boss + t])); return n < 0 ? ZONES.length : n; };
/** The next chapter somebody has for you, or null. */
export function tale(h, who) { const c = STORY[who]?.[h.tales?.[who] || 0]; return c && c.zone <= reached(h) ? c : null; }
const named = (s, h) => s.replaceAll('{you}', h.name), sheets = (h, list) => list.flatMap((c) => [...c.pages, ...(c.own?.[h.cls] || [])].map((text) => ({ title: c.title, text: named(text, h) })));
/** Hear the next chapter. Whoever tells it has said enough for one shift, so the short story lines of talk.js wait for the next. */
export function hear(h, who, seed) { const c = tale(h, who); if (!c) return null; (h.tales ||= {})[who] = (h.tales[who] || 0) + 1; if (TALK[who]?.story) (h.told ||= {})[who] = { n: h.told[who]?.n || 0, seed }; return sheets(h, [c]); }
/** Everything they have told you so far: the chapters, and then the short lines. */
export const retell = (h, who) => [...sheets(h, (STORY[who] || []).slice(0, h.tales?.[who] || 0)), ...(TALK[who]?.story || []).slice(0, h.told?.[who]?.n || 0).map((s) => ({ title: 'Since Then', text: named(s, h) }))];
/** The same, sorted into chapters to choose from. */
export function chapters(h, who) { const out = []; for (const p of retell(h, who)) { if (out.at(-1)?.title !== p.title) out.push({ title: p.title, pages: [] }); out.at(-1).pages.push(p); } return out; }

/** What somebody in town says as you walk up. The text may hold names from the game, so it has to be escaped before it is shown. */
export function speak(h, who, seed, r = rng) {
  const T = TALK[who]; if (!T) return ''; const last = h.news?.at(-1)?.n || 0, heard = Math.min(h.heard?.[who] || 0, last), fresh = (h.news || []).filter((e) => e.n > heard && T[e.k] && !(e.k === 'saved' && FOLK[who]?.name === e.name)).at(-1);
  (h.heard ||= {})[who] = last; const told = (h.told ||= {})[who];
  const fill = (s, e = {}) => { const gone = Object.keys(FOLK).filter((k) => !(h.folk || []).includes(k)), v = { name: e.name || 'The mine', floor: e.floor || 1, star: h.star?.name, gone: gone.length && FOLK[gone[0]].name, deaths: h.deaths, you: h.name }; return s.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m); };
  if (fresh) return fill(r.pick(T[fresh.k]), fresh);
  if (T.story && (told?.n || 0) < T.story.length && told?.seed !== seed) { const n = told?.n || 0; h.told[who] = { n: n + 1, seed }; return fill(T.story[n]); }
  const suits = (T.when || []).filter(([ok]) => ok(h)); return fill(suits.length && r.chance(0.5) ? r.pick(suits)[1] : r.pick([...T.any, ...(T.own?.[h.cls] || [])]));
}
