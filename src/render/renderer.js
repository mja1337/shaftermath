// Draws one frame: floor, sorted walls and actors, light, loot labels and the map.
import { isoX, isoY, unIso, glowSprite, rgba, shade, makeCanvas, hintOf } from './iso.js';
import { beaconHue } from '../data/supplies.js';
import { inMirror, mirrored, power } from '../game/memos.js';
import { liftOn, floorLabel, floorName, nth, ZONES } from '../data/depth.js';
import { ways } from '../game/goals.js';
import { wrap } from '../game/talk.js';
import { MEMOS } from '../data/memos.js';
import { UNDER, HEATED, floorSprite, wallSprite, propSprite, drawSprite, hasProp, PROP_LIGHT, drawStrip } from './tiles.js';
import { drawHero, drawNpc, drawMonster, drawPet, shadow, wade, dial } from './actors.js';
import { grated, lane } from '../game/kettle.js';
import { itemCanvas } from './icons.js';
import { CLASSES, SKILLS } from '../data/classes.js';
import { ELITE_MODS, TIER_NAMES } from '../data/monsters.js';
import { TITLE, GOLD } from '../data/star.js';
import { SCENERY } from '../data/scenery.js';
import { STUFF } from '../game/fx.js';
import { HAZARDS, pulse, spikes } from '../game/traps.js';
import { wetAt } from '../game/water.js';
import { NOTICE } from '../data/senses.js';
import { ELECTRIC, STRIP, TORCH } from '../data/office.js';
import { span, guise } from '../data/seam.js';
import { shrineOf } from '../data/shrines.js';
import { standing } from '../game/seam.js';
import { chains, isHewer } from '../game/hewer.js';
import { under, working } from '../game/office.js';
import { isRock } from '../game/path.js';
import { jobHue, progress, HOLD_TEXT } from '../game/contract.js';
import { tale } from '../game/folk.js';
import { dull, worthCue } from '../game/hero.js';
import { settings, stashFor } from '../core/save.js';
import { clamp, lerp, dist } from '../core/util.js';
import { mapIcon, SIGN_OF, MAP_NAMES } from './mapicons.js';

/** The floor on the map, one colour for each kind. */
const MAP_FLOOR = ['#6b7f8c', '#7d95a6', '#8a8470', '#96607a', '#777', '#a8925a', '#8fa79c', '#64807e', '#8a7468', '#5f8a66', '#777', '#777', '#777', '#7486a0', '#a39e8a', '#a87850', '#66707c', '#a9b4ac', '#6fae86', '#b0724c'], MAP_WATER = '#2f7480';
/** The Angler's bait, before anyone knows better. */
const BAIT = '#d9a441';

/** The line drawing of a sign, kept once it has been read. */
const inks = new Map(), ink = (d) => { let p = inks.get(d); if (!p) inks.set(d, (p = new Path2D(d))); return p; };

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.light = makeCanvas(4, 4); this.lctx = this.light.getContext('2d');
    this.bars = new WeakMap(); this.labels = []; this.mapMode = 1; this.near = null; this.push = 1; this.lean = { x: 0, y: 0 }; this.corner = null; this.mapCanvas = null; this.cam = { x: 0, y: 0 };
    this.resize();
  }
  resize() {
    const [w, h, dpr] = this.fixed || [window.innerWidth, window.innerHeight, Math.min(2, window.devicePixelRatio || 1) * (this.share || 1)]; // fixed: a size that is the same on every computer, for the benchmark
    this.w = w; this.h = h; this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    this.wide = clamp(Math.min(w / 1080, h / 640), 0.8, 2.4); this.zoom = this.wide * (this.near?.close || 1);
    this.light.width = Math.ceil(w / this.coarse); this.light.height = Math.ceil(h / this.coarse);
  }
  /** How many times smaller the darkness is painted. */
  get coarse() { return 4; }
  /** Something that never changes, like a floor tile. */
  piece(s, x, y) { drawSprite(this.ctx, s, x, y); }
  /** Lays the darkness, painted small, over the whole picture, and then the colour each lamp gives. glows: [x, y, reach, height, colour] */
  darken(c, glows) {
    const { ctx } = this, S = this.dpr * this.zoom; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = true; ctx.drawImage(c, 0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(S, 0, 0, S, this.canvas.width / 2 - this.cam.x * S, this.canvas.height / 2 - this.cam.y * S); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.26;
    for (const [x, y, r, z0, color] of glows) { const q = r * 34; ctx.drawImage(glowSprite(color), isoX(x, y) - q, isoY(x, y) - z0 - q * 0.62, q * 2, q * 1.24); }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }
  /** Nothing to show yet: a plain dark screen. */
  idle() { this.ctx.setTransform(1, 0, 0, 1, 0, 0); this.ctx.fillStyle = '#050608'; this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height); }
  /** Follows the mouse wheel. wide: the size without it, zoom: the size things are drawn at. */
  follow(dt) { const n = this.near; if (!n) return; n.step(dt, 'smooth'); this.zoom = this.wide * n.close; }
  /** World position under a point on the page. push: how much the finished picture is enlarged, lean: how far it has slid while it is. */
  toWorld(px, py) { const Z = this.zoom * this.push; return unIso((px - this.w / 2) / Z + this.cam.x + this.lean.x, (py - this.h / 2) / Z + this.cam.y + this.lean.y); }
  toPage(x, y, z = 0) { const Z = this.zoom * this.push; return { x: (isoX(x, y) - this.cam.x - this.lean.x) * Z + this.w / 2, y: (isoY(x, y) - z - this.cam.y - this.lean.y) * Z + this.h / 2 }; }
  /** The same in the picture as it is drawn, before any of that. */
  drawnAt(x, y, z = 0) { return { x: (isoX(x, y) - this.cam.x) * this.zoom + this.w / 2, y: (isoY(x, y) - z - this.cam.y) * this.zoom + this.h / 2 }; }

  /** Works out which walls to draw, and how tall, once per level. */
  prepare(L) {
    const { w, h } = L, wall = new Uint8Array(w * h), look = new Uint8Array(w * h), rail = new Uint8Array(w * h), at = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? L.tiles[y * w + x] : 0), kind = (x, y) => L.kind[y * w + x];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (L.tiles[i]) { if (L.kind[i] === 2) rail[i] = ((at(x - 1, y) && kind(x - 1, y) === 2) || (at(x + 1, y) && kind(x + 1, y) === 2) ? 1 : 0) + ((at(x, y - 1) && kind(x, y - 1) === 2) || (at(x, y + 1) && kind(x, y + 1) === 2) ? 2 : 0) || 1; continue; }
      if (L.town && L.kind[i] >= 10) { wall[i] = 1; look[i] = L.kind[i]; continue; }
      const behind = at(x - 1, y) || at(x, y - 1) || at(x - 1, y - 1), front = at(x + 1, y) || at(x, y + 1) || at(x + 1, y + 1);
      if (!behind && !front && !at(x + 1, y - 1) && !at(x - 1, y + 1)) continue;
      // Walls between you and the floor behind them are cut low, so nothing ever hides behind rock.
      wall[i] = behind ? 2 : 1;
      let metal = 0, hive = 0, street = 0, sidings = 0, tiled = 0, brick = 0, plaster = 0, wood = 0;
      for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 0], [0, -1]]) if (at(x + dx, y + dy)) { const k = kind(x + dx, y + dy); if (L.zone === 4) break; if (L.zone === 2) { if (k >= 13) plaster++; for (let n = 1; n < 5 && !wood && at(x + dx * n, y + dy * n); n++) if (kind(x + dx * n, y + dy * n) === 15) wood++; } else if (L.zone === 1) { if (k === 9) hive++; else if (k === 8) brick++; else tiled++; } else if (L.slum) { if (k === 3) hive++; else if (k === 16 || k === 4) street++; else if (k === 1 || k === 5) metal++; for (let n = 1; n < 5 && !metal && at(x + dx * n, y + dy * n); n++) if (kind(x + dx * n, y + dy * n) === 2) sidings++; } else if (k === 1 || k === 5) metal++; else if (k === 3) hive++; }
      look[i] = L.zone === 4 ? 13 : L.zone === 2 ? (wood ? 6 : plaster ? 5 : 0) /* a room with parquet is panelled all round */ : L.zone === 1 ? (hive ? 0 : tiled ? 3 : brick ? 4 : 0) : L.slum ? (hive ? 2 : L.town ? 9 : metal || sidings ? 8 : street ? 7 : 9) /* under the Lid: works concrete round metal floors and sidings, patched tin along a street, and heaps of junk */ : hive ? 2 : metal ? 1 : 0; // the waterworks: glazed tile, brick, or rock where it has grown over
    }
    L.view = { wall, look, rail, lit: L.view?.lit || new Float32Array(w * h) };
  }

  draw(G, dt, ui) {
    const { ctx } = this, L = G.level, p = G.p;
    if (!L.view || L.view.stale) this.prepare(L); this.follow(dt);
    const V = L.view, S = this.dpr * this.zoom, sh = G.shake;
    this.cam.x = isoX(p.x, p.y) + (sh ? (Math.random() - 0.5) * sh : 0); this.cam.y = isoY(p.x, p.y) - 18 + (sh ? (Math.random() - 0.5) * sh : 0); this.snap?.(S);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
    ctx.fillStyle = L.town ? '#0d0a0c' : '#050608'; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(S, 0, 0, S, this.canvas.width / 2 - this.cam.x * S, this.canvas.height / 2 - this.cam.y * S);
    const halfW = this.w / 2 / this.zoom + 40, halfH = this.h / 2 / this.zoom + 80, visible = (x, y) => Math.abs(isoX(x, y) - this.cam.x) < halfW && Math.abs(isoY(x, y) - this.cam.y) < halfH;

    // Floor
    const list = [], cx = p.x | 0, cy = p.y | 0, R = Math.ceil(halfW / 64 + halfH / 32) + 1, fade = Math.min(1, dt * 7); this.pieces?.(true);
    for (let y = Math.max(0, cy - R); y <= Math.min(L.h - 1, cy + R); y++) for (let x = Math.max(0, cx - R); x <= Math.min(L.w - 1, cx + R); x++) {
      const i = y * L.w + x;
      if (!L.explored[i] || (!L.tiles[i] && !V.wall[i]) || !visible(x + 0.5, y + 0.5)) continue;
      const lit = V.lit[i] = lerp(V.lit[i], L.seen[i] ? 1 : 0.3, fade);
      if (L.tiles[i]) { ctx.globalAlpha = lit; this.piece(floorSprite((L.slum ? UNDER[L.kind[i]] : L.zone === 4 && HEATED[L.kind[i]]) || L.kind[i], (x * 7 + y * 13 + ((x * y) % 5)) % 8, V.rail[i]), isoX(x + 0.5, y + 0.5), isoY(x + 0.5, y + 0.5)); } else list.push({ d: x + y + 1, w: i, x: x + 0.5, y: y + 0.5, a: lit });
    }
    this.pieces?.(false); if (L.zone === 1) this.drawWater(L, G.time, cx, cy, R, visible); if (L.zone === 4) this.drawFire(L, G.time, cx, cy, R, visible);
    ctx.globalAlpha = 1;
    this.digger = isHewer(G); const seen = (e) => L.seen[(e.y | 0) * L.w + (e.x | 0)], known = (e) => L.explored[(e.y | 0) * L.w + (e.x | 0)];
    for (const d of L.decals) if (known(d) && visible(d.x, d.y)) { ctx.fillStyle = rgba(d.c, 0.5); const sx = isoX(d.x, d.y), sy = isoY(d.x, d.y); for (let i = 0; i < 4; i++) { const g = d.a + i * 1.7, q = i ? d.s * 14 : 0; ctx.beginPath(); ctx.ellipse(sx + Math.cos(g) * q, sy + Math.sin(g) * q * 0.5, d.s * (i ? 8 : 18), d.s * (i ? 4 : 9), 0, 0, 7); ctx.fill(); } }
    for (const o of L.traps) if (known(o) && visible(o.x, o.y)) this.drawTrap(o, G.time, !o.off && !o.hush && (!HAZARDS[o.kind].hours || working(L)));
    for (const b of L.bits) if (known(b) && visible(b.x, b.y)) { ctx.fillStyle = rgba(STUFF[b.m], 0.8); ctx.fillRect(isoX(b.x, b.y) - 1.5, isoY(b.x, b.y) - 1, 2 + b.s * 2, 1 + b.s * 2); }
    for (const a of L.areas) this.drawArea(a, G.time);
    if (L.zone === 3) for (const o of L.objs) if (o.type === 'timber' && known(o) && visible(o.x, o.y)) this.drawPatch(L, o, seen(o) && (o === ui.eyed || G.time - (o.hitT ?? -9) < 1.2));
    for (const m of L.mons) if (m.def.round && m.life > 0 && seen(m)) this.drawTorch(L, m);
    if (p.intent?.type === 'move') { ctx.strokeStyle = 'rgba(159,232,255,.5)'; ctx.lineWidth = 1.5; ctx.beginPath(); const k = 5 + Math.sin(G.time * 10) * 1.5; ctx.ellipse(isoX(p.intent.x, p.intent.y), isoY(p.intent.x, p.intent.y), k * 1.6, k * 0.8, 0, 0, 7); ctx.stroke(); }
    if (ui.focus && !ui.focus.gone) this.focusRing(ui.focus, G.time);

    // Everything with height, back to front
    for (const o of L.objs) if (known(o) && visible(o.x, o.y)) list.push({ d: o.x + o.y, o, a: seen(o) ? 1 : 0.4 });
    for (const q of L.piles) if (known(q) && visible(q.x, q.y)) list.push({ d: q.x + q.y, q, a: seen(q) ? 1 : 0.4 });
    for (const g of L.items) if (seen(g) && g.t > 0) list.push({ d: g.x + g.y - 0.2, g });
    for (const m of L.mons) if (m.rival === undefined && seen(m) && visible(m.x, m.y)) list.push({ d: m.x + m.y, m });
    for (const t of G.pets) list.push({ d: t.x + t.y, t }); if (p.act?.set) list.push({ d: p.act.set.x + p.act.set.y, t: { kind: p.act.id, form: G.S.form(p.act.id), x: p.act.set.x, y: p.act.set.y, face: p.face, life: 1, maxLife: 1, walk: 0, shot: 0, t: 0 }, a: 0.15 + 0.75 * (p.act.t / p.act.dur) }); // still being put together
    for (const b of L.projs) if (seen(b)) list.push({ d: b.x + b.y + 0.3, b });
    for (const f of G.fx) if (f.k !== 'ring' && f.k !== 'flash' && seen(f)) list.push({ d: f.x + f.y + 0.4, f });
    for (const a of G.allies) { if (seen(a.p)) list.push({ d: a.p.x + a.p.y, h: { ...a, time: G.time } }); for (const t of a.pets) if (seen(t)) list.push({ d: t.x + t.y, t }); }
    if (!p.dead || G.down) list.push({ d: p.x + p.y, h: G });
    list.sort((a, b) => a.d - b.d);
    for (const f of G.fx) if (f.k === 'ring' && seen(f)) this.drawFx(f);
    for (const e of list) {
      if (e.w !== undefined) { ctx.globalAlpha = e.a; this.piece(wallSprite(V.look[e.w], V.wall[e.w] === 2, (e.w * 7) % 5), isoX(e.x, e.y), isoY(e.x, e.y)); if (!L.town && L.floor && V.wall[e.w] !== 2 && (e.w * 2654435761 >>> 0) % 13 === 0) this.floorNo(L, e.w, isoX(e.x, e.y), isoY(e.x, e.y)); ctx.globalAlpha = 1; } else if (e.o) this.drawObj(e.o, G, e.a); else if (e.q) this.drawPile(e.q, G.time, e.a);
      else if (e.m) { if (e.m.hidden) e.m.def.burrows ? this.drawMound(L, e.m, G.time) : this.drawBait(e.m); else drawMonster(ctx, isoX(e.m.x, e.m.y), isoY(e.m.x, e.m.y), e.m, G.time, L.zone === 1 && wetAt(L, e.m.x, e.m.y)); }
      else if (e.h) { const u = e.h.p, x = isoX(u.x, u.y), y = isoY(u.x, u.y); if (!u.dead && L.zone === 1 && wetAt(L, u.x, u.y)) { wade(ctx, x, y, 12, 7, G.time, (X, Y) => drawHero(ctx, X, Y, e.h)); continue; } shadow(ctx, x, y, u.dead ? 18 : 13); if (u.dead) { ctx.save(); ctx.translate(x - 20, y - 4); ctx.rotate(1.45); drawHero(ctx, 0, 0, e.h); ctx.restore(); } else drawHero(ctx, x, y - (u.lift || 0) * 36, e.h); } else if (e.t) { ctx.globalAlpha = e.a ?? 1; drawPet(ctx, isoX(e.t.x, e.t.y), isoY(e.t.x, e.t.y), e.t, G.time); ctx.globalAlpha = 1; }
      else if (e.g) this.drawItem(e.g, G.time); else if (e.b) this.drawProj(e.b, G.time); else this.drawFx(e.f);
    }
    for (const [a, b] of chains(G)) if (seen(a) || seen(b)) this.chain(isoX(b.x, b.y), isoY(b.x, b.y) - 18, isoX(a.x, a.y), isoY(a.x, a.y) - 20);
    if (p.reel && !p.reel.m) { const m = L.mons.find((q) => q.def.look === 'officer'), a = m || p.reel; this.chain(isoX(a.x, a.y), isoY(a.x, a.y) - 40, isoX(p.x, p.y), isoY(p.x, p.y) - 20); }
    this.lighting(G, seen);
    ctx.setTransform(S, 0, 0, S, this.canvas.width / 2 - this.cam.x * S, this.canvas.height / 2 - this.cam.y * S);
    if (L.zone === 4) this.drawSteam(L, G.time, cx, cy, R, visible, seen);
    ctx.globalCompositeOperation = 'lighter';
    for (const f of G.fx) if (f.k === 'flash' && seen(f)) { const k = 1 - f.t / f.life, r = f.r * 32 * (0.7 + 0.5 * (f.t / f.life)); ctx.globalAlpha = k * 0.75; ctx.drawImage(glowSprite(f.color), isoX(f.x, f.y) - r, isoY(f.x, f.y) - 14 - r * 0.8, r * 2, r * 1.6); }
    for (const g of [...L.items, ...L.mons.filter((m) => m.hidden && m.def.lurks).map((m) => ({ x: m.x, y: m.y, t: 9, beam: true, color: BAIT }))]) if (g.beam && g.t > 0.4 && seen(g)) { const x = isoX(g.x, g.y), y = isoY(g.x, g.y), w = 9 + Math.sin(G.time * 5) * 2, gr = ctx.createLinearGradient(0, y - 210, 0, y); gr.addColorStop(0, rgba(g.color, 0)); gr.addColorStop(1, rgba(g.color, 0.75)); ctx.globalAlpha = Math.min(1, (g.t - 0.4) * 3); ctx.fillStyle = gr; ctx.fillRect(x - w / 2, y - 210, w, 210); ctx.fillRect(x - w / 6, y - 210, w / 3, 210); if (g.corker) for (let i = 0; i < 8; i++) { const u = (G.time * 0.45 + i / 8) % 1, a = i * 2.4 + G.time * 1.8; ctx.fillStyle = rgba('#ffe0fb', 1 - u); ctx.fillRect(x + Math.cos(a) * 24 * (1 - u * 0.7) - 1.5, y - 8 - u * 150, 3, 3); } ctx.drawImage(glowSprite(g.color), x - 46, y - 24, 92, 46); }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    this.overlay(G, ui, seen);
    if (this.mapMode && !L.town) this.drawMap(G);
  }

  /** Standing water, tile by tile, with a pale line where it meets dry floor. All of it lights up before the Safety Officer puts the current through it. */
  drawWater(L, time, cx, cy, R, visible) {
    const { ctx } = this, rise = (x, y) => { const v = L.water[y * L.w + x]; return v ? clamp(2 + L.swell - v, 0, 1) : 0; }, boss = L.mons.find((m) => m.state === 'surge'), hot = boss ? Math.min(1, boss.t / 1.9) : 0;
    for (let y = Math.max(1, cy - R); y <= Math.min(L.h - 2, cy + R); y++) for (let x = Math.max(1, cx - R); x <= Math.min(L.w - 2, cx + R); x++) {
      const i = y * L.w + x, k = L.tiles[i] && L.explored[i] ? rise(x, y) : 0; if (!k || !visible(x + 0.5, y + 0.5)) continue;
      const sx = isoX(x, y), sy = isoY(x, y), wave = Math.sin(time * 1.7 + x * 1.3 + y * 0.9), lit = L.view.lit[i];
      ctx.globalAlpha = k * lit * (0.62 + wave * 0.04); ctx.fillStyle = hot ? '#3f9fd8' : '#15525a'; ctx.beginPath(); ctx.moveTo(sx, sy - 0.5); ctx.lineTo(sx + 32.6, sy + 16); ctx.lineTo(sx, sy + 32.5); ctx.lineTo(sx - 32.6, sy + 16); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = k * lit * (0.2 + 0.12 * wave); ctx.strokeStyle = '#a8f0e6'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(sx - 13, sy + 15 + wave * 3); ctx.quadraticCurveTo(sx - 4, sy + 11 + wave * 3, sx + 9, sy + 16 + wave * 2); ctx.stroke();
      if (hot > 0.15 && (x * 5 + y * 3 + ((time * 14) | 0)) % 4 === 0) { ctx.globalAlpha = hot * lit; ctx.strokeStyle = '#eafcff'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(sx - 20, sy + 13); ctx.lineTo(sx - 6, sy + 19); ctx.lineTo(sx + 2, sy + 12); ctx.lineTo(sx + 19, sy + 18); ctx.stroke(); }
      ctx.globalAlpha = k * lit * 0.75; ctx.strokeStyle = '#c8efe4'; ctx.lineWidth = 1.8; ctx.beginPath();
      for (const [dx, dy, x0, y0, x1, y1] of [[0, -1, 0, 0, 32, 16], [1, 0, 32, 16, 0, 32], [0, 1, 0, 32, -32, 16], [-1, 0, -32, 16, 0, 0]]) if (L.tiles[i + dx + dy * L.w] && rise(x + dx, y + dy) < 0.5) { ctx.moveTo(sx + x0, sy + y0); ctx.lineTo(sx + x1, sy + y1); }
      ctx.stroke();
    }
  }
  /** The fire under the gratings. It is the gauge you cannot help looking at. */
  drawFire(L, time, cx, cy, R, visible) {
    dial.psi = L.psi; const { ctx } = this, k = L.psi / 100, full = L.steam > 0, warn = L.whistle > 0, on = full ? 0.8 : warn ? 0.45 + 0.35 * Math.sin(time * 12) : 0.06 + k * k * 0.42; ctx.fillStyle = full ? '#f4fffc' : warn ? '#ff9a4c' : '#ff7a2c';
    for (let y = Math.max(1, cy - R); y <= Math.min(L.h - 2, cy + R); y++) for (let x = Math.max(1, cx - R); x <= Math.min(L.w - 2, cx + R); x++) { if (!grated(L, x, y) || !L.explored[y * L.w + x] || !visible(x + 0.5, y + 0.5)) continue; const sx = isoX(x, y), sy = isoY(x, y); ctx.globalAlpha = on * L.view.lit[y * L.w + x] * (0.86 + 0.14 * Math.sin(time * 2.3 + x * 1.7 + y)); ctx.beginPath(); for (let i = 0; i < 4; i++) { const u = 0.1 + i * 0.23; ctx.moveTo(sx + (u - 0.1) * 32, sy + (u + 0.1) * 16); ctx.lineTo(sx + (u + 0.12 - 0.1) * 32, sy + (u + 0.22) * 16); ctx.lineTo(sx + (u + 0.12 - 0.9) * 32, sy + (u + 1.02) * 16); ctx.lineTo(sx + (u - 0.9) * 32, sy + (u + 0.9) * 16); } ctx.fill(); }
    ctx.globalAlpha = 1;
  }
  /** Steam: up through the gratings when it blows, and along the wall from a valve somebody has turned. */
  drawSteam(L, time, cx, cy, R, visible, seen) {
    const { ctx } = this, cloud = (this.cloud ||= glowSprite('#dfeae7')), puff = (x, y, r, a) => { ctx.globalAlpha = Math.min(1, a * 1.7); ctx.drawImage(cloud, x - r * 1.7, y - r * 1.7, r * 3.4, r * 3.4); }, full = L.steam > 0, warn = L.whistle > 0;
    if (full || warn || L.psi > 60) for (let y = Math.max(1, cy - R); y <= Math.min(L.h - 2, cy + R); y++) for (let x = Math.max(1, cx - R); x <= Math.min(L.w - 2, cx + R); x++) { const h = (x * 7 + y * 13) % 11; if ((!full && h > (warn ? 4 : 1)) || !grated(L, x, y) || !L.seen[y * L.w + x] || !visible(x + 0.5, y + 0.5)) continue; const q = (time * (full ? 1.3 : 0.6) + h * 0.31) % 1; for (let i = full ? 2 : 1; i--;) { const k = (q + i * 0.5) % 1; puff(isoX(x + 0.5, y + 0.5) + Math.sin(h + i * 2 + k * 3) * 14, isoY(x + 0.5, y + 0.5) - k * (full ? 66 : 26), (full ? 13 : 4) + k * (full ? 22 : 9), Math.min(1, k * 6) * (1 - k) * (full ? 0.44 : 0.2)); } }
    for (const o of L.objs) if (o.type === 'relief' && o.jet > 0 && seen(o)) { const q = lane(L, o); for (const s of [-1, 1]) { const len = s < 0 ? q.back : q.on; if (len < 1) continue; for (let i = 0; i < 16; i++) { const k = (time * 1.9 + i / 16) % 1, d = s * (0.4 + k * (len - 0.4)); puff(isoX(q.x + (o.dir ? 0 : d), q.y + (o.dir ? d : 0)) + Math.sin(i * 2.4) * k * 9, isoY(q.x + (o.dir ? 0 : d), q.y + (o.dir ? d : 0)) - 22 + Math.cos(i * 3.1) * k * 9, 4 + k * 15, (1 - k * 0.75) * 0.42); } } }
    for (const m of L.mons) if (m.life > 0 && !m.hidden && (m.def.whistles || m.def.governs) && seen(m)) { const w = m.state === 'wind' || m.state === 'aim', n = w ? 5 : 2; for (let i = 0; i < n; i++) { const q = (time * (w ? 1.6 : 0.7) + i / n + m.r) % 1; puff(isoX(m.x, m.y) + Math.sin(i * 3 + q * 4) * 6, isoY(m.x, m.y) - m.def.size * 40 - q * 30, 2.5 + q * 7, (1 - q) * 0.3); } }
    ctx.globalAlpha = 1;
  }
  drawBait(m) { const { ctx } = this, x = isoX(m.x, m.y), y = isoY(m.x, m.y); shadow(ctx, x, y, 9); ctx.fillStyle = '#4a3410'; ctx.beginPath(); ctx.ellipse(x, y - 2, 9.5, 4, 0, 0, 7); ctx.fill(); ctx.fillStyle = BAIT; ctx.beginPath(); ctx.ellipse(x, y - 4, 7.5, 7, 0, Math.PI, 0); ctx.fill(); ctx.fillStyle = '#fff0c0'; ctx.fillRect(x - 3, y - 9, 3, 3); }
  /** Loose roof: the ground under it is a shade darker, and grit marks how far it goes. lit: it has been hit, or somebody is about to. */
  drawPatch(L, o, lit) {
    const { ctx } = this, x = isoX(o.x, o.y), y = isoY(o.x, o.y), r = span(o) * 45.2, s = o.seed ?? 0.5; ctx.fillStyle = 'rgba(0,0,0,.13)'; ctx.beginPath(); ctx.ellipse(x, y, r, r / 2, 0, 0, 7); ctx.fill(); if (lit) { ctx.strokeStyle = 'rgba(255,180,90,.8)'; ctx.lineWidth = 2; ctx.stroke(); }
    for (let i = 0; i < 16; i++) { const a = i * 0.39 + s * 3, d = 0.86 + ((i * 7 + s * 40) % 5) * 0.035, u = o.x + Math.cos(a) * span(o) * d, v = o.y + Math.sin(a) * span(o) * d; if (!L.tiles[(v | 0) * L.w + (u | 0)]) continue; ctx.fillStyle = i % 2 ? '#7d7060' : '#5f5547'; ctx.fillRect(isoX(u, v) - 1.5, isoY(u, v) - 1, 2 + (i % 3), 1.5 + (i % 2)); }
  }
  /** Stones that came down. They stand like a wall, then slump into something you can walk over. */
  drawPile(q, time, a) {
    const { ctx } = this, up = standing(q), drop = Math.max(0, 0.22 + q.s * 0.14 - (time - q.born)) * 220, x = isoX(q.x, q.y) + (up && q.t < 1.4 ? Math.sin(time * 47 + q.s * 9) * 0.7 : 0), y = isoY(q.x, q.y); ctx.globalAlpha = a;
    if (up) {
      for (const [s, dy, n] of [[1, 0, q.s], [0.85, 13, (q.s * 7) % 1], [0.62, 25, (q.s * 13) % 1]]) { ctx.save(); ctx.translate(x + (n - 0.5) * 6, y - dy - drop * (1 + dy * 0.02)); ctx.scale(s, s); if (q.by) ctx.filter = 'brightness(.62) sepia(.35)'; drawSprite(ctx, propSprite({ type: 'rock', seed: n }), 0, 0); ctx.restore(); }
      if (q.xp && this.digger) for (let i = 0; i < 4; i++) { const g = i * 2.1 + q.s * 9, u = x + Math.cos(g) * 9, v = y - 8 - i * 8 - drop, s = 2.6 + Math.sin(time * 3 + i) * 0.5; ctx.fillStyle = i % 2 ? '#ffd76a' : '#fff0b0'; ctx.beginPath(); ctx.moveTo(u, v - s * 1.5); ctx.lineTo(u + s, v); ctx.lineTo(u, v + s * 1.5); ctx.lineTo(u - s, v); ctx.fill(); }
    } else for (let i = 0; i < 7; i++) { const g = i * 2.4 + q.s * 9, s = 3 + (i % 3) * 2; ctx.fillStyle = i % 2 ? '#6d5f50' : '#4f4539'; ctx.beginPath(); ctx.ellipse(x + Math.cos(g) * 13, y + Math.sin(g) * 6 - 1, s, s * 0.6, 0, 0, 7); ctx.fill(); } ctx.globalAlpha = 1;
  }
  /** The Mole, on its way. */
  drawMound(L, m, time) {
    if (isRock(L, m.x, m.y)) return; const { ctx } = this, up = m.state === 'heave', x = isoX(m.x, m.y) + Math.sin(time * (up ? 50 : 30)) * (up ? 1.4 : 0.6), y = isoY(m.x, m.y), k = up ? 1.5 : 1; shadow(ctx, x, y, 17 * k);
    for (let i = up ? 0 : 3; i >= 0; i--) { const u = x - isoX(Math.cos(m.face), Math.sin(m.face)) * i * 0.4, v = y - isoY(Math.cos(m.face), Math.sin(m.face)) * i * 0.4, s = k * (1 - i * 0.2); ctx.fillStyle = '#4a3a2b'; ctx.beginPath(); ctx.ellipse(u, v, 15 * s, 13 * s, 0, Math.PI, 0); ctx.ellipse(u, v, 15 * s, 6 * s, 0, 0, Math.PI); ctx.fill(); for (let j = 0; j < 6; j++) { const a = j * 1.05 + i; ctx.fillStyle = j % 2 ? '#6e573f' : '#5a4632'; ctx.beginPath(); ctx.ellipse(u + Math.cos(a) * 9 * s, v - 4 * s + Math.sin(a) * 5 * s, 4 * s, 3 * s, 0, 0, 7); ctx.fill(); } }
  }
  /** Where Security's torch shines: a fan of light that stops at walls. */
  drawTorch(L, m) {
    const { ctx } = this, x = isoX(m.x, m.y), y = isoY(m.x, m.y), gr = ctx.createRadialGradient(0, 0, 8, 0, 0, TORCH.reach * 45); gr.addColorStop(0, 'rgba(255,242,192,.42)'); gr.addColorStop(1, 'rgba(255,242,192,.05)');
    ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.5); ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(0, 0); this.fan(L, m, (dx, dy) => ctx.lineTo(isoX(dx, dy), isoY(dx, dy) * 2)); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  fan(L, m, to) { for (let i = -5; i <= 5; i++) { const a = m.face + (i / 5) * TORCH.half, c = Math.cos(a), s = Math.sin(a); let d = 0.4; while (d < TORCH.reach && !isRock(L, m.x + c * d, m.y + s * d)) d += 0.25; to(c * d, s * d); } }
  chain(x0, y0, x1, y1) { const { ctx } = this; ctx.lineCap = 'round'; for (const [w, c, dash] of [[5, '#0b0d10', []], [3, '#9aa3a6', [5, 4]]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.setLineDash(dash); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); } ctx.setLineDash([]); }
  focusRing(o, time) {
    const { ctx } = this, x = isoX(o.x, o.y), y = isoY(o.x, o.y), r = (o.r || 0.35) * 46 + 4 + Math.sin(time * 6) * 1.5;
    ctx.strokeStyle = o.def ? 'rgba(255,110,90,.85)' : 'rgba(159,232,255,.8)'; ctx.lineWidth = 2; ctx.setLineDash([7, 5]); ctx.lineDashOffset = -time * 14; ctx.beginPath(); ctx.ellipse(x, y, r, r / 2, 0, 0, 7); ctx.stroke(); ctx.setLineDash([]);
  }
  drawObj(o, G, a) {
    const { ctx } = this, x = isoX(o.x, o.y), y = isoY(o.x, o.y);
    if (o.type === 'npc') return drawNpc(ctx, x, y, o, G.time);
    ctx.globalAlpha = a;
    if (o.type === 'strip') { const L = G.level; drawStrip(ctx, x, y, o.dir, L.view.wall[(o.y | 0) * L.w + (o.x | 0)] === 2, L.glow * a); ctx.globalAlpha = 1; return null; }
    if (o.type === 'rubble') { const c = STUFF[SCENERY[o.was]?.[1]] || STUFF.stone; for (let i = 0; i < 6; i++) { const q = i * 2.4 + (o.seed || 0) * 9; ctx.fillStyle = shade(c, -0.1 - (i % 3) * 0.15); ctx.fillRect(x + Math.cos(q) * 11 - 3, y + Math.sin(q) * 5 - 3, 4 + (i % 3) * 2, 3 + (i % 2) * 2); } ctx.globalAlpha = 1; return null; }
    if (o.type === 'barrier' || o.type === 'cage') { this.drawFence(o); ctx.globalAlpha = 1; return null; }
    if (o.type === 'crack') { ctx.strokeStyle = '#120e0b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 9, y - 26); ctx.lineTo(x - 2, y - 16); ctx.lineTo(x - 7, y - 8); ctx.lineTo(x + 3, y + 2); ctx.moveTo(x - 2, y - 16); ctx.lineTo(x + 9, y - 21); ctx.stroke(); ctx.globalAlpha = 1; return null; }
    if (o.type === 'portal') { const [hi, lo] = beaconHue(o.seat); ctx.globalCompositeOperation = 'lighter'; for (let i = 0; i < 3; i++) { const k = Math.sin(G.time * (3 + i) + i * 2) * 3; ctx.strokeStyle = rgba([hi, lo, shade(hi, 0.75)][i], 0.75); ctx.lineWidth = 4 - i; ctx.beginPath(); ctx.ellipse(x, y - 30, 17 - i * 3 + k, 31 - i * 4 - k, 0, 0, 7); ctx.stroke(); } ctx.drawImage(glowSprite(lo), x - 34, y - 66, 68, 74); ctx.globalCompositeOperation = 'source-over'; } else if (hasProp(o.type)) this.piece(propSprite(o, G.level.zone, o.type === 'lift' && !liftOn(G.run, o) ? 'liftOff' : guise(o, G)), x, y); if (o.type === 'gauge') { const g = 2.36 + clamp(G.level.psi / 100, 0, 1) * 4.71; ctx.strokeStyle = '#c2301f'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(x, y - 42); ctx.lineTo(x + Math.cos(g) * 7, y - 42 + Math.sin(g) * 7); ctx.stroke(); }
    ctx.globalAlpha = 1;
    return null;
  }
  /** Barriers across a doorway, or the cage round the barrels. Drawn whole, because both are wider than a tile. */
  drawFence(o) {
    const { ctx } = this, P = (x, y, z) => [isoX(x, y), isoY(x, y) - z], line = (a, b, c, w) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); };
    if (o.type === 'barrier') {
      const dx = o.dir ? 0 : 1, dy = 1 - dx, at = (k) => [o.x + dx * (k - o.w / 2), o.y + dy * (k - o.w / 2)]; for (const z of [12, 20]) line(P(...at(0.1), z), P(...at(o.w - 0.1), z), '#c24a2c', 3.4); line(P(...at(0.1), 20), P(...at(o.w - 0.1), 20), '#f0e2b8', 0.9); for (let i = 0; i <= o.w; i++) drawSprite(ctx, propSprite({ type: 'post' }), ...P(...at(i === 0 ? 0.1 : i === o.w ? o.w - 0.1 : i), 0)); return;
    }
    const x = o.x - o.w / 2, y = o.y - o.h / 2, side = (x0, y0, x1, y1) => { const n = Math.round(Math.hypot(x1 - x0, y1 - y0)) * 4; for (const z of [2, 13, 24, 35]) line(P(x0, y0, z), P(x1, y1, z), z === 2 || z === 35 ? '#e0a020' : 'rgba(170,178,184,.6)', z === 2 || z === 35 ? 2.4 : 1); for (let i = 0; i <= n; i++) { const k = i / n, a = x0 + (x1 - x0) * k, b = y0 + (y1 - y0) * k; line(P(a, b, 2), P(a, b, 35), i % 4 ? 'rgba(170,178,184,.6)' : '#e0a020', i % 4 ? 1 : 2.4); } };
    side(x, y + o.h, x + o.w, y + o.h); side(x + o.w, y, x + o.w, y + o.h); ctx.globalAlpha *= 0.5; side(x, y, x + o.w, y); side(x, y, x, y + o.h);
  }
  drawItem(g, time = 0) {
    const { ctx } = this, k = clamp(g.t / 0.4, 0, 1), x = lerp(isoX(g.x0, g.y0), isoX(g.x, g.y), k); let y = lerp(isoY(g.x0, g.y0), isoY(g.x, g.y), k) - Math.sin(k * Math.PI) * 38;
    if (k === 1) { ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.ellipse(x, y + 1, 9, 4, 0, 0, 7); ctx.fill(); }
    if (g.kind === 'item') { const c = itemCanvas(g.it), s = 26 / Math.max(c.width, c.height); ctx.save(); ctx.translate(x, y - 5); ctx.rotate(k < 1 ? k * 6.28 : -0.25); ctx.drawImage(c, (-c.width * s) / 2, (-c.height * s) / 2, c.width * s, c.height * s); ctx.restore(); return; }
    if (g.kind === 'credits') { const own = (g.x * 13.7 + g.y * 5.3) % 1, at = ((time / 1.5 + own) % 1) * 1.5, s = k === 1 && at < 0.42 ? Math.sin((at / 0.42) * Math.PI) : 0; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.45 + s * 0.3; ctx.drawImage(glowSprite('#ffc23a'), x - 17, y - 11, 34, 20); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; for (const [a, b] of [[-4, 0], [3, 1], [0, -3]]) { ctx.fillStyle = '#8a6a1c'; ctx.beginPath(); ctx.ellipse(x + a, y + b, 4.4, 2.6, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#ffd76a'; ctx.beginPath(); ctx.ellipse(x + a, y + b - 1.4, 4.4, 2.6, 0, 0, 7); ctx.fill(); } if (s > 0) { ctx.fillStyle = '#fff6d8'; for (const [w, h] of [[11 * s, 1.3], [1.3, 11 * s]]) { ctx.beginPath(); ctx.moveTo(x - w, y - 4); ctx.lineTo(x, y - 4 - h); ctx.lineTo(x + w, y - 4); ctx.lineTo(x, y - 4 + h); ctx.closePath(); ctx.fill(); } } return; }
    if (g.sink) { const s = Math.min(1, g.sink); ctx.save(); ctx.globalAlpha = 1 - s; ctx.fillStyle = g.color; for (let i = 0; i < 9; i++) { const a = i * 2.4, d = s * (6 + (i % 3) * 5); ctx.fillRect(x + Math.cos(a) * d - 1, y + Math.sin(a) * d * 0.5 - Math.sin(s * 3.1) * (4 + (i % 4) * 4) - 1, 2, 2); } ctx.beginPath(); ctx.rect(x - 8, y - 18, 16, 19); ctx.clip(); y += s * 16; }
    ctx.fillStyle = '#14181c'; ctx.fillRect(x - 4.5, y - 13, 9, 14); ctx.fillStyle = g.color; ctx.fillRect(x - 3, y - 10, 6, 10); ctx.fillStyle = '#cfd6dc'; ctx.fillRect(x - 3, y - 15, 6, 3); if (g.sink) ctx.restore();
  }
  drawProj(b, time) {
    const { ctx } = this, x = isoX(b.x, b.y), y = isoY(b.x, b.y) - b.z - (b.h || 0);
    if (b.lob) { shadow(ctx, isoX(b.x, b.y), isoY(b.x, b.y), 5); ctx.fillStyle = '#0b0d10'; ctx.beginPath(); ctx.arc(x, y, 5.6, 0, 7); ctx.fill(); ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(x, y, 4.2, 0, 7); ctx.fill(); return; }
    if (b.look === 'anchor') { const a = Math.atan2(isoY(b.vx, b.vy), isoX(b.vx, b.vy)); this.chain(isoX(b.x0, b.y0), isoY(b.x0, b.y0) - 34, x, y); ctx.save(); ctx.translate(x, y); ctx.rotate(a); for (const [w, c] of [[7, '#0b0d10'], [4, '#b9b08a']]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(9, 0); ctx.moveTo(0, -9); ctx.quadraticCurveTo(13, -6, 9, 0); ctx.quadraticCurveTo(13, 6, 0, 9); ctx.stroke(); } ctx.restore(); return; }
    if (b.look === 'steam') { for (let i = 0; i < 6; i++) { const k = i / 6, u = b.x - b.vx * k * 0.09, v = b.y - b.vy * k * 0.09; ctx.fillStyle = rgba('#eaf4f1', 0.5 - k * 0.38); ctx.beginPath(); ctx.arc(isoX(u, v) + Math.sin(time * 20 + i * 2) * 2 * k, isoY(u, v) - b.z - (b.h || 0) - k * 4, 4.5 + k * 7, 0, 7); ctx.fill(); } return; }
    if (b.look === 'memo') { ctx.save(); ctx.translate(x, y); ctx.rotate(time * 9 + b.x); ctx.scale(1, 0.55 + 0.4 * Math.sin(time * 13 + b.y)); ctx.fillStyle = '#1a1c1e'; ctx.fillRect(-6, -7.5, 12, 15); ctx.fillStyle = '#f6f2e4'; ctx.fillRect(-5, -6.5, 10, 13); ctx.fillStyle = b.color; ctx.fillRect(-3.4, -4, 7, 1.6); ctx.fillRect(-3.4, -0.6, 5, 1.6); ctx.restore(); return; }
    const vx = isoX(b.vx, b.vy), vy = isoY(b.vx, b.vy), n = Math.hypot(vx, vy) || 1, ux = vx / n, uy = vy / n, len = { bullet: 17, bolt: 11, fire: 12, ice: 14, spark: 5, acid: 6, ball: 1 }[b.look] || 12, big = b.team === 'p' ? Math.min(2.2, Math.max(1, b.r / 0.22)) : 1;
    ctx.globalCompositeOperation = 'lighter';
    const g = ({ bullet: 9, bolt: 14, fire: 22, ice: 12, spark: 14, acid: 15, ball: 17 }[b.look] || 12) * big;
    ctx.globalAlpha = 0.7; ctx.drawImage(glowSprite(b.color), x - g, y - g, g * 2, g * 2); ctx.globalAlpha = 1;
    ctx.lineCap = 'round'; ctx.strokeStyle = b.color; ctx.lineWidth = ({ bullet: 2.4, bolt: 4, fire: 7, ice: 4, spark: 3, acid: 7, ball: 8 }[b.look] || 3) * big;
    const jx = b.look === 'spark' ? Math.sin(time * 60 + b.x * 9) * 4 : 0;
    ctx.beginPath(); ctx.moveTo(x - ux * len, y - uy * len); ctx.lineTo(x + jx, y - jx); ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth *= 0.4; ctx.beginPath(); ctx.moveTo(x - ux * len * 0.4, y - uy * len * 0.4); ctx.lineTo(x + jx, y - jx); ctx.stroke();
    if (b.look === 'ball') { ctx.strokeStyle = '#dfe8ff'; ctx.lineWidth = 1.4; for (let i = 0; i < 5; i++) { const w = i * 2.4 + Math.floor(time * 24) * 1.7; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(w) * 8 + 2, y + Math.sin(w) * 5 - 2); ctx.lineTo(x + Math.cos(w) * 17, y + Math.sin(w) * 12); ctx.stroke(); } }
    ctx.globalCompositeOperation = 'source-over';
  }
  drawTrap(o, time, on = true) {
    this.trapOf(o, time, on); if (o.off) { const { ctx } = this, x = isoX(o.x, o.y), y = isoY(o.x, o.y) + o.r * 20; ctx.fillStyle = '#1b2422'; ctx.fillRect(x - 5, y - 5, 10, 7); ctx.fillStyle = '#7dffb0'; ctx.fillRect(x - 3, y - 3.4, 6, 3); } // a tag says somebody has seen to it
  }
  trapOf(o, time, on) {
    const { ctx } = this, x = isoX(o.x, o.y), y = isoY(o.x, o.y), r = o.r * 45.2, h = o.off ? DEAD : HAZARDS[o.kind], oval = (k) => { ctx.beginPath(); ctx.ellipse(x, y, r * k, (r * k) / 2, 0, 0, 7); };
    if (o.kind === 'gas') { this.drawArea({ x: o.x, y: o.y, r: o.r, t: 9, el: 'toxin' }, time); for (let i = 0; i < 6; i++) { const q = (time * 0.35 + i / 6 + o.beat) % 1, a = i * 2.4; ctx.fillStyle = rgba('#b8e04a', (1 - q) * 0.22); ctx.beginPath(); ctx.arc(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.25 - q * 26, 6 + q * 12, 0, 7); ctx.fill(); } return; }
    if (o.kind === 'fire' && !o.hush) { this.drawArea({ x: o.x, y: o.y, r: o.r, t: 9, el: 'heat' }, time); for (let i = 0; i < 7; i++) { const a = i * 2.4 + o.beat * 9, d = r * 0.75 * ((i * 0.37) % 1), f = 6 + Math.sin(time * 9 + i * 2) * 4; ctx.fillStyle = rgba(i % 2 ? '#ffd060' : '#ff6a2c', 0.75); ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * d - 3, y + (Math.sin(a) * d) / 2); ctx.lineTo(x + Math.cos(a) * d, y + (Math.sin(a) * d) / 2 - 6 - f); ctx.lineTo(x + Math.cos(a) * d + 3, y + (Math.sin(a) * d) / 2); ctx.fill(); } return; }
    if (o.kind === 'shredder') { // rollers in the floor, which only turn in Office Hours
      const turn = on ? time * 2.4 : 0; ctx.fillStyle = '#2b2f31'; oval(1.06); ctx.fill(); ctx.strokeStyle = on ? rgba('#ff6a5a', 0.8) : 'rgba(120,130,134,.6)'; ctx.lineWidth = 2.4; ctx.stroke(); ctx.save(); oval(0.9); ctx.clip(); ctx.fillStyle = '#0a0b0c'; oval(1); ctx.fill();
      for (let j = -2; j <= 2; j++) { const v = y + j * r * 0.17; ctx.fillStyle = shade('#6c757a', j % 2 ? -0.35 : -0.15); ctx.fillRect(x - r, v - r * 0.07, r * 2, r * 0.14); ctx.fillStyle = on ? '#dfe6ea' : '#8a9296'; for (let i = -6; i <= 6; i++) { const u = x + (i + ((turn * (j % 2 ? 1 : -1)) % 1)) * r * 0.18; ctx.beginPath(); ctx.moveTo(u - 3, v + 1.4); ctx.lineTo(u, v - 4.4); ctx.lineTo(u + 3, v + 1.4); ctx.fill(); } }
      ctx.restore(); for (let i = 0; i < 5; i++) { const g = i * 1.9 + o.beat * 7; ctx.fillStyle = '#e8e4d2'; ctx.fillRect(x + Math.cos(g) * r * 1.15 - 3, y + Math.sin(g) * r * 0.58, 6, 1.6); } return;
    }
    if (o.kind === 'live') { // a cable in the water: it hums, then the water round it goes white
      const k = pulse(o, time), on = o.off ? 0 : k.out ? 1 : k.warn ? 0.25 + k.rise * 0.35 : 0.08; ctx.save(); oval(1); ctx.clip();
      ctx.fillStyle = rgba(h.color, on * 0.55); oval(1); ctx.fill(); ctx.strokeStyle = rgba('#eafcff', Math.min(1, on * 1.1)); ctx.lineWidth = k.out ? 2 : 1.2;
      for (let i = 0; i < (k.out ? 7 : 3); i++) { let a = i * 2.4 + Math.floor(time * 16) * 1.7, u = x, v = y; ctx.beginPath(); ctx.moveTo(u, v); for (let j = 0; j < 4; j++) { a += Math.sin(i * 9 + j * 5 + Math.floor(time * 16)) * 0.9; u += Math.cos(a) * r * 0.3; v += Math.sin(a) * r * 0.15; ctx.lineTo(u, v); } if (k.warn || k.out) ctx.stroke(); }
      ctx.restore(); ctx.strokeStyle = rgba(h.color, 0.35 + on * 0.5); ctx.lineWidth = 2; ctx.setLineDash([8, 6]); oval(1); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = '#14181a'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x - 20, y - 5); ctx.quadraticCurveTo(x - 6, y + 9, x + 3, y); ctx.stroke(); ctx.fillStyle = k.warn || k.out ? '#ffffff' : '#c9764a'; ctx.beginPath(); ctx.arc(x + 4, y - 1, 2.6, 0, 7); ctx.fill(); return;
    }
    if (o.kind === 'steam') {
      const k = pulse(o, time); ctx.strokeStyle = rgba(h.color, k.warn || k.out ? 0.8 : 0.35); ctx.lineWidth = 2; ctx.setLineDash([8, 6]); oval(1); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = '#20282a'; oval(0.42); ctx.fill(); ctx.strokeStyle = '#5a6a6a'; ctx.lineWidth = 1.5; ctx.stroke(); for (let i = -2; i < 3; i++) { ctx.beginPath(); ctx.moveTo(x - r * 0.3, y + i * r * 0.07); ctx.lineTo(x + r * 0.3, y + i * r * 0.07); ctx.stroke(); }
      const n = o.off ? 0 : k.out ? 12 : k.warn ? 5 : 1, up = k.out ? 74 : 20; for (let i = 0; i < n; i++) { const q = (time * (k.out ? 1.5 : 0.8) + i / n + o.beat) % 1; ctx.fillStyle = rgba('#dfeeec', (1 - q) * (k.out ? 0.3 : 0.2)); ctx.beginPath(); ctx.arc(x + Math.sin(i * 2.4 + q * 3) * r * 0.45 * (0.3 + q), y - q * up, 5 + q * (k.out ? 17 : 6), 0, 7); ctx.fill(); } return;
    }
    ctx.fillStyle = o.kind === 'ice' ? 'rgba(120,200,255,.28)' : 'rgba(24,27,30,.85)'; oval(1); ctx.fill(); ctx.strokeStyle = rgba(h.color, 0.7); ctx.lineWidth = 2; ctx.stroke();
    if (o.kind === 'ice') { ctx.strokeStyle = 'rgba(220,244,255,.6)'; ctx.lineWidth = 1; for (let i = 0; i < 5; i++) { const a = i * 1.3 + o.beat * 9; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.4); ctx.stroke(); } return; }
    const k = spikes(o, time), up = k.out ? 17 : k.warn ? 5 : 0; for (let i = 0; i < 9; i++) { const a = i * 0.785, d = i === 8 ? 0 : r * 0.6, u = x + Math.cos(a) * d, v = y + (Math.sin(a) * d) / 2; ctx.fillStyle = '#07080a'; ctx.beginPath(); ctx.ellipse(u, v, 3.4, 1.8, 0, 0, 7); ctx.fill(); if (up) { ctx.fillStyle = k.out ? '#d5dbe0' : '#ffb060'; ctx.beginPath(); ctx.moveTo(u - 2.4, v); ctx.lineTo(u, v - up); ctx.lineTo(u + 2.4, v); ctx.fill(); } }
  }
  drawArea(a, time) {
    const { ctx } = this, x = isoX(a.x, a.y), y = isoY(a.x, a.y), r = a.r * 45.2;
    if (a.marker) {
      const k = 1 - a.t / a.life; ctx.fillStyle = rgba(a.color, 0.16); ctx.beginPath(); ctx.ellipse(x, y, r, r / 2, 0, 0, 7); ctx.fill(); ctx.strokeStyle = rgba(a.color, 0.9); ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = rgba(a.color, 0.28); ctx.beginPath(); ctx.ellipse(x, y, r * k, (r * k) / 2, 0, 0, 7); ctx.fill();
      if (a.meteor) { const h = a.t * 620; ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(glowSprite('#ff8a3c'), x + h * 0.3 - 40, y - h - 40, 80, 80); ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#ffd9a0'; ctx.beginPath(); ctx.arc(x + h * 0.3, y - h, 11, 0, 7); ctx.fill(); }
      return;
    }
    if (a.foam) { const f = Math.min(1, a.t); for (let i = 60; i--;) { const g = i * 2.4, d = r * 0.92 * Math.sqrt((i + 0.5) / 60); ctx.fillStyle = rgba(['#c3d6de', '#dfecf2', '#f4fbff'][i % 3], 0.85 * f); ctx.beginPath(); ctx.ellipse(x + Math.cos(g) * d, y + (Math.sin(g) * d) / 2, 9 + (i % 4) * 2, 5 + (i % 3), 0, 0, 7); ctx.fill(); } return; }
    const c = { heat: '#ff6a2c', cryo: '#7fd8ff', haven: '#ffb347' }[a.el] || '#8fd03a', f = Math.min(1, a.t * 2);
    ctx.fillStyle = rgba(c, 0.2 * f + 0.04 * Math.sin(time * 9)); ctx.beginPath(); ctx.ellipse(x, y, r, r / 2, 0, 0, 7); ctx.fill(); ctx.strokeStyle = rgba(c, 0.4 * f); ctx.lineWidth = 2; ctx.stroke();
  }
  drawFx(f) {
    const { ctx } = this, k = f.t / f.life, x = isoX(f.x, f.y), y = isoY(f.x, f.y);
    if (f.k === 'p') { const s = f.size * (1 - k * 0.6); ctx.globalAlpha = 1 - k * k; if (f.glow) ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = f.color; ctx.beginPath(); ctx.arc(x, y - f.z, s, 0, 7); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; } else if (f.k === 'smoke') { ctx.globalAlpha = 0.3 * (1 - k); ctx.fillStyle = f.color; ctx.beginPath(); ctx.arc(x, y - f.z, f.size * (0.6 + k), 0, 7); ctx.fill(); } else if (f.k === 'ring') { const e = 1 - (1 - k) ** 3, r = f.r * 45.2 * e; ctx.globalAlpha = 1 - k; ctx.strokeStyle = f.color; ctx.lineWidth = f.thick ? 7 * (1 - k) + 1 : 3; ctx.beginPath(); ctx.ellipse(x, y, r, r / 2, 0, 0, 7); ctx.stroke(); } else if (f.k === 'swing') {
      ctx.globalAlpha = (1 - k) * 0.85; ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = rgba(f.color, 0.5); ctx.beginPath();
      const a0 = f.dir - f.arc / 2, a1 = a0 + f.arc * Math.min(1, k * 1.8 + 0.15); let first = true;
      for (let i = 0; i <= 10; i++) { const a = a0 + ((a1 - a0) * i) / 10, wx = f.x + Math.cos(a) * f.reach, wy = f.y + Math.sin(a) * f.reach; if (first) { ctx.moveTo(isoX(wx, wy), isoY(wx, wy) - 17); first = false; } else ctx.lineTo(isoX(wx, wy), isoY(wx, wy) - 17); }
      for (let i = 10; i >= 0; i--) { const a = a0 + ((a1 - a0) * i) / 10, q = f.reach * 0.62, wx = f.x + Math.cos(a) * q, wy = f.y + Math.sin(a) * q; ctx.lineTo(isoX(wx, wy), isoY(wx, wy) - 17); }
      ctx.closePath(); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
    } else if (f.k === 'beam') {
      if (f.as === 'links') return; // a chain, drawn with the others
      const x1 = isoX(f.x1, f.y1), y1 = isoY(f.x1, f.y1) - f.z1, y0 = y - f.z, d = Math.hypot(x1 - x, y1 - y0) || 1, n = f.jag ? Math.max(3, Math.round(d / 16)) : 1, nx = -(y1 - y0) / d, ny = (x1 - x) / d;
      ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const [w, c, al] of [[f.w * 3.4, f.color, 0.35], [f.w * 1.3, f.color, 0.9], [f.w * 0.55, '#ffffff', 1]]) { ctx.globalAlpha = al * (1 - k); ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x, y0); for (let i = 1; i < n; i++) { const o = Math.sin(f.seed + i * 12.9 + Math.floor(f.t * 40) * 7) * f.jag; ctx.lineTo(x + ((x1 - x) * i) / n + nx * o, y0 + ((y1 - y0) * i) / n + ny * o); } ctx.lineTo(x1, y1); ctx.stroke(); }
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1;
  }

  lighting(G, seen) {
    const { lctx: g, light: c, ctx } = this, L = G.level, z = this.zoom / this.coarse, W = c.width, H = c.height;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H);
    g.fillStyle = L.town ? 'rgba(6,14,18,.5)' : L.slum ? 'rgba(3,9,10,.77)' : L.zone === 1 ? 'rgba(2,10,12,.78)' : 'rgba(4,5,10,.8)'; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'destination-out';
    const glows = [], hole = (x, y, r, z0, a, color) => {
      const px = (isoX(x, y) - this.cam.x) * z + W / 2, py = (isoY(x, y) - z0 - this.cam.y) * z + H / 2, rr = r * 45 * z;
      if (px < -rr || py < -rr || px > W + rr || py > H + rr) return;
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, rr); gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(0.45, `rgba(0,0,0,${a * 0.7})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.setTransform(1, 0, 0, 0.62, px, py); g.fillStyle = gr; g.fillRect(-rr, -rr, rr * 2, rr * 2);
      if (color) glows.push([x, y, r, z0, color]);
    };
    if (L.glow > 0.02) for (const o of L.objs) if (o.type === 'strip') { const u = under(o); if (seen(u)) hole(u.x, u.y, STRIP.reach * 1.3, 8, 0.9 * L.glow); }
    for (const m of L.mons) if (m.def.round && m.life > 0 && seen(m)) { g.setTransform(z, 0, 0, z, (isoX(m.x, m.y) - this.cam.x) * z + W / 2, (isoY(m.x, m.y) - this.cam.y) * z + H / 2); g.fillStyle = 'rgba(0,0,0,.6)'; g.beginPath(); g.moveTo(0, 0); this.fan(L, m, (dx, dy) => g.lineTo(isoX(dx, dy), isoY(dx, dy))); g.closePath(); g.fill(); }
    for (const a of G.allies) if (seen(a.p)) hole(a.p.x, a.p.y, L.town ? 4.5 : 2 + 2.5 * a.p.glow, 16, 0.9);
    if (!G.p.dead || G.down) hole(G.p.x, G.p.y, G.light * (L.town ? 1 : 1.12) + Math.sin(G.time * 7) * 0.05, 16, 1);
    for (const o of L.objs) { const l = o.type === 'crystal' ? [o.hue, 2.8, 16] : o.type === 'neon' ? [o.hue, 3.2, 50] : o.type === 'pump' || o.type === 'haul' ? [jobHue(L, o), 2.4, 26] : o.type === 'shrine' ? [shrineOf(o).color, 3.4, 30] : o.type === 'portal' ? [beaconHue(o.seat)[0], 4, 24] : PROP_LIGHT[guise(o, G)]; const pw = ELECTRIC.has(o.type) ? Math.min(1, power(L, o.x, o.y)) * (o.type === 'lift' && !liftOn(G.run, o) ? 0.25 : 1) : 1; if (l && pw > 0.04 && seen(o) && !o.open && !o.used) hole(o.x, o.y, l[1] * (0.5 + 0.5 * pw) + (o.type === 'lamp' ? Math.sin(G.time * 11 + o.x * 5) * 0.06 : 0), l[2], 0.85 * pw, pw > 0.3 ? l[0] : null); }
    for (const b of L.projs) if (!b.lob && seen(b)) hole(b.x, b.y, b.look === 'fire' ? 2.6 : 1.4, 16, 0.6);
    for (const a of L.areas) if (seen(a)) hole(a.x, a.y, a.r * 1.7, 4, 0.7, a.el === 'heat' || a.meteor ? '#ff7a2c' : null);
    for (const f of G.fx) if (f.k === 'flash' && seen(f)) hole(f.x, f.y, f.r * 1.5, 10, 1 - f.t / f.life);
    for (const i of L.items) if (i.beam && seen(i)) hole(i.x, i.y, 2.4, 10, 0.8);
    for (const m of L.mons) if (seen(m) && (m.def.look === 'angler' || m.def.look === 'jelly' || m.def.look === 'clutch')) hole(m.x, m.y, m.def.look === 'angler' ? 2.6 : 1.7, 24, 0.7, m.def.look === 'angler' ? '#ffb45a' : m.def.glow);
    for (const m of L.mons) if (m.def.boss && m.state !== 'sleep' && seen(m)) hole(m.x, m.y, 3.4, 20, 0.7, m.def.look === 'officer' || m.def.look === 'contractor' ? '#ffb84a' : '#ff4a2a');
    this.darken(c, glows);
    if (!L.town && !L.arena && !G.p.dead && (!G.p.lamp || G.p.stamped > 0)) { const r = G.p.shown * 45.2; ctx.globalAlpha = G.p.stamped > 0 ? 0.6 : hintOf(G.p, G.time) * 1.6; ctx.strokeStyle = G.p.stamped > 0 ? 'rgb(255,70,60)' : G.p.shown > NOTICE.dark ? 'rgb(255,150,70)' : 'rgb(110,170,255)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(isoX(G.p.x, G.p.y), isoY(G.p.x, G.p.y), r, r / 2, 0, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; } else G.p._ring = null; // how close is too close
  }

  /** Names, numbers and bars, drawn at page scale so text stays crisp. */
  overlay(G, ui, seen) {
    const { ctx } = this, L = G.level, Z = this.zoom * this.push; ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const font = (n, w = 600) => { ctx.font = `${w} ${n}px "Eurostile", "DIN Alternate", "Bahnschrift", "Segoe UI", system-ui, sans-serif`; };
    for (const m of L.mons) {
      if (m.rival !== undefined) continue; this.mark(m, G, seen, font);
      if (m.state === 'sleep' || !seen(m) || (m.life >= m.maxLife && !m.elite) || m.def.boss) continue;
      const q = this.toPage(m.x, m.y, 50 * m.def.size + 4), w = (m.elite || m.def.unique ? 44 : 30) * Math.min(1.4, Z);
      this.lifeBar(m, q.x - w / 2, q.y, w, m.elite || m.def.unique ? 5 : 4, m.elite === 2 || m.def.unique ? ['#ffe9a8', '#f0a52c', '#7a4308'] : m.elite ? ['#c3d3ff', '#5d82f5', '#1c2f86'] : ['#ff9a80', '#dd3a2c', '#6e100c']);
      if (m.elite || m.def.unique) {
        ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.lineWidth = 3; const say = (s, x, y, c) => { ctx.fillStyle = c; ctx.strokeText(s, x, y); ctx.fillText(s, x, y); }, up = m.mods.length ? 12 : 0;
        font(m.elite === 1 ? 11 : 12, 700); say(m.name, q.x, q.y - 9 - up, m.star ? GOLD : m.elite === 1 ? '#a9c1ff' : '#ffd98a'); if (m.star) { font(10, 700); say(`★ ${TITLE} ★`, q.x, q.y - 22 - up, GOLD); }
        if (up) { font(10, 600); const w = m.mods.map((k) => ctx.measureText(ELITE_MODS[k].name).width + 7); let x = q.x - w.reduce((a, b) => a + b, 0) / 2; m.mods.forEach((k, i) => { say(ELITE_MODS[k].name, x + w[i] / 2, q.y - 8, ELITE_MODS[k].color); x += w[i]; }); }
      }
    }
    for (const a of G.allies) if (seen(a.p)) this.nameTag(a, font, Z, L.arena); this.said = []; for (const a of G.allies) if (a.p.say && seen(a.p)) this.bubble(G, a.p, font, CLASSES[a.hero.cls].trim, 26); if (G.p.say && ui.showSay !== false) this.bubble(G, G.p, font, CLASSES[G.hero.cls].trim, 8);
    // Loot labels, nudged apart so none overlap
    this.labels = [];
    const small = (g) => g !== ui.focus && Boolean(g.it) && dull(G.hero, G.S, g.it); // what you have no use for keeps a small, dim name, so the rest stands out
    const cue = (g) => Boolean(g.it) && worthCue(G.hero, G.S, g.it, settings.loot, stashFor(G.hero));
    for (const g of L.items) if (g.kind === 'item' && g.t > 0.4 && seen(g) && cue(g)) { const q = this.toPage(g.x, g.y, 0), rx = 22 * Z, ry = 11 * Z, hue = g.it?.rarity === 'normal' && g.it.sockets ? '#d5dde4' : (g.color || '#c5ced6'); ctx.globalAlpha = 0.58; ctx.strokeStyle = hue; ctx.lineWidth = 1.7; ctx.beginPath(); ctx.ellipse(q.x, q.y + 2, rx, ry, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 0.22; ctx.beginPath(); ctx.ellipse(q.x, q.y + 2, rx * 0.7, ry * 0.7, 0, 0, Math.PI * 2); ctx.stroke(); }
    ctx.globalAlpha = 1;
    const bait = L.mons.filter((m) => m.hidden && m.def.lurks && seen(m)).map((m) => ({ x: m.x, y: m.y, t: 9, kind: 'item', beam: true, color: BAIT, label: 'Unattended Item' }));
    const shown = [...bait, ...L.items.filter((g) => g.t > 0.4 && seen(g) && (g.kind === 'item' || g === ui.focus))].map((g) => { const q = this.toPage(g.x, g.y, 0), dim = small(g), mark = cue(g); font(dim ? 11 : 12.5, 600); return { g, dim, mark, x: q.x, y: q.y - 24 * Z, w: ctx.measureText(g.label).width + (dim ? 10 : 14) + (mark ? 8 : 0), h: dim ? 16 : 19 }; }).sort((a, b) => b.y - a.y);
    for (const l of shown) { let tries = 0; while (tries++ < 30) { const hit = this.labels.find((o) => Math.abs(o.x - l.x) < (o.w + l.w) / 2 + 2 && Math.abs(o.y - l.y) < 20); if (!hit) break; l.y = hit.y - 20.5; } this.labels.push(l); }
    for (const l of this.labels) { const on = l.g === ui.focus, a = l.dim ? 0.55 : 1; font(l.dim ? 11 : 12.5, 600); ctx.globalAlpha = a; const f = ctx.createLinearGradient(0, l.y - l.h / 2, 0, l.y + l.h / 2); f.addColorStop(0, on ? 'rgba(66,108,138,.96)' : 'rgba(34,41,48,.88)'); f.addColorStop(1, on ? 'rgba(20,40,56,.96)' : 'rgba(5,7,9,.88)'); ctx.fillStyle = f; ctx.fillRect(l.x - l.w / 2, l.y - l.h / 2, l.w, l.h); ctx.fillStyle = l.g.color; ctx.globalAlpha = 0.9 * a; ctx.fillRect(l.x - l.w / 2, l.y - l.h / 2, 2, l.h); ctx.globalAlpha = a; if (l.g.beam || on) { ctx.strokeStyle = on ? '#9fe8ff' : l.g.color; ctx.lineWidth = 1; ctx.strokeRect(l.x - l.w / 2 + 0.5, l.y - l.h / 2 + 0.5, l.w - 1, l.h - 1); } ctx.fillStyle = l.g.color; ctx.fillText(l.g.label, l.x - (l.mark ? 3 : 0), l.y + 1); if (l.mark) { ctx.globalAlpha = 0.95 * a; ctx.beginPath(); ctx.arc(l.x + l.w / 2 - 6, l.y, 2.35, 0, Math.PI * 2); ctx.fill(); } } ctx.globalAlpha = 1;
    for (const o of L.objs) if (o.name && (L.town || o.lost || o === ui.focus || o.type === 'corpse' || o.type === 'portal') && seen(o)) { const q = this.toPage(o.x, o.y, { npc: 62, lift: 86, stash: 52, fabricator: 62, board: 74, portal: 70 }[o.type] || 34); font(13, 700); ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.strokeText(o.name, q.x, q.y); ctx.fillStyle = o === ui.focus ? '#ffffff' : o.type === 'portal' ? beaconHue(o.seat)[0] : '#f0d9a8'; ctx.fillText(o.name, q.x, q.y); const due = o.npc === 'clerk' && G.hero.owed?.length > 0, news = !due && o.npc && !o.lost && tale(G.hero, o.npc), sub = due ? 'Has your pay' : news ? 'Has a story' : o.title; if (sub) { font(11, due || news ? 700 : 500); ctx.strokeText(sub, q.x, q.y + 13); ctx.fillStyle = due ? '#7dffb0' : news ? '#ffc861' : '#9fb4c0'; ctx.fillText(sub, q.x, q.y + 13); } }
    if (ui.focus && !ui.focus.name && FOCUS_NAME[ui.focus.type]) { const o = ui.focus, name = o.type === 'lift' && !liftOn(G.run, o) ? 'Switch the Lift On' : o.type === 'shrine' ? `Shrine: ${shrineOf(o).say}` : (L.zone === 2 && OFFICE_NAME[o.type]) || FOCUS_NAME[o.type], q = this.toPage(o.x, o.y, { lift: 84, sealed: 74, pump: 70, shrine: 74, notice: 62, aidbox: 60, fusebox: 60, maskbox: 58, relief: 58, placard: 56 }[o.type] || 38); font(13, 700); ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.strokeText(name, q.x, q.y); ctx.fillStyle = '#fff'; ctx.fillText(name, q.x, q.y); }
    const work = G.p.act?.fix || G.p.act?.set || (ui.focus && !ui.focus.type && !ui.focus.def && !ui.focus.uidG && (HAZARDS[ui.focus.kind] || ui.focus.f) ? ui.focus : null);
    if (work) { const q = this.toPage(work.x, work.y, G.p.act?.set === work ? 58 : 34), a = G.p.act, k = a && (a.fix === work || a.set === work) ? clamp(a.t / a.dur, 0, 1) : -1, s = work.f ? 'Break the stones' : k < 0 ? `Disarm ${HAZARDS[work.kind].name}` : a.set ? `Setting up ${SKILLS[a.id].name}` : 'Disarming'; font(13, 700); ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.strokeText(s, q.x, q.y); ctx.fillStyle = '#fff'; ctx.fillText(s, q.x, q.y); if (k >= 0) { ctx.fillStyle = 'rgba(0,0,0,.8)'; ctx.fillRect(q.x - 33, q.y + 11, 66, 8); ctx.fillStyle = '#7dffb0'; ctx.fillRect(q.x - 31, q.y + 13, 62 * k, 4); } }
    this.jobBar(G, seen, font);
    if (ui.showNumbers) for (const f of G.floats) { const q = this.toPage(f.x, f.y, f.z), k = f.t / f.life; font(f.size * Math.min(1.35, Math.max(1, Z)), 700); ctx.globalAlpha = 1 - k * k; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText(f.text, q.x, q.y); ctx.fillStyle = f.color; ctx.fillText(f.text, q.x, q.y); }
    ctx.globalAlpha = 1;
    if (!G.p.dead) {
      const hurt = 1 - G.p.life / G.S.maxLife;
      if (hurt > 0.65 || G.p.hurt > 0) { const a = Math.max(G.p.hurt * 1.4, hurt > 0.65 ? (hurt - 0.65) * (0.9 + 0.35 * Math.sin(G.time * 6)) : 0), gr = ctx.createRadialGradient(this.w / 2, this.h / 2, this.h * 0.35, this.w / 2, this.h / 2, this.w * 0.62); gr.addColorStop(0, 'rgba(160,10,10,0)'); gr.addColorStop(1, `rgba(160,10,10,${clamp(a, 0, 0.6)})`); ctx.fillStyle = gr; ctx.fillRect(0, 0, this.w, this.h); }
    }
  }

  /** A question mark over something that has heard a noise, and an exclamation mark when it finds you. You hear the first kind through the dark. */
  mark(m, G, seen, font) {
    const { ctx } = this, found = G.time - (m.alertT ?? -9), there = seen(m); if (!there && (m.state !== 'search' || dist(m, G.p) > 12)) return; if (m.def.round && m.state === 'search') return; if (m.state !== 'search' && !(found < 0.8)) return;
    const up = m.state !== 'search', q = this.toPage(m.x, m.y, 50 * m.def.size + (m.elite === 2 ? 34 : 14)), pop = up ? 1 + Math.max(0, 0.25 - found) * 2 : 1 + Math.sin(G.time * 5 + m.id) * 0.06;
    ctx.save(); font(22 * pop, 800); ctx.globalAlpha = up ? Math.min(1, (0.8 - found) * 4) : there ? 1 : 0.5; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.strokeText(up ? '!' : '?', q.x, q.y); ctx.fillStyle = up ? '#ff6a4a' : '#ffd75a'; ctx.fillText(up ? '!' : '?', q.x, q.y); ctx.restore();
  }
  /** A teammate's name and life. While they are down, a ring fills as someone helps them up. */
  /** @param foe true in a duel */
  nameTag(a, font, Z, foe) {
    const { ctx } = this, { p, hero } = a, q = this.toPage(p.x, p.y, p.dead ? 24 : 62), w = 46 * Math.min(1.4, Math.max(0.8, Z)), y = q.y; font(13, 700); ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(0,0,0,.85)';
    const name = p.dead ? `${hero.name} is ${foe ? 'out' : 'down'}` : hero.name; ctx.strokeText(name, q.x, y - 10); ctx.fillStyle = p.dead ? '#ff8a78' : CLASSES[hero.cls].trim; ctx.fillText(name, q.x, y - 10);
    if (!p.dead) { this.lifeBar(p, q.x - w / 2, y, w, 4, foe ? ['#ffb09a', '#e0402c', '#5e120c'] : ['#b6ffb0', '#4fc65a', '#175a23']); return; } if (foe) return;
    const r = 15, cy = q.y + 12; ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.beginPath(); ctx.arc(q.x, cy, r, 0, 7); ctx.stroke(); ctx.lineWidth = 3.5; ctx.strokeStyle = '#4a565f'; ctx.stroke(); if (p.rv > 0) { ctx.strokeStyle = '#7dffb0'; ctx.beginPath(); ctx.arc(q.x, cy, r, -Math.PI / 2, -Math.PI / 2 + p.rv * Math.PI * 2); ctx.stroke(); }
  }
  /** What somebody just said, over their head. up: how far above it, to clear their name */
  bubble(G, p, font, hue, up) {
    const { ctx } = this, s = p.say, age = G.time - s.t, a = Math.min(1, age * 9, (s.for - age) * 2.5); if (!(a > 0)) return; const q = this.toPage(p.x, p.y, p.dead ? 30 : 62), small = Boolean(this.corner), size = small ? 12.5 : 14; font(size, 600); ctx.save(); ctx.globalAlpha = a;
    const most = small ? 170 : 236, wide = (t) => ctx.measureText(t).width, l = s.lines ||= wrap(s.text, most, wide), art = s.art ? size * 1.9 : 0, row = size * 1.25, w = Math.max(...l.map(wide)) + 18 + art, h = Math.max(l.length * row, art && size * 1.5) + 10, x = clamp(q.x - w / 2, 6, Math.max(6, this.w - w - 6)), tip = clamp(q.x, x + 10, x + w - 10); let y = q.y - up - h - 7;
    for (let i = 0; i < 4; i++) { const o = this.said.find((o) => x < o.x + o.w + 3 && o.x < x + w + 3 && y < o.y + o.h + 9 && o.y < y + h + 9); if (!o) break; y = o.y - h - 9; } y = Math.max(6, y); this.said.push({ x, y, w, h }); // people standing close together do not talk over each other
    ctx.fillStyle = 'rgba(7,10,13,.92)'; ctx.strokeStyle = hue; ctx.lineWidth = 1.25; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h); ctx.lineTo(tip + 5, y + h); ctx.lineTo(tip, y + h + 6); ctx.lineTo(tip - 5, y + h); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill(); ctx.stroke();
    if (art) { const k = (size * 1.5) / 24; ctx.save(); ctx.translate(x + 7, y + h / 2 - 12 * k); ctx.scale(k, k); ctx.lineWidth = 1.9; ctx.lineCap = ctx.lineJoin = 'round'; ctx.stroke(ink(s.art)); ctx.restore(); }
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#f2f6f8'; l.forEach((t, i) => ctx.fillText(t, x + 9 + art, y + h / 2 + (i - (l.length - 1) / 2) * row + 0.5)); ctx.restore();
  }
  /** A small bar over a monster. The pale part shows the life it has just lost. */
  lifeBar(m, x, y, w, h, [hi, mid, lo]) {
    const { ctx } = this, k = clamp(m.life / (m.maxLife || 1), 0, 1); let g = this.bars.get(m) ?? 1; g = Math.max(k, g - Math.max(0.004, (g - k) * 0.07)); this.bars.set(m, g);
    ctx.fillStyle = 'rgba(0,0,0,.85)'; ctx.fillRect(x - 2, y - 2, w + 4, h + 4); ctx.fillStyle = '#5b656d'; ctx.fillRect(x - 1, y - 1, w + 2, h + 2); ctx.fillStyle = '#0c0d10'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#ffe2b0'; ctx.fillRect(x, y, w * g, h); const f = ctx.createLinearGradient(0, y, 0, y + h); f.addColorStop(0, hi); f.addColorStop(0.35, mid); f.addColorStop(1, lo); ctx.fillStyle = f; ctx.fillRect(x, y, w * k, h);
  }
  /** How far along the pump or the cart is, and what it is waiting for. */
  jobBar(G, seen, font) {
    const L = G.level, T = L.task; if (!T?.at || !T.on || T.done || !seen(T.at)) return;
    const { ctx } = this, q = this.toPage(T.at.x, T.at.y, T.at.type === 'pump' ? 74 : 60), w = 66, wait = HOLD_TEXT[T.id]?.[T.hold], k = progress(T);
    ctx.fillStyle = 'rgba(0,0,0,.85)'; ctx.fillRect(q.x - w / 2 - 2, q.y - 2, w + 4, 9); ctx.fillStyle = '#5b656d'; ctx.fillRect(q.x - w / 2 - 1, q.y - 1, w + 2, 7); ctx.fillStyle = '#0c0d10'; ctx.fillRect(q.x - w / 2, q.y, w, 5); ctx.fillStyle = wait ? '#8a94a0' : jobHue(L, T.at); ctx.fillRect(q.x - w / 2, q.y, w * k, 5);
    if (wait) { font(12.5, 700); ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.strokeText(wait, q.x, q.y - 11); ctx.fillStyle = '#ffcf8a'; ctx.fillText(wait, q.x, q.y - 11); }
  }
  /** The number of the floor, painted on a wall here and there. */
  floorNo(L, i, x, y) {
    const { ctx } = this, left = L.tiles[i + L.w], right = L.tiles[i + 1]; if (!left && !right) return; ctx.save(); ctx.translate(x + (left ? -16 : 16), y - 20); ctx.transform(1, left ? 0.5 : -0.5, 0, 1, 0, 0); ctx.font = '800 21px "Eurostile", "DIN Alternate", "Bahnschrift", "Segoe UI", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.globalAlpha *= 0.34; ctx.fillStyle = '#e6dcc0'; ctx.fillText(L.floor, 0, 0); ctx.restore();
  }
  /** What the signs mean, for those on the full map right now, under the name of the place. */
  mapKey(key, G) {
    const { ctx } = this, { floor, zone } = G.level, far = nth(floor), W = ways(G), lost = [W.lift === 'lost' && ['lift', 'Lift: not found yet'], W.down === 'lost' && ['down', 'Way down: not found yet']].filter(Boolean), head = [far ? floorLabel(floor) : `${floorLabel(floor)} · ${floorName(floor)}`, `${far ? '' : `${ZONES[zone].name} · `}${TIER_NAMES[G.run.tier]}`], all = Object.keys(MAP_NAMES).filter((n) => key.has(n)), k = Math.min(1.3, Math.max(0.8, this.h / 800)), row = 21 * k, x = Math.max(16 + (this.corner?.left || 0), this.w / 2 - 780 * k), H = (all.length + lost.length) * row + 58 * k; let y = Math.max(16, this.h * 0.44 - H / 2); ctx.save(); ctx.font = `600 ${12.5 * k}px "Eurostile", "DIN Alternate", "Bahnschrift", "Segoe UI", system-ui, sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(5,8,10,.72)'; ctx.fillRect(x, y, Math.max(...head.map((t, i) => ctx.measureText(t).width * (i ? 1 : 1.18)), ...lost.map(([, t]) => ctx.measureText(t).width + 26 * k), ...all.map((n) => ctx.measureText(MAP_NAMES[n]).width + 26 * k)) + 20 * k, H); const small = ctx.font; y += 16 * k; ctx.font = small.replace(/[\d.]+px/, `${14.5 * k}px`); ctx.fillStyle = '#ffe0a8'; ctx.fillText(head[0], x + 10 * k, y); ctx.font = small; y += 18 * k; ctx.fillStyle = '#9fb0bb'; ctx.fillText(head[1], x + 10 * k, y); y += 15 * k + row / 2;
    for (const [n, t] of lost) { this.unknown(n, x + 17 * k, y, 14 * k); ctx.fillStyle = '#9fb0bb'; ctx.fillText(t, x + 33 * k, y + 1); y += row; }
    for (const n of all) { mapIcon(ctx, n, x + 17 * k, y, 14 * k, key.get(n)); ctx.fillStyle = '#d5dfe6'; ctx.fillText(MAP_NAMES[n], x + 33 * k, y + 1); y += row; } ctx.restore();
  }
  /** A sign for something you have not found: its shape in grey, with a question mark. */
  unknown(name, x, y, size) { const { ctx } = this; ctx.save(); mapIcon(ctx, name, x, y, size, '#4d5b66'); ctx.font = `800 ${size * 0.95}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = size * 0.24; ctx.lineJoin = 'round'; ctx.strokeStyle = '#05070a'; ctx.strokeText('?', x + size * 0.36, y + size * 0.2); ctx.fillStyle = '#ffe0a8'; ctx.fillText('?', x + size * 0.36, y + size * 0.2); ctx.restore(); }
  /** Along the top of the small map: the floor, and whether you have found the lift and the way down. A phone's map has no room for the last one. */
  mapHead(G, x, y, w, small) {
    const { ctx } = this, L = G.level, W = ways(G), s = small ? 12 : 14, at = (i) => x + w - 13 - i * 21, my = y + 12; if (L.arena) return; ctx.save(); ctx.fillStyle = 'rgba(4,7,10,.62)'; ctx.fillRect(x, y, w, 23);
    ctx.font = `700 ${small ? 12 : 13}px "Eurostile", "DIN Alternate", "Bahnschrift", "Segoe UI", system-ui, sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#e8dcc0'; ctx.fillText(floorLabel(L.floor), x + 8, my + 0.5);
    if (W.down && !small) { if (W.down === 'lost') this.unknown('down', at(0), my, s); else if (W.down === 'shut') mapIcon(ctx, 'lock', at(0), my, s, '#ff5c4a'); else mapIcon(ctx, 'down', at(0), my, s, '#ffcf5a'); }
    if (W.lift) { const i = W.down && !small ? 1 : 0, now = W.lift === 'on'; if (now && L.liftSaid === 'off') L.liftLit = G.time; L.liftSaid = W.lift; const lit = G.time - (L.liftLit ?? -9), k = lit < 1.6 ? 1 - lit / 1.6 : 0;
      if (k) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = k; ctx.drawImage(glowSprite('#6fd8ff'), at(i) - 20, my - 20, 40, 40); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
      if (W.lift === 'lost') this.unknown('lift', at(i), my, s); else mapIcon(ctx, now ? 'lift' : 'liftOff', at(i), my, s * (1 + k * 0.5), now ? '#6fd8ff' : '#ff9a6a'); }
    ctx.restore();
  }
  drawMap(G) {
    const L = G.level, { ctx } = this, T = 3;
    if (!L.map || L.map.by !== this.paints) { L.map = makeCanvas((L.w + L.h) * T, ((L.w + L.h) * T) / 2); L.map.by = this.paints; L.mapDirty = true; }
    const mx = (x, y) => (x - y + L.h) * T, my = (x, y) => ((x + y) * T) / 2;
    if (L.mapDirty) {
      L.mapDirty = false; const g = L.map.getContext('2d'); g.clearRect(0, 0, L.map.width, L.map.height);
      for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) { const i = y * L.w + x; if (!L.explored[i] || (!L.tiles[i] && !L.view.wall[i])) continue; g.fillStyle = !L.tiles[i] ? '#2c3942' : L.block[i] === 2 ? '#c9553a' : L.zone === 1 && L.water[i] && L.water[i] <= 1 + L.tide ? MAP_WATER : MAP_FLOOR[L.kind[i]]; g.beginPath(); const a = mx(x, y), b = my(x, y); g.moveTo(a, b); g.lineTo(a + T, b + T / 2); g.lineTo(a, b + T); g.lineTo(a - T, b + T / 2); g.fill(); }
    }
    const C = this.corner, big = this.mapMode === 2, k = big ? 2.3 : C ? 0.8 : 1.05, w = big ? this.w : C ? C.w : 210, h = big ? this.h : C ? C.h : 140, ox = big ? 0 : this.w - w - (C ? C.right : 14), oy = big ? 0 : C ? C.top : 14, px = mx(G.p.x, G.p.y), py = my(G.p.x, G.p.y);
    ctx.save(); ctx.beginPath(); ctx.rect(ox, oy, w, h); ctx.clip();
    if (!big) { const f = ctx.createRadialGradient(ox + w / 2, oy + h / 2, 10, ox + w / 2, oy + h / 2, w * 0.6); f.addColorStop(0, 'rgba(24,38,46,.86)'); f.addColorStop(1, 'rgba(5,8,11,.9)'); ctx.fillStyle = f; ctx.fillRect(ox, oy, w, h); ctx.strokeStyle = 'rgba(130,190,215,.07)'; ctx.lineWidth = 1; ctx.beginPath(); for (let i = -h; i < w; i += 20) { ctx.moveTo(ox + i, oy); ctx.lineTo(ox + i + h * 2, oy + h); ctx.moveTo(ox + i + h, oy); ctx.lineTo(ox + i - h, oy + h); } ctx.stroke(); }
    ctx.translate(ox + w / 2, oy + h / 2); ctx.scale(k, k); ctx.translate(-px, -py); ctx.globalAlpha = big ? 0.42 : 0.9; ctx.drawImage(L.map, 0, 0); ctx.globalAlpha = 1;
    const dot = (e, c, r) => { ctx.fillStyle = '#05070a'; ctx.beginPath(); ctx.arc(mx(e.x, e.y), my(e.x, e.y), r + 0.9, 0, 7); ctx.fill(); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(mx(e.x, e.y), my(e.x, e.y), r, 0, 7); ctx.fill(); };
    const S = (big ? 17 : 12) / k, key = new Map(), sign = (name, x, y, c, size = 1) => { mapIcon(ctx, name, x, y, S * size, c); if (!key.has(name)) key.set(name, c); }, put = (e, name, c, size) => sign(name, mx(e.x, e.y), my(e.x, e.y), c, size), edge = (e) => { const lx = w / 2 / k - 7, ly = h / 2 / k - 7; return [px + clamp(mx(e.x, e.y) - px, -lx, lx), py + clamp(my(e.x, e.y) - py, -ly, ly)]; };
    if (G.hero.survey === G.run.seed && !L.arena) for (const o of L.objs) if (o.type === 'crack') put(o, 'crack', '#c98bff'); // what Wick marked for you
    for (const o of L.objs) if (L.explored[(o.y | 0) * L.w + (o.x | 0)]) { const c = o.lost ? '#7dffb0' : { down: '#ffcf5a', up: '#7dffb0', lift: '#6fd8ff', portal: beaconHue(o.seat)[1], sealed: '#ff5c4a', breach: '#7dffb0', shrine: o.type === 'shrine' && !o.open && shrineOf(o).color, aidbox: !o.used && MEMOS.boss.color, fusebox: !o.open && MEMOS.volt.color, maskbox: MEMOS.toxin.color, cage: MEMOS.blast.color, hatstand: MEMOS.crush.color, heater: MEMOS.cold.color, relief: o.cool > 0 ? '#4d6a5c' : '#5dffa0', placard: !o.open && '#ff8a7a' }[guise(o, G)]; if (c && o.type === 'lift' && !liftOn(G.run, o)) put(o, 'liftOff', '#ff9a6a'); else if (c) put(o, o.lost ? 'person' : SIGN_OF[guise(o, G)], c); }
    { const T = L.task, o = T?.at; if (o && !T.done) { // what the contract wants is marked from the start, at the map's edge if it is further off
      sign('job', ...edge(o), jobHue(L, o), 1.1 + Math.sin(G.time * 4) * 0.14); } }
    if (G.S.knack?.way) for (const o of L.objs) if (o.type === 'down') sign('down', ...edge(o), '#ffcf5a'); // Horse Sense
    for (const o of L.objs) if (o.type === 'corpse') sign('grave', ...edge(o), '#ffffff', 1.05 + Math.sin(G.time * 4) * 0.1); // your gear is on it, so you can always see where it is, even on a floor you have not explored since
    const eyes = mirrored(L); for (const e of eyes) { ctx.strokeStyle = 'rgba(214,234,246,.55)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(mx(e.x, e.y), my(e.x, e.y), 2.6, 0, 7); ctx.stroke(); }
    for (const m of L.mons) if (m.rival === undefined && !m.hidden && (G.S.knack?.eye || (m.state !== 'sleep' && L.seen[(m.y | 0) * L.w + (m.x | 0)]) || inMirror(L, eyes, m))) { if (m.star) put(m, 'star', GOLD); else if (m.def.boss) put(m, 'boss', '#ff5a3c', 1.25); else if (m.elite === 2 || m.def.unique) put(m, 'elite', '#ffb03c', 0.95); else dot(m, m.elite ? '#7f9dff' : '#ff4a3a', (m.elite ? 1.9 : 1.6) / Math.max(1, k * 0.7)); } // the leader of a pack has horns, the pack wears its blue
    for (const a of G.allies) { if (L.arena && !L.seen[(a.p.y | 0) * L.w + (a.p.x | 0)]) continue; dot(a.p, '#ffffff', 3.4); dot(a.p, a.p.dead ? '#ff3b2a' : CLASSES[a.hero.cls].color, 2.2); }
    for (const q of [G.p, ...G.allies.map((a) => a.p)]) if (q.ping !== undefined) for (const d of [0, 0.5]) { const k = ((G.time - q.ping) * 0.9 + d) % 1; ctx.globalAlpha = 1 - k; ctx.strokeStyle = '#ffcf5a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(mx(q.x, q.y), my(q.x, q.y), 3 + k * 13, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; } // "over here" and "help"
    // You: an arrow the way you face
    { const a = Math.atan2((Math.cos(G.p.face) + Math.sin(G.p.face)) / 2, Math.cos(G.p.face) - Math.sin(G.p.face)); ctx.save(); ctx.translate(px, py); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(5.5, 0); ctx.lineTo(-3.8, 3.6); ctx.lineTo(-2, 0); ctx.lineTo(-3.8, -3.6); ctx.closePath(); ctx.lineWidth = 2; ctx.strokeStyle = '#05070a'; ctx.stroke(); ctx.fillStyle = '#fff'; ctx.shadowColor = '#7fd8ff'; ctx.shadowBlur = 8; ctx.fill(); ctx.restore(); }
    ctx.restore();
    if (big && !L.arena) this.mapKey(key, G);
    if (!big) { this.mapHead(G, ox, oy, w, Boolean(C)); ctx.strokeStyle = 'rgba(120,160,180,.4)'; ctx.lineWidth = 1; ctx.strokeRect(ox + 0.5, oy + 0.5, w - 1, h - 1); }
  }
}
/** What a trap looks like once an Engineer has been at it. */
const DEAD = { color: '#7c8688' };
const FOCUS_NAME = { lift: 'Lift', down: 'Deeper', up: 'Up', chest: 'Supply Chest', crate: 'Crate', barrel: 'Fuel Barrel', sealed: 'Deep Shaft', pump: 'Start the Pump', box: 'Black Box', shrine: 'Shrine', notice: 'Read the Safety Notices', aidbox: 'First Aid', fusebox: 'Turn the Power Off', maskbox: 'Take a Gas Mask', extinguisher: 'Extinguisher', relief: 'Relief Valve', placard: 'Exhibit', crack: 'Cracked Wall' };
const OFFICE_NAME = { pump: 'Start the Generator', box: 'Lost Property' };
