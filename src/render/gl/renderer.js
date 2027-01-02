// The 3D renderer. Draws the same game state as the classic one, with real lights, shadows and materials.
//   1 surfaces  every solid thing writes its colour, normal, roughness and glow
//   2 shadows   the nearest lamps look down and record what they can reach
//   3 light     ambient, moonlight and each lamp are added up, with glow in dusty air
//   4 splats    smoke, fire and plasma as sorted Gaussians, lit by the same lamps
//   5 join      the last few frames are lined up and added together, which gives a finer, steadier picture than is drawn
//   6 finish    bloom, shock waves, tone and sharpening, and up to the size of the screen
import { Renderer } from '../renderer.js';
import { Pace, RUNGS, CALM, bear } from '../pace.js';
import { isoX, isoY, makeCanvas, hintOf } from '../iso.js';
import { clamp, lerp, angleDiff } from '../../core/util.js';
import { jobHue } from '../../game/contract.js';
import { BASES } from '../../data/bases.js';
import { CLASSES } from '../../data/classes.js';
import { GLX, mat, mat as mat0, mul, place, bone, lin, pause } from './core.js';
import { bakeSurfaces, paintSurfaces, painters, TRI } from './bake.js';
import { Assets, KEPT, uploadLevel } from './assets.js';
import { Rig, npc, pet, gearLook } from './rig.js';
import { hero, needs } from './body.js';
import { wetAt } from '../../game/water.js';
import { monster, fallen, known } from './beasts.js';
import { Effects } from './effects.js';
import { Studio } from './studio.js';
import { setPhotographer, setPainter } from '../icons.js';
import { paintSkill } from './skillart.js';
import { buildTown } from '../../game/mapgen.js';
import { spikes, SPIKES } from '../../game/traps.js';
import { wear } from '../../data/scenery.js';
import { NOTICE } from '../../data/senses.js';
import { shrineOf } from '../../data/shrines.js';
import { walking } from '../../game/senses.js';
import { ELECTRIC, TORCH } from '../../data/office.js';
import { span, STICK, guise } from '../../data/seam.js';
import { standing } from '../../game/seam.js';
import { chains, isHewer } from '../../game/hewer.js';
import { needle } from './kettlebeasts.js';
import { brightness, working } from '../../game/office.js';
import { isRock } from '../../game/path.js';
import { ELITE_MODS } from '../../data/monsters.js';
import { RELICS } from '../../data/relics.js';
import { worthCue } from '../../game/hero.js';
import { settings, stashFor } from '../../core/save.js';
import { liftOn, nth } from '../../data/depth.js';
import { power } from '../../game/memos.js';
import { warded } from '../../game/combat.js';
import * as S from './shaders.js';
import { Bounce, airOf } from './bounce.js';
import { Air, mistOf, stirs } from './air.js';
import { Shape, placeOf } from './shape.js';
import { Fights, tumble, thrown } from './fights.js';
import { Figures } from './figures.js';
import { Coat } from './coat.js';
import { Moves } from './moves.js';
import { STONES } from './looks.js';

const U = 45.2548, ZP = 1 / 39.2, NF = 36, STRIDE = NF * 4, WHITE = [1, 1, 1], GILT = [1.5, 1.05, 0.42], ICE = [0.45, 0.8, 1], CHAR = [0.32, 0.24, 0.2];
/** px: pixels drawn per page pixel. out: pixels in the finished picture, built up over several frames. A Retina screen has 2. shadows: lamps that cast them. */
export const QUALITY = {
  ultra: { px: 1.4, out: 2, shadows: 7, taps: 14, atlas: 4096, ao: true, fog: 1, splats: 1.3, tex: 512, bounce: true, name: 'Ultra' },
  high: { px: 1.05, out: 2, shadows: 5, taps: 9, atlas: 3072, ao: true, fog: 1, splats: 1, tex: 512, name: 'High' },
  medium: { px: 0.8, out: 1.6, shadows: 3, taps: 6, atlas: 2048, ao: true, fog: 1, splats: 0.7, tex: 512, name: 'Medium' },
  low: { px: 0.6, out: 1.15, shadows: 1, taps: 4, atlas: 2048, ao: false, fog: 0.8, splats: 0.45, lo: true, tex: 256, name: 'Low' },
};
// Light from things in the world: [colour, reach, height, strength, casts shadows]
const LAMPS = { lamp: ['#ffd0a0', 6.4, 1.72, 13.5, 1], glowsac: ['#ff7a4a', 4, 0.75, 9, 0], console: ['#5cc8ff', 2.8, 0.85, 5, 0], lift: ['#a8dcff', 5.4, 1.75, 12, 1], stash: ['#7de0ff', 2.4, 0.9, 3.5, 0], board: ['#ffd98a', 2.6, 1.35, 5, 0], maptable: ['#6fe0ff', 2.4, 1.0, 5, 0], clockdesk: ['#ffe2a8', 2.6, 1.15, 5, 0], drillrig: ['#ffb347', 2.6, 1.5, 5, 0], stove: ['#ff8a3c', 3, 0.7, 9, 0], bench: ['#9dffc8', 2.4, 1.2, 5, 0], scales: ['#ffd9a0', 2.4, 0.9, 5, 0], fabricator: ['#ff9048', 4.2, 1.0, 11, 0], up: ['#7dffb0', 3.2, 0.9, 6, 0], down: ['#ffb45a', 3.2, 0.7, 6, 0], sealed: ['#ff4c3a', 3.6, 1.5, 9, 0], breach: ['#6dffa4', 4.6, 1.15, 5.5, 0], chest: ['#ffcf5a', 1.9, 0.55, 3, 0], corpse: ['#9fc4ff', 3.4, 0.7, 8, 0], crystal: [null, 4.2, 0.9, 10, 0], bulb: ['#7dffe0', 5.2, 1.0, 10, 1], coral: ['#7dffe0', 2.6, 0.75, 3, 0], vending: ['#ffc79a', 2.6, 0.8, 4.5, 0], stall: ['#ffb060', 3, 0.85, 5, 0], firedrum: ['#ff8436', 5, 0.95, 13, 1], neon: [null, 4.4, 1.05, 9, 0], conduit: ['#5dff8e', 2.6, 0.6, 3.6, 0], lode: ['#8dffb0', 3, 0.75, 5.5, 0], notice: ['#ffe8b8', 2.4, 1.0, 5, 0], aidbox: ['#8dffc0', 2.6, 1.05, 5, 0], fusebox: ['#7ac8ff', 2.2, 0.9, 3.6, 0], maskbox: ['#cfe87a', 2, 0.8, 2.6, 0], mirror: ['#cfe6f4', 1.8, 0.8, 1.2, 0], heater: ['#ff8a3c', 4.4, 0.6, 10, 0], main: ['#5dff8e', 2.8, 0.75, 3.8, 0], boiler: ['#ffa25c', 2.6, 0.6, 4, 0], turbine: ['#8dffd0', 2.4, 0.95, 3, 0], gauge: ['#fff0d0', 2, 0.95, 2.6, 0], relief: ['#7dffb0', 2.6, 1.05, 4.5, 0], placard: ['#fff0d8', 2.4, 1.1, 5, 0] };
const FIXED = { lamp: '#ffd9a0', lift: '#c8ecff', stash: '#7de0ff', down: '#ffb45a', up: '#7dffb0', sealed: '#ff3b30', breach: '#ffffff', chest: '#ffcf5a', corpse: '#ffb347', bulb: '#6affdc', coral: '#7dffe0' };
/** Small or rough things that look the same with a quarter of the triangles. */
const DEBRIS = new Set(['pebbles', 'scrap', 'bolts', 'cable', 'bones', 'egg', 'tendril', 'tuft', 'rock0', 'rock1', 'rock2', 'spine0', 'spine1', 'crystalS', 'glowsac', 'barrel', 'kelp', 'polyp', 'shards', 'link', 'tent', 'frill', 'rod', 'memos', 'cups', 'binder', 'sheet', 'heap0', 'heap1', 'tyres', 'splinters', 'straw', 'mound']);
/** What the furniture in Head Office comes in. */
const DYES = { partition: ['#6f8296', '#6f8296', '#7a7f6c'], cabinet: ['#8f9a90', '#7f8a86', '#98988a'], vending: ['#c0402e', '#2f6fa8', '#c0402e'], sofa: ['#7a4c3c', '#4c6a68', '#8a7238'], timber: ['#ffffff', '#e2d2bc', '#c9bfb2'], stall: ['#a83a2c', '#2f6a72', '#b07a24', '#4a6a3c'], skip: ['#3f6458', '#7a5a2c', '#44586a'] }, dyeOf = (y, s) => { const d = DYES[y]; return d ? lin(d[(s * 97 | 0) % d.length]) : WHITE; };
/** The air under the Lid, floor by floor: cold and green from above, with whatever the signs throw up from the side. It gets redder on the way to the pit. */
const SLUMS = [{ uSky: [0.046, 0.066, 0.076], uSide: [0.062, 0.036, 0.05], uVoid: [0.01, 0.02, 0.02] }, { uSky: [0.052, 0.064, 0.066], uSide: [0.066, 0.042, 0.036], uVoid: [0.014, 0.018, 0.016] }, { uSky: [0.042, 0.066, 0.066], uSide: [0.038, 0.052, 0.046], uVoid: [0.007, 0.02, 0.017] }, { uSky: [0.056, 0.054, 0.052], uSide: [0.072, 0.036, 0.026], uVoid: [0.022, 0.012, 0.007] }];
/** The Deep Seam, floor by floor: lamplight and rock at first, and a green that gets into everything the nearer you are to whatever the pipes go to. */
const SEAM = [{ uSky: [0.052, 0.058, 0.07], uSide: [0.042, 0.036, 0.03], uVoid: [0.012, 0.013, 0.016] }, { uSky: [0.056, 0.056, 0.056], uSide: [0.054, 0.04, 0.026], uVoid: [0.014, 0.012, 0.01] }, { uSky: [0.048, 0.056, 0.058], uSide: [0.036, 0.042, 0.032], uVoid: [0.008, 0.013, 0.011] }, { uSky: [0.046, 0.066, 0.052], uSide: [0.034, 0.058, 0.032], uVoid: [0.006, 0.024, 0.013] }];
/** The Kettle, floor by floor: warm, clean and well lit, and warmer the nearer you are to it. */
const KETTLE = [{ uSky: [0.066, 0.068, 0.058], uSide: [0.056, 0.044, 0.026], uVoid: [0.016, 0.014, 0.01] }, { uSky: [0.066, 0.062, 0.05], uSide: [0.072, 0.044, 0.02], uVoid: [0.022, 0.013, 0.007] }, { uSky: [0.072, 0.076, 0.07], uSide: [0.046, 0.046, 0.038], uVoid: [0.012, 0.014, 0.012] }, { uSky: [0.062, 0.06, 0.05], uSide: [0.066, 0.05, 0.026], uVoid: [0.02, 0.018, 0.01] }];
/** What runs in the green pipes: green, then yellow, then white, the more there is of it. */
const pipeHue = (psi) => { const k = Math.max(0, Math.min(1, psi / 100)), G = [0.1, 1, 0.24], Y = [1, 0.72, 0.12], N = [1, 0.94, 0.8]; return k < 0.55 ? G.map((v, i) => lerp(v, Y[i], Math.max(0, k - 0.2) / 0.35)) : Y.map((v, i) => lerp(v, N[i], (k - 0.55) / 0.45)); };
/** Where daylight gets through the Lid above the town: the middle of each patch on the ground, and half its length and width. */
const GAPS = new Float32Array([15.8, 16.2, 3.6, 1.25, 8.4, 17.6, 2.1, 0.8, 21.6, 12.2, 2.6, 0.7, 20.8, 22.4, 1.7, 1.0, 12.4, 9.2, 1.5, 0.7, 12.6, 24.2, 2.2, 0.6]);
/** The light the strips give, before L.glow. */
const STRIPS = [1.3, 1.45, 1.32];
/** How far each sinks into the water, for its size. Low ones keep their backs and eyes above it. */
const DIP = { nipper: 0.06, bug: 0.05, spitter: 0.09, gulper: 0.085, shellback: 0.085, clutch: 0.04, angler: 0.1, drowned: 0.14, officer: 0.1, foreman: 0.1 };
/** Rock fresh from the roof, paler than what has been walked on. */
const COINS = lin('#ffd98a'), GILDED = lin('#8a5f14'), COIN = lin('#ffc23a'), SPARK = lin('#fff0c0'), CHALK = lin('#e6dac4'), SLAG = lin('#7d5a49'), ORE = lin('#ffc640'), DAWN = lin('#4f4638'), EMBER = lin('#7a3416'), open = (L, x, y) => L.tiles[(y | 0) * L.w + (x | 0)];
const Q90 = -1.5708;
const hash = (v) => { v = Math.sin(v * 127.1) * 43758.5453; return v - Math.floor(v); };

export class GLRenderer extends Renderer {
  constructor(canvas, quality = 'high', known = {}, room, last, made = null) {
    super(canvas); this.known = known; this.full = false; this.phone = last < RUNGS.length - 1; this.calm = !this.phone; // it opens on the town
    this.view = document.createElement('canvas'); this.view.id = 'view'; canvas.before(this.view);
    const x = this.x = new GLX(this.view); this.gl = x.gl; this.is3d = true; this.ready = false; this.progress = 0; this.stage = ''; this.shown = 0; this.tris = 0; this.times = 1; this.hold = null; this.at = 0; this.pace = new Pace(room, last, this.phone); this.script = 0;
    this.lost = false; this.view.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; this.onLost?.(); });
    const P = (v, f, d) => x.program(v, f, d);
    this.p = { floor: P(S.FLOOR_VS, S.FLOOR_FS), wall: P(S.WALL_VS, S.WALL_FS), model: P(S.MODEL_VS, S.MODEL_FS), shLevel: P(S.SHADOW_LEVEL_VS, S.SHADOW_FS), shModel: P(S.SHADOW_MODEL_VS, S.SHADOW_FS), ao: P(TRI, S.AO_FS), base: P(TRI, S.BASE_FS), light: P(S.LIGHT_VS, S.LIGHT_FS), splat: P(S.SPLAT_VS, S.SPLAT_FS), ground: P(S.GROUND_VS, S.GROUND_FS), shell: P(S.MODEL_VS, S.SHELL_FS), down: P(TRI, S.DOWN_FS), up: P(TRI, S.UP_FS), final: P(TRI, S.FINAL_FS), fit: P(TRI, S.FIT_FS), join: P(TRI, S.JOIN_FS), stamp: P(S.STAMP_VS, S.STAMP_FS) };
    this.past = new WeakMap(); this.depths = new WeakMap(); this.sea = false; this.tick = 0; this.shadowP = new Map(); this.assets = new Assets(x, this.phone, made); this.fx = new Effects(); this.inst = new Map(); this.count = 0;
    this.have = (names) => this.assets.have(names); this.rig = new Rig((n, M, t, g, gk, fl, rim, fr) => this.put(n, M, t, g, gk, fl, rim, fr), this.have);
    this.dyn = this.gl.createBuffer(); this.sdyn = this.gl.createBuffer(); this.levels = new Map(); this.smooth = new WeakMap(); this.fxVao = this.quadVao([4, 4, 4, 4]); this.grVao = this.quadVao([4, 4, 4]); this.ltVao = this.quadVao([4, 4]); this.stVao = this.quadVao([4, 4]);
    this.setQuality(quality); this.loading = this.wake().then((studio) => { this.ready = true; this.studio = studio; setPainter((icon, el, extra) => (this.lost ? null : paintSkill(this.studio, icon, el, extra))); setPhotographer((it, rank, w, h) => { if (this.lost) return null; if (+it.base?.slice(-1) > 4 && !this.assets.m[it.base]) return null; /* drawn by hand instead: a picture in the bag is no reason to make the best gear */ const [n, look] = itemModel(it, rank, this.have); return this.studio.icon(n, look, it.chip ? 'chip' : BASES[it.base].type, w, h); }); });
    this.auto = false; this.behind = 0; this.steps = ['low', 'medium', 'high', 'ultra']; this.cap = 2;
  }
  /** Gets everything ready a small piece at a time, so that neither the page nor its loading bar ever freezes. The models are made in the background meanwhile. */
  async wake() {
    const { x } = this, part = { build: 0, paint: 0, models: 0 }, tell = (k, v) => { part[k] = v; this.progress = part.build * 0.25 + part.paint * 0.15 + part.models * 0.6; this.stage = part.build < 1 ? 'Waking the graphics card' : part.paint < 1 ? 'Rusting the walls' : 'Waking the monsters'; };
    const studio = new Studio(this), brushes = painters(x); this.shadowLight(this.Q.taps); this.shadowLight(this.soft(true));
    const paint = async () => {
      await x.settle([...brushes, studio.prog, ...Object.values(this.p), ...this.shadowP.values(), ...(this.bounce?.list || []), ...(this.air?.list || []), ...(this.shape?.list || []), ...(this.fights?.list || []), ...(this.figures?.list || []), ...(this.coat?.list || [])], (k) => tell('build', k)); let ready = brushes;
      while (this.tex !== this.Q.tex) { const size = this.Q.tex, g = paintSurfaces(x, size, ready); let s; while (!(s = g.next()).done) { tell('paint', s.value); await pause(); } this.surf = s.value; this.tex = size; x.cur = null; ready = undefined; }
      tell('paint', 1);
    };
    await Promise.all([paint(), this.assets.load((k) => tell('models', k), Boolean(this.Q.lo || this.Q.plain), this.Q.lo ? null : KEPT)]); return studio;
  }
  /** Makes the best gear of whoever is likely to play next, once everything else is there, so that they come in wearing it. */
  soon(h) { return this.loading.then(() => { if (!this.lost) this.have(needs(h)); }, () => {}); }
  /** Behind the title screen: the town at night, drifting slowly past. */
  idle(dt) {
    if (!this.demo) { const level = buildTown(); level.seen.fill(1); level.explored.fill(1); this.demo = { level, p: { x: 15, y: 15, dead: true, hurt: 0, face: 0, act: null, moving: false }, time: 0, shake: 0, fx: [], pets: [], floats: [], S: { lightRadius: 0 }, hero: { cls: 'marine', equip: {} } }; }
    const G = this.demo, { ctx } = this; G.time += dt; G.p.x = 14.5 + Math.cos(G.time * 0.07) * 3; G.p.y = 14 + Math.sin(G.time * 0.05) * 2.5; this.cam.x = isoX(G.p.x, G.p.y); this.cam.y = isoY(G.p.x, G.p.y) - 18; this.zoom = this.wide; this.push = 1; this.lean.x = this.lean.y = 0; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.lost ||= this.gl.isContextLost(); const E = !this.lost && this.geometry(G.level); if (!E || !this.ready) { super.idle(); if (!this.lost) this.wait(this.ready ? this.levels.get(G.level)?.progress || 0 : this.progress, 0.965); return; } this.scene(G, dt, {}, E, () => 1); this.shown++;
  }
  /** Draws more or fewer pixels, whichever keeps the game at 60 frames a second. In Auto, what is drawn may change as well once there are no pixels left to save, and if not even Low at its smallest can do it, Classic 2D takes over. */
  balance() {
    const now = this.at || performance.now(), ms = now - (this.lastAt || now); this.lastAt = now; if (this.hold || this.full || !ms) return; let d = this.pace.frame(ms, this.script); const i = this.steps.indexOf(this.quality); if (d > 0 && this.auto && i === 3 && this.pace.rung > 2) d = 'worse'; /* High at full size looks better than a blurred Ultra */ if (d === 'worse' && this.phone && bear(i < 1, this.pace.avg)) return;
    if (d === 'worse') { if (this.auto && i > 0) { this.cap = i - 1; this.setQuality(this.steps[i - 1]); this.onDown?.(this.quality); } else if (this.auto && ++this.behind > 1) { this.behind = 0; this.onDown?.('classic'); } } else if (d === 'better') { if (this.auto && i < this.cap) this.setQuality(this.steps[i + 1]); } else if (d) this.targets(); else if (this.pace.calm > 1000) this.behind = 0; if (!d && this.pace.calm > 3000 && this.pace.trial < 1200 && this.kept !== this.pace.rung) { this.kept = this.pace.rung; this.onSettled?.(this.sizeKey(), this.kept); }
  }
  /** A new floor, or a fight that has just ended, is a good moment to try for full detail again. */
  eased(G) { const L = G.level, p = G.p, calm = Boolean(L.town) && !this.phone; if (calm !== this.calm) { this.calm = calm; this.sizeUp(); this.targets(); if (calm && this.kept >= 0) { this.lastPlace = L; this.crowd = 0; } } const foes = L.mons.reduce((n, m) => n + (m.life > 0 && m.state !== 'sleep' && Math.hypot(m.x - p.x, m.y - p.y) < 12), 0); if (L !== this.lastPlace || (foes < 2 && this.crowd > 5)) this.pace.fresh(); if (L !== this.lastPlace || foes < 2) this.crowd = 0; this.crowd = Math.max(this.crowd || 0, foes); this.lastPlace = L; }

  /** What a remembered size belongs to: this window, on this screen, at this quality. */
  sizeKey() { return `${this.w}x${this.h}@${this.dpr} ${this.quality}${this.calm ? ' town' : ''}`; }

  /** Buffer of small per-copy records, drawn as squares. */
  quadVao(sizes) { const { gl } = this, vao = gl.createVertexArray(), buf = gl.createBuffer(), st = sizes.reduce((a, b) => a + b, 0) * 4; gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); let o = 0; sizes.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, st, o); gl.vertexAttribDivisor(i, 1); o += n * 4; }); gl.bindVertexArray(null); return { vao, buf, st }; }
  quads(q, data, n) { const { gl } = this; if (!n) return; gl.bindVertexArray(q.vao); gl.bindBuffer(gl.ARRAY_BUFFER, q.buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW, 0, (n * q.st) / 4); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); }

  setQuality(q) {
    this.quality = q; const Q = this.Q = this.phone ? { ...QUALITY[q], tex: 256, plain: q === 'medium' } : QUALITY[q], { x, gl } = this; this.assets.bare = Boolean(Q.lo); if (this.surf && this.tex !== Q.tex) { gl.deleteTexture(this.surf.alb.tex); gl.deleteTexture(this.surf.nrm.tex); gl.deleteTexture(this.surf.noise.tex); this.surf = bakeSurfaces(x, Q.tex); this.tex = Q.tex; x.cur = null; }
    if (this.atlas) x.free(this.atlas); this.atlas = x.target(Q.atlas, Q.atlas, [], { depth: 'd24', compare: true }); this.fx.amount = Q.splats; if (Q.plain) this.assets.finish([...KEPT]); else if (!Q.lo) this.assets.finish(); if (!Q.bounce) { this.bounce?.free(); this.air?.free(); this.shape?.free(); this.fights?.free(); this.figures?.free(); this.coat?.free(); this.bounce = this.air = this.shape = this.fights = this.figures = this.coat = null; } else if (x.thin === 'r11') { this.bounce ||= new Bounce(x); this.air ||= new Air(x); this.shape ||= new Shape(x); this.fights ||= new Fights(x, this.grVao); this.figures ||= new Figures(x); this.coat ||= new Coat(x); this.assets.tiny(STONES); } this.sized = ''; this.resize();
  }
  resize() { super.resize(); this.wide *= 1.3; this.zoom *= 1.3; if (!this.Q) return; this.sizeUp(); this.targets(); }
  /** The small camera moves of Ultra. They slide and enlarge the finished picture, on top of the mouse wheel. */
  move(G, dt) { const M = this.moves ||= new Moves(), { lean } = this; if (!this.coat || !this.near) { if (M.level) M.reset(null); lean.x = lean.y = 0; return; } M.step(G, dt, this.w / 2 / this.zoom, this.h / 2 / this.zoom, this.moving !== false); this.push *= M.push; lean.x = M.x; lean.y = M.y; }
  /** Follows the mouse wheel. While it turns the finished picture is enlarged, and once it stops the mine is drawn sharply at the new size. */
  follow(dt, L) {
    const n = this.near; if (!n) return; if (L !== this.nearL) { this.nearL = L; n.settle(); } const was = this.wide * n.close; n.step(dt); this.push = n.push; const k = (this.wide * n.close) / this.zoom; if (Math.abs(k - 1) < 1e-6) return; this.zoom = this.wide * n.close;
    const { J, eye } = this, i = this.tick & 1; this.cast = true; if (!this.keep || !eye || Math.abs(was / this.zoom - 1 / k) > 1e-6) { this.keep = false; return; }
    this.x.scale(J[i], J[1 - i], k); J.reverse(); this.bounce?.recast(k); eye[2] = (U * this.zoom * 2) / this.w; eye[3] = (U * this.zoom * 2) / this.h; // what has been built up so far comes along, so nobody sees it change
  }
  /** Another window, quality or kind of place: the pace starts again, from the step that suited it before if there is one. */
  sizeUp() { const key = this.sizeKey(), M = (this.w * this.h) / 1e6; if (this.sized === key) return; this.sized = key; this.pace.start(M * Math.min(this.dpr, this.Q.px) ** 2, M * Math.min(this.dpr, this.Q.out) ** 2, this.known?.[key], this.calm ? CALM : RUNGS); this.kept = this.known?.[key]; }
  /** The pictures to draw into, at the size the pace asks for. hold: a size that must not change, for the benchmark. full: the player wants every pixel. */
  targets() {
    const { x, gl } = this, Q = this.Q, [a, b] = this.hold || (this.full ? RUNGS[0] : this.pace.size), s = Math.min(this.dpr, Q.px) * a, w = Math.max(320, Math.round(this.w * s)), h = Math.max(200, Math.round(this.h * s)), so = Math.min(this.dpr, Q.out) * b, W = Math.max(w, Math.round(this.w * so)), H = Math.max(h, Math.round(this.h * so));
    if (!this.J || this.J[0].w !== W || this.J[0].h !== H) {
      const old = this.J, was = this.keep && old[this.tick & 1]; this.J = [0, 1].map(() => x.target(W, H, ['rgba16f']));
      if (was) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, was.fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.J[this.tick & 1].fbo); gl.blitFramebuffer(0, 0, was.w, was.h, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.LINEAR); } else this.keep = false; // what has been built up so far moves over, so a change of size does not show
      old?.forEach((t) => x.free(t));
    }
    const all = Math.min(this.dpr, Q.out), vw = Math.round(this.w * all), vh = Math.round(this.h * all), small = W < vw || H < vh; if (this.view.width !== vw || this.view.height !== vh) { this.view.width = vw; this.view.height = vh; } // the canvas is always as big as the screen: the browser would only smear a small one
    if (this.F && (!small || this.F.w !== W || this.F.h !== H)) { x.free(this.F); this.F = null; } if (small) this.F ||= x.target(W, H, ['rgba8']);
    if (this.T && this.T.w === w && this.T.h === h) return; if (this.T) for (const t of [this.T.g, this.T.ao, this.T.hdr, ...this.T.bloom]) x.free(t);
    const g = x.target(w, h, ['rgba8', 'rgba16f', 'rgba8', 'rg16f'], { depth: 'd24', nearest: true }), bloom = []; for (let i = 0, a = w >> 1, b = h >> 1; i < 6 && b > 6; i++, a >>= 1, b >>= 1) bloom.push(x.target(a, b, [x.thin]));
    this.T = { w, h, g, ao: x.target(w >> 1, h >> 1, ['r8']), hdr: x.target(w, h, ['rgba16f']), bloom };
  }

  // ---------- gathering what to draw ----------
  /** Everything placed next belongs to o, so each part can be matched with where it was a frame ago. Nothing means it does not move. */
  own(o) {
    if (!o) { this.who = null; this.rig.fig = 0; return; } let h = this.past.get(o); if (!h) this.past.set(o, h = { t: -9, now: [], was: [], n: 0, ok: false });
    if (h.t !== this.tick) { const a = h.now; h.now = h.was; h.was = a; h.ok = h.t === this.tick - 1; h.t = this.tick; h.n = 0; } this.who = h; h.slide = o === this.hero ? this.slide : null;
  }
  /** On Ultra, whoever is drawn next has a place in the table of figures.js, until own() ends it. depth: how deep they stand in water. */
  dress(o, kind, depth = 0, moving = false, size = 1) { this.rig.fig = this.folk ? this.folk.add(o, kind, depth, moving, size) : 0; }
  /** A name that ends in ~ is for something tiny: it gets the simplest model there is, and is too small to throw a shadow. */
  put(name, M, tint = WHITE, glow = WHITE, gk = 1, flash = 0, rim = null, frost = 0) {
    if (this.who?.slide) { M = M.slice(); M[3] += this.who.slide[0]; M[7] += this.who.slide[1]; }
    let l = this.inst.get(name); if (!l) this.inst.set(name, l = { n: 0, a: new Float32Array(NF * 16) }); if ((l.n + 1) * NF > l.a.length) { const a = new Float32Array(l.a.length * 2); a.set(l.a); l.a = a; }
    const a = l.a, i = l.n++ * NF, h = this.who; for (let k = 0; k < 12; k++) a[i + k] = a[i + 24 + k] = M[k]; if (h) { const j = h.n; h.n += 12; if (h.ok && h.was.length >= j + 12) for (let k = 0; k < 12; k++) a[i + 24 + k] = h.was[j + k]; for (let k = 0; k < 12; k++) h.now[j + k] = M[k]; } a[i + 12] = tint[0]; a[i + 13] = tint[1]; a[i + 14] = tint[2]; a[i + 15] = flash; if (rim) { a[i + 16] = rim[0]; a[i + 17] = rim[1]; a[i + 18] = rim[2]; } else a[i + 16] = a[i + 17] = a[i + 18] = 0; a[i + 19] = frost; if (frost >= 8) l.fig = true; a[i + 20] = glow[0]; a[i + 21] = glow[1]; a[i + 22] = glow[2]; a[i + 23] = gk;
  }
  /** Whether a level gets walls and floors with a real shape: on Ultra, and only down the mine. The town has the least time to spare. */
  shapely(L) { return Boolean(this.Q.bounce && this.air && !L.town && !L.arena); }
  /** The level's geometry. Built in the background, so the first call for a level returns nothing. here: this is the floor being drawn, so it stays at the front of the cache. */
  geometry(L, here = true) {
    const fine = this.shapely(L); let e = this.levels.get(L); if (e) { if (e.ready && e.fine !== fine && !e.again) { e.again = true; this.assets.level({ ...e.plan, fine }).then((r) => { if (this.levels.get(L) !== e) return; const n = uploadLevel(this.x, r); e.free(); Object.assign(e, { floor: n.floor, wall: n.wall, top: n.top, fine, again: false }); }).catch((err) => { console.error(err); }); } // another setting: the old shape stays up until the new one is made
      if (here && this.lastL !== L) { this.levels.delete(L); this.levels.set(L, e); this.lastL = L; } return e.ready ? e : null; }
    // Hidden rooms are built open, with a boulder in the doorway, so nothing has to be rebuilt when the wall comes down
    const open = { ...L, tiles: L.tiles.slice(), view: null }; for (const o of L.objs) if (o.type === 'crack') open.tiles[(o.y | 0) * L.w + (o.x | 0)] = 1; this.prepare(open); const V = open.view;
    if (!L.view) this.prepare(L); e = { ready: false, progress: 0, stains: new WeakSet() }; this.levels.set(L, e); e.fine = fine; if (here) this.lastL = L; if (fine && this.surf && this.shape.ready) this.shape.set(placeOf(L), this.surf); // now, while there is nothing to see yet
    this.assets.level(e.plan = { fine, w: L.w, h: L.h, tiles: open.tiles, kind: L.kind, wall: V.wall, look: V.look, rail: V.rail, town: Boolean(L.town), zone: L.zone, slum: Boolean(L.slum), seed: (L.floor || 0) * 3 + 1, no: L.town || L.arena ? 0 : L.floor || 0, objs: L.objs.map((o) => [o.x, o.y]) }, (p) => { if (this.levels.get(L) === e && !e.ready) e.progress = Math.min(0.92, p * 0.92); }).then((r) => {
      if (this.levels.get(L) !== e) return; e.progress = 0.96; Object.assign(e, uploadLevel(this.x, r)); const { x, gl } = this, px = Math.min(2048, L.w * (this.phone ? 16 : 32)); e.blood = x.target(px, Math.round((px * L.h) / L.w), ['rgba8']); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      e.vis = x.texture(L.w, L.h, 'r8'); e.visData = new Uint8Array(L.w * L.h); e.water = x.texture(L.w, L.h, 'rg8'); e.waterData = new Uint8Array(L.w * L.h * 2); e.sea = Boolean(L.water?.some((v) => v)); e.strips = x.texture(L.w, L.h, 'r8'); e.drips = e.extras.filter((d) => d.drip).map((d) => d.drip); e.lights.forEach((l) => { l.rgb = lin(l.c); }); e.stat = new Set(); e.progress = 1; e.ready = true;
      e.decor = e.extras.filter((d) => d.m).map((d) => ({ ...d, M: d.pitch ? mul(place(...d.p, 0, d.yaw), place(0, 0, 0, d.pitch, 0, 0, d.s)) : mat(d.yaw, ...d.p, d.s), glow: lin(d.glow) })); e.smoke = e.extras.filter((d) => d.smoke).map((d) => d.smoke);
    }).catch((err) => { console.error(err); e.failed = true; this.onLost?.(); });
    for (const [k, v] of this.levels) if (k !== L && k !== this.lastL && this.levels.size > (this.phone ? 3 : 4)) { // a phone keeps town, this floor and the one before, so going back up does not rebuild
      if (v.ready) { v.free(); this.x.free(v.blood); this.gl.deleteTexture(v.vis.tex); this.gl.deleteTexture(v.water.tex); this.gl.deleteTexture(v.strips.tex); } this.levels.delete(k); }
    return null;
  }
  /** Starts the mesh of a floor the player is about to enter, without treating it as the floor underfoot. */
  warm(L) { if (L && !this.lost) this.geometry(L, false); }

  props(G, E, seen, near) {
    const L = G.level, t = G.time, cut = L.fuse > 0 || L.surge > 0; let pw = 1; const put = (n, M, tint, glow, gk = 1) => this.put(n, M, tint, glow, gk * pw); // pw: what is left of the power, for whatever runs on it
    for (const o of L.objs) {
      if (!near(o, 3) || !L.explored[(o.y | 0) * L.w + (o.x | 0)]) continue; const s = o.seed ?? hash(o.x * 3 + o.y), lit = seen(o), y = guise(o, G), since = t - (o.hitT ?? -9), X = o.x + (since < 0.2 ? Math.sin(since * 70) * 0.03 * (1 - since * 5) : 0), K = 0.84 + 0.16 * wear(o); pw = cut && ELECTRIC.has(y) ? power(L, o.x, o.y) : 1; if (cut && (y === 'up' || y === 'down')) pw = Math.max(pw, 0.22); // the ways out keep a little light of their own. Worn scenery shrinks a little and shakes when hit
      if (y === 'rubble') { if (o._stood && this.fx.fights) o._fell ??= t; o._stood = false; this.rubble(o, s, t - (o._fell ?? -9)); continue; } o._stood = lit; o._fell = undefined;
      if (y === 'pump' || y === 'box' || y === 'haul') {
        this.job(L, o, t); if (!lit) continue; const small = y === 'box', busy = o === L.task?.at && L.task.on && !L.task.hold;
        this.lamp(o.x + 0.25, o.y + 0.25, small ? 0.5 : 0.95, small ? 1.8 : 3.4, lin(jobHue(L, o)), (small ? 3 : 6) * (busy ? 1 : 0.7 + Math.sin(t * 4) * 0.3), small ? 0 : 0.6); continue;
      }
      if (y === 'shrine') { this.shrine(o, t, s, lit); continue; } if (y === 'barrier' || y === 'cage') { this.fence(o); continue; }
      if (y === 'breach' && lit) this.fx.every(o, 5, this.dt, () => this.fx.part({ x: o.x + (Math.random() - 0.5) * 0.5, y: o.y + (Math.random() - 0.5) * 0.5, z: 0.1, vx: 0.05, vy: -0.03, vz: 0.62, drag: 0.25, r0: 0.14, r1: 0.62, life: 2.6, c: [0.3, 0.55, 0.4], a: 0.085, lit: 1, noise: 0.55 })); // warm air
      if (y === 'crack' && lit) this.lamp(o.x, o.y, 0.75, 1.9, [1, 0.66, 0.3], 1.5 + Math.sin(t * 1.7 + s * 9) * 0.3, 0.25); // a little light leaks through from the room behind
      if (y === 'npc') { this.fx.shape(8, o.x, o.y, 0.03, 0.6, WHITE, 1); this.own(o); this.dress(o, 'folk'); npc(this.rig, o, t); this.own(); } else if (y === 'crate') put(`crate${(s * 3) | 0}`, mat((s - 0.5) * 0.5, o.x, o.y, 0, 0.98)); else if (y === 'rock') put(`rock${(s * 3) | 0}`, mat(s * 40, X, o.y, 0, (0.95 + hash(s) * 0.3) * K)); else if (y === 'barrel') put('barrel', mat(s * 9, o.x, o.y, 0, 1)); else if (y === 'spine') put(`spine${s > 0.5 ? 1 : 0}`, mat(s * 40, X, o.y, 0, K)); else if (y === 'crystal') put('crystal', mat(s * 40, X, o.y, 0, 1.05 * K), lin(o.hue).map((v) => v * 0.6 + 0.12), lin(o.hue), 0.85 + Math.sin(t * 1.7 + s * 9) * 0.15); else if (y === 'glowsac') { const M = mat(s * 40, o.x, o.y, 0, 1 + Math.sin(t * 2 + s * 9) * 0.02); put('glowsac', M, lin('#e08a6a'), lin('#ff7a4a'), 1.5 + Math.sin(t * 2 + s * 9) * 0.35); } else if (y === 'chest') { put('chestBox', mat(0, o.x, o.y, 0, o.rich ? 1.18 : 1), o.rich ? GILT : WHITE, WHITE, o.open ? 0 : 1); o._lid = lerp(o._lid ?? (o.open ? 1 : 0), o.open ? 1 : 0, 0.14); this.own(o); put('chestLid', mul(mat(0, o.x, o.y, 0, o.rich ? 1.18 : 1), place(-0.21, 0, 0.285, -1.85 * o._lid)), o.rich ? GILT : WHITE, lin(FIXED.chest), o.open ? 0.1 : 1); this.own(); } else if (y === 'lift') { this.elevator(G, o, t, pw, lit); continue; } else if (y === 'fabricator') put('fabricator', mat(0, o.x, o.y, 0, 1), lin('#d6a028')); else if (y === 'corpse') put('corpse', mat(0.6, o.x, o.y, 0, 1.06), lin('#7d95ad'), lin(FIXED.corpse), 0.4); else if (y === 'portal') continue; else if (y === 'strip') this.strip(L, o, s, lit); else if (y === 'shutter') this.shutter(o); else if (y === 'desk') put(s > 0.5 ? 'desk1' : 'desk0', mat(o.dir ? -1.5708 : 0, X, o.y, 0, K)); else if (y === 'stall') put(`stall${(s * 3) | 0}`, mat(o.dir ? -1.5708 : 0, X, o.y, 0, 1.08 * K), dyeOf(y, s)); else if (y === 'heap') put(`heap${(s * 2) | 0}`, mat(s * 40, X, o.y, 0, (1.05 + hash(s) * 0.25) * K)); else if (y === 'tyres') put('tyres', mat(s * 40, X, o.y, 0, K)); else if (y === 'timber') { const up = o.setT === undefined ? 1 : Math.min(1, (t - o.setT) / 0.35); put('timber', mat((o.dir ? -1.5708 : 0) + (s - 0.5) * 0.3, X, o.y, (up - 1) * 1.1, 1), dyeOf(y, s)); } else if (y === 'manger') { put('manger', mat((o.dir ? -1.5708 : 0), X, o.y, 0, 1.02 * K)); put('straw', mat(s * 40, o.x + (o.dir ? 0.55 : 0.1), o.y + (o.dir ? 0.1 : 0.55), 0, 1.7)); put('straw', mat(s * 70, o.x + (o.dir ? 0.95 : -0.5), o.y + (o.dir ? -0.4 : 0.9), 0, 1.35)); } else if (y === 'neon') { const c = lin(o.hue), a = s > 0.86 && hash(Math.floor(t * 12) + s * 50) > 0.72 ? 0.25 : 1; put(`neon${(s * 2) | 0}`, mat(0.7854 + (s - 0.5) * 0.7, X, o.y, 0, 1.05 * K), c, c, a); } else if (y === 'notice') put('notice', o.dir === undefined ? mat(0.7854, o.x, o.y, 0, 1.05) : mat(o.dir ? 0 : 1.5708, o.x, o.y, 0, 0.9)); else if (y === 'extinguisher') put('extinguisher', mat(s * 40, X, o.y, 0, 1.05)); else if (y === 'hatstand') put('hatstand', mat(0.7854, o.x, o.y, 0, 1)); else if (y === 'board') { put('board', mat(0.7854, o.x, o.y, 0, 1.12)); if (G.hero.star) { this.own(o); put('award', mat(t * 1.3, o.x, o.y, 1.66 + Math.sin(t * 2) * 0.03, 1.25)); this.own(); } } else if (y === 'aidbox' && o.used) put(y, mat(o.dir ? Q90 : 0, o.x, o.y, 0, 1), [0.42, 0.44, 0.44], WHITE, 0); else if (y === 'placard' && o.open) put(y, mat(0, X, o.y, 0, 1), [0.5, 0.95, 0.66]); else if (y === 'dummy') put(y, mat(o.turn ?? 0.7854, X, o.y, 0, K)); else if (this.assets.m[y]) put(y, mat(y === 'cart' ? (s > 0.5 ? 0 : 1.57) + (s - 0.5) * 0.3 : y === 'crack' && o.dir ? 1.57 : o.dir ? -1.5708 : o.turn || 0, X, o.y, 0, K), dyeOf(y, s), FIXED[y] ? lin(FIXED[y]) : WHITE, y === 'down' || y === 'up' ? 1 + Math.sin(t * 3) * 0.4 : y === 'breach' ? 1 + Math.sin(t * 1.3) * 0.25 : 1);
      if (y === 'gauge' || y === 'relief' || y === 'furnace') this.steamworks(L, o, y, t, s, lit, K);
      const l = LAMPS[y]; if (l && lit && !o.open && !o.used && (y !== 'stall' || ((o.x | 0) + (o.y | 0)) % 2)) { if (y === 'firedrum') this.fx.drum(o, t, this.dt); const fl = y === 'firedrum' ? 1 + Math.sin(t * 9 + s * 30) * 0.08 + Math.sin(t * 23 + s * 70) * 0.06 : y === 'neon' && s > 0.86 && hash(Math.floor(t * 12) + s * 50) > 0.72 ? 0.3 : y === 'lamp' ? 1 + Math.sin(t * 11 + o.x * 5) * 0.02 + (hash(Math.floor(t * 14) + o.x) > 0.985 ? -0.35 : 0) : 1, off = y === 'lamp' ? 0.12 : 0.25; this.lamp(o.x + off, o.y + off, l[2], l[1], y === 'lamp' && L.zone === 1 ? [0.62, 0.72, 0.58] : y === 'lamp' && L.slum ? [1, 0.55, 0.24] : y === 'main' && L.psi >= 0 ? pipeHue(L.psi) : lin(l[0] || o.hue), l[3] * fl * pw * (y === 'lamp' && L.slum ? 0.62 : 1), 1, l[4]); }
    }
    for (const d of E.decor) if (E.visData[clamp(d.p[1] | 0, 0, L.h - 1) * L.w + clamp(d.p[0] | 0, 0, L.w - 1)] > 5 && near({ x: d.p[0], y: d.p[1] }, 0)) this.put(d.m, d.M, d.glow, d.glow, d.m === 'egg' ? 1.2 + Math.sin(t * 2.4 + d.p[0]) * 0.5 : 1);
    for (const l of E.lights) if (near({ x: l.p[0], y: l.p[1] }, 2)) { const i = clamp(l.p[1] | 0, 0, L.h - 1) * L.w + clamp(l.p[0] | 0, 0, L.w - 1); const v = E.visData[i] / 255; if (v > 0.05 && (!l.blink || Math.sin(t * 3) > 0)) this.lamp(...l.p, l.r * 1.25, l.main && L.psi >= 0 ? pipeHue(L.psi) : l.rgb, l.i * 1.7 * v * (cut && !l.main ? power(L, l.p[0], l.p[1]) : 1), 0.6); }
    for (const [i, d] of E.drips.entries()) if (near({ x: d[0], y: d[1] }, 0)) this.fx.every(`dr${i}`, 1.2, this.dt, () => this.fx.drip(d[0], d[1], d[2]));
    for (const [i, s] of E.smoke.entries()) if (near({ x: s[0], y: s[1] }, 3) && E.visData[clamp(s[1] | 0, 0, L.h - 1) * L.w + clamp(s[0] | 0, 0, L.w - 1)] > 40) this.fx.every(`ch${i}`, 4, this.dt, () => this.fx.part({ x: s[0], y: s[1], z: s[2], vx: 0.14, vy: -0.05, vz: 0.5, drag: 0.2, r0: 0.09, r1: 0.55, life: 3.6, c: L.slum && !L.town ? [0.34, 0.36, 0.35] : [0.13, 0.12, 0.125], a: L.slum && !L.town ? 0.13 : 0.42, lit: 1, noise: 0.55 }));
  }
  /** The lift. Until somebody switches it on there is only the plate in the floor, with a red light on its box. Then the mast comes up, the walls stack themselves around it, and the lamps catch. o._up: how far along it is, in seconds. */
  elevator(G, o, t, pw, lit) {
    const on = liftOn(G.run, o), END = 2.2, u = o._up = on ? Math.min(END, (o._up ?? END) + this.dt) : 0, out = (a, d) => { const k = clamp((u - a) / d, 0, 1), q = k - 1; return k <= 0 ? 0 : 1 + q * q * (2.4 * q + 1.4); }, M = mat(0, o.x, o.y, 0, 1), steel = lin('#8a97a3'), cold = lin(FIXED.lift), lamp = (!on || u < 1.35 ? 0 : u < 1.42 ? 1.3 : u < 1.52 ? 0.15 : u < 1.58 ? 0.9 : u < 1.7 ? 0.25 : 1) * pw, wait = 0.55 + 0.45 * Math.sin(t * 3.2);
    this.put('lift', M, on ? steel : steel.map((v) => v * 0.6), on ? lin('#7dffc0') : lin('#ff4a2a'), on ? 1.1 * pw : 0.5 + wait * 1.4 * pw); if (!on) { if (lit) this.lamp(o.x + 0.75, o.y + 0.75, 0.8, 2.6, lin('#ff5a34'), (1.2 + wait * 3) * pw, 0.5); return; }
    const m = out(0, 0.62); this.put('liftMast', mat(0, o.x, o.y, (m - 1) * 2.05, 1), steel, cold, lamp * 1.2);
    for (let i = 0; i < 4; i++) { const at = 0.55 + i * 0.16, k = out(at, 0.2); if (k <= 0) continue; const z = 0.1 + i * 0.335 - (1 - k) * 0.4; this.put('liftWall', mat(0, o.x, o.y - 0.62, z, 1), steel); this.put('liftWall', mat(-1.5708, o.x - 0.62, o.y, z, 1), steel); if (lit && u < END && u > at + 0.08 && !(o._row > i)) { o._row = i + 1; for (let n = 0; n < 10; n++) { const f = (Math.random() - 0.5) * 1.1, b = n & 1; this.fx.part({ x: o.x + (b ? -0.6 : f), y: o.y + (b ? f : -0.6), z: z + 0.1, vx: 0.4 + Math.random() * 1.2 * (b ? 1 : 0.3), vy: 0.4 + Math.random() * 1.2 * (b ? 0.3 : 1), vz: 0.6 + Math.random(), g: 6, r0: 0.012, life: 0.5, c: [1, 0.72, 0.3], a: 2, streak: 0.02 }); } } }
    if (lit && u < 0.6) this.fx.every(o, 30, this.dt, () => this.fx.part({ x: o.x + (Math.random() - 0.5) * 1.5, y: o.y + (Math.random() - 0.5) * 1.5, z: 0.12, vx: (Math.random() - 0.5) * 0.7, vy: (Math.random() - 0.5) * 0.7, vz: 0.35, drag: 1, r0: 0.08, r1: 0.34, life: 0.9, c: [0.3, 0.28, 0.25], a: 0.3, lit: 1, noise: 0.5 }));
    const l = LAMPS.lift; if (lit && lamp > 0.01) this.lamp(o.x + 0.25, o.y + 0.25, l[2], l[1], lin(l[0]), l[3] * lamp, 1, l[4]);
  }
  /** What moves on the Kettle's fittings: the needle of a gauge, the wheel of a valve while it is being turned, and whatever is going on in a furnace. */
  steamworks(L, o, y, t, s, lit, K) {
    if (y === 'gauge') { const q = o._psi = lerp(o._psi ?? L.psi, Math.max(0, L.psi), Math.min(1, this.dt * 3)); this.put('gaugeNeedle', mul(mat(o.dir ? -1.5708 : 0, o.x, o.y, 0, K), place(0, 0.062, 0.84, needle(q + Math.sin(t * 9 + s * 40) * (0.4 + q * 0.02)), 0, 0))); return; }
    if (y === 'relief') { o._spin = (o._spin || 0) + (o.jet > 0 ? this.dt * 9 : 0); this.put('reliefWheel', mul(mat(o.dir ? -1.5708 : 0, o.x, o.y, 0, 1), place(0, 0.27, 0.72, o._spin, 0, 0)), o.cool > 0 ? [1.5, 0.55, 0.3] : WHITE); return; }
    if (!lit) return; const f = 1 + Math.sin(t * 9 + s * 30) * 0.07 + Math.sin(t * 23 + s * 70) * 0.06; this.lamp(o.x, o.y + 0.75, 0.55, 5.4, lin('#ff8436'), 14 * f, 1, 1);
    for (let i = 0; i < 4; i++) this.fx.splat(o.x - 0.15 + i * 0.1, o.y + 0.41, 0.4 + Math.sin(t * 11 + i * 2.1) * 0.03, 0.085, i % 2 ? [1, 0.55, 0.16] : [1, 0.26, 0.04], 1.2, { az: 0.09, noise: 0.5, seed: (t * 1.8 + i * 0.27) % 1 });
    this.fx.every(o, 9, this.dt, () => this.fx.part({ x: o.x + (Math.random() - 0.5) * 0.4, y: o.y + 0.45, z: 0.4, vx: (Math.random() - 0.5) * 0.5, vy: 0.2 + Math.random() * 0.6, vz: 0.4 + Math.random() * 0.9, r0: 0.012, life: 0.6 + Math.random() * 0.9, c: [1, 0.44, 0.1], a: 2.2, wob: 1 }));
  }
  /** What shows through the grating: a green a long way down, then fire, and white when it is on its way up. */
  under(L, t) {
    if (!(L.psi >= 0)) return [0, 0, 0]; const k = L.psi / 100, blow = L.steam > 0 ? 1 : 0, warn = L.whistle > 0 ? 0.55 + 0.45 * Math.sin(t * 11) : 0, e = 0.92 + 0.08 * Math.sin(t * 1.7);
    return blow ? [0.62, 0.6, 0.52] : [(0.012 + 0.34 * k * k + warn * 0.7) * e, (0.055 + 0.05 * k + warn * 0.2) * e, (0.028 + 0.008 * k) * e];
  }
  /** Barriers across a doorway, and the cage round the barrels: as many lengths as they need. */
  fence(o) {
    const Q = -1.5708; if (o.type === 'barrier') { const [dx, dy] = o.dir ? [0, 1] : [1, 0], a = o.dir ? 1.5708 : 0, x = o.x - (dx * o.w) / 2, y = o.y - (dy * o.w) / 2; for (let i = 0; i <= o.w; i++) { const k = i === 0 ? 0.12 : i === o.w ? o.w - 0.12 : i; this.put('queuePost', mat(0, x + dx * k, y + dy * k, 0, 1)); if (i < o.w) this.put('queueBelt', mat(a, x + dx * i, y + dy * i, 0, 1)); } return; }
    const x = o.x - o.w / 2, y = o.y - o.h / 2; for (let i = 0; i < o.w; i++) { this.put('cageSide', mat(0, x + i, y, 0, 1)); this.put('cageSide', mat(0, x + i, y + o.h, 0, 1)); } for (let i = 0; i < o.h; i++) { this.put('cageSide', mat(1.5708, x, y + i, 0, 1)); this.put('cageSide', mat(1.5708, x + o.w, y + i, 0, 1)); } this.put('cageSign', mat(0, o.x, y + o.h + 0.03, 0, 1)); this.put('cageSign', mat(Q, x + o.w + 0.03, o.y, 0, 1));
  }
  /** The gem turns in the stone until somebody touches it. Then it goes out, and so do the candles. */
  shrine(o, t, s, lit) {
    const c = lin(shrineOf(o).color), on = o.open ? 0 : 1, k = o._on = lerp(o._on ?? on, on, Math.min(1, this.dt * 2)); this.put('shrine', mat(0.785, o.x, o.y, 0, 1.1));
    this.put('shrineGem', mat(t * 0.9 * k + s * 9, o.x, o.y, 0.8 + Math.sin(t * 1.4) * 0.03 * k, 1.15), k > 0.05 ? c.map((v) => 0.1 + v * 0.7) : [0.12, 0.13, 0.14], c, 0.04 + k * (1.7 + Math.sin(t * 2.2) * 0.3)); if (!lit || k < 0.05) return;
    this.lamp(o.x + 0.35, o.y + 0.35, 0.95, 4.2, c, 8 * k * (1 + Math.sin(t * 2.2) * 0.12), 0.8); this.fx.shape(8, o.x, o.y, 0.03, 0.75, WHITE, 1);
    for (const [i, a, h] of [[0, 1.285, 0.31], [1, 1.935, 0.38], [2, 0.335, 0.35], [3, -0.415, 0.28], [4, 3.185, 0.33], [5, -1.715, 0.37]]) this.fx.splat(o.x + Math.cos(a) * 0.363, o.y + Math.sin(a) * 0.363, h * 1.1 + 0.03, 0.05 * k * (1 + Math.sin(t * 13 + i * 5) * 0.12), [1, 0.62, 0.22], 1.4, { az: 0.04, soft: 0.2 });
    this.fx.every(o, 3, this.dt, () => this.fx.part({ x: o.x + (Math.random() - 0.5) * 0.7, y: o.y + (Math.random() - 0.5) * 0.7, z: 0.2, vx: 0, vy: 0, vz: 0.45, drag: 0.2, r0: 0.018, r1: 0.006, life: 2.2, c, a: 1.2 }));
  }
  /** A strip light on the face of a wall, lower where the wall is cut low. There is no lamp for each: together they light the floor through uStrips. */
  strip(L, o, s, lit) {
    const low = L.view.wall[(o.y | 0) * L.w + (o.x | 0)] === 2, z = low ? 0.24 : 1.02, a = s > 0.93 && hash(Math.floor(this.now * 11) + s * 50) > 0.8 ? 0.35 : 1, g = L.glow * a, x = o.x + (o.dir ? 0.5 : 0), y = o.y + (o.dir ? 0 : 0.5); // a few of them are on their way out
    this.put('strip', mat(o.dir ? -1.5708 : 0, x, y, z, 1), WHITE, [0.86, 1, 0.92], 0.03 + g * 1.5); if (lit && g > 0.05 && !low) this.lamp(x + (o.dir ? 0.22 : 0), y + (o.dir ? 0 : 0.22), z, 2.1, [0.8, 1, 0.9], 1.5 * g, 1.6);
  }
  /** A shutter in a doorway. It rolls up into the box above, so it only gets shorter. */
  shutter(o) {
    const M = mat(o.dir ? 1.5708 : 0, o.x, o.y, 0, 1), k = o._down = lerp(o._down ?? (o.open ? 0 : 1), o.open ? 0 : 1, Math.min(1, this.dt * (o.open ? 5 : 14))); this.put('shutterFrame', M); if (k < 0.03) return;
    const D = M.slice(); D[10] = k; D[11] = 1.3 * (1 - k); const since = this.now - (o.hitT ?? -9); if (since < 0.2) D[o.dir ? 3 : 7] += Math.sin(since * 70) * 0.03; this.put('shutterDoor', D);
  }
  /** The things a contract puts on a floor. The pump's piston and the light on the cart move while they are at work. */
  job(L, o, t) {
    const c = lin(jobHue(L, o)), T = o === L.task?.at ? L.task : null, run = o.type === 'pump' && (T?.done || (T?.on && !T.hold)); o._go = lerp(o._go ?? 0, run ? 1 : 0, 0.06); o._ph = (o._ph || 0) + this.dt * 9 * o._go;
    if (L.zone === 2 && o.type !== 'haul') { // up here it is a generator, or a box of lost property
      if (o.type === 'box') this.put('lostbox', mat(0.5 + (o.seed || 0) * 0.5, o.x, o.y, 0, 1.1), WHITE, c, 0.75 + Math.sin(t * 4) * 0.25); else { this.own(o); this.put('generator', mat(0, o.x + Math.sin(t * 61) * 0.006 * o._go, o.y, 0, 1.08), WHITE, c, 0.5 + o._go * (0.8 + Math.sin(t * 9) * 0.2)); this.own(); if (run && !T.done) this.fx.every(o, 5, this.dt, () => this.fx.part({ x: o.x - 0.3, y: o.y - 0.1, z: 0.75, vx: 0.08, vy: -0.04, vz: 0.5, drag: 0.3, r0: 0.05, r1: 0.3, life: 1.6, c: [0.2, 0.2, 0.2], a: 0.35, lit: 1, noise: 0.5 })); } return;
    }
    if (o.type === 'pump') { const shake = o._go * (T?.done ? 0.2 : 1); this.put('pump', mat(0, o.x + Math.sin(t * 61) * 0.004 * shake, o.y, 0, 1.12), WHITE, c, 0.8); this.own(o); this.put('pumpRod', mat(0, o.x, o.y, 0.02 + Math.sin(o._ph) * 0.09, 1.12), WHITE, c, 1); this.own(); if (run && !T.done) this.fx.every(o, 5, this.dt, () => this.fx.part({ x: o.x - 0.17, y: o.y - 0.17, z: 1.06, vx: 0.08, vy: -0.04, vz: 0.5, drag: 0.3, r0: 0.06, r1: 0.34, life: 1.8, c: [0.5, 0.52, 0.54], a: 0.3, lit: 1, noise: 0.5 })); return; }
    if (o.type === 'box') { this.put('blackbox', mat(0.5 + (o.seed || 0) * 0.5, o.x, o.y, 0, 1.05), WHITE, c, 0.75 + Math.sin(t * 4) * 0.25); return; }
    o._yaw = (o._yaw ?? o.face ?? 0) + angleDiff(o._yaw ?? o.face ?? 0, o.face ?? 0) * 0.16; const M = mat(o._yaw, o.x, o.y, 0, 1.12); this.own(o); if (L.zone === 2) { this.put('trolley', M, WHITE, c, T?.done ? 0.8 : 0.6 + Math.sin(t * 7) * 0.4); this.own(); return; } this.put('cart', M); this.put('siren', mul(M, place(-0.31, 0, 0.54, 0, 0, 0, 1)), WHITE, c, T?.done ? 0.8 : 0.6 + Math.sin(t * 7) * 0.4); this.own();
  }
  /** What is left of broken scenery, and the bits that shots knock loose. */
  rubble(o, s, since = 9) {
    const mat = since < 1.3 ? (a, x, y, z, q) => tumble(o, a, x, y, z, q, since) : mat0;
    const n = o.was === 'crack' ? 9 : 5, wide = o.was === 'crack' ? 0.42 : 0.3, metal = o.was === 'console' || o.was === 'cart' || o.was === 'lamp' || o.was === 'valve' || o.was === 'pipe' || o.was === 'locker' || o.was === 'cabinet' || o.was === 'vending' || o.was === 'shutter' || o.was === 'wagon' || o.was === 'conduit' || o.was === 'skip' || o.was === 'firedrum' || o.was === 'neon' || o.was === 'heap' || o.was === 'tyres' || o.was === 'main' || o.was === 'heater', soft = o.was === 'desk' || o.was === 'partition' || o.was === 'sofa' || o.was === 'table' || o.was === 'plant' || o.was === 'cooler' || o.was === 'stall', wet = o.was === 'coral' || o.was === 'bulb', c = lin(o.hue || (o.was === 'lode' ? '#8dffb0' : '#6fd8ff'));
    if (o.was === 'timber' || o.was === 'manger') { this.put('splinters', mat(s * 40, o.x, o.y, 0, o.was === 'timber' ? 1.15 : 0.95)); if (o.was === 'manger') this.put('straw', mat(s * 20, o.x + 0.2, o.y - 0.1, 0, 1.5)); return; }
    for (let i = 0; i < n; i++) {
      const h = hash(s * 97 + i * 3.1), a = i * 2.4 + s * 9, d = wide * (0.35 + 0.65 * hash(s * 31 + i)), x = o.x + Math.cos(a) * d, y = o.y + Math.sin(a) * d;
      if (metal) this.put(i % 2 ? 'scrap' : i ? 'bolts' : 'cable', mat(h * 40, x, y, 0, 0.9 + h * 0.7)); else if (soft) this.put(o.was === 'cooler' && i < 3 ? 'shards' : i % 2 ? 'memos' : i ? 'scrap' : 'binder', mat(h * 40, x, y, 0, 0.8 + h * 0.5)); else if ((o.was === 'crystal' || o.was === 'lode') && i < 3) this.put('crystalS', mul(mat(h * 40, x, y, 0.03, 0.55 + h * 0.3), place(0, 0, 0, 1.2, 0, 0, 1)), c.map((v) => v * 0.6 + 0.1), c, 0.35); else if (wet) this.put(i % 2 ? 'kelp' : i ? 'pebbles' : 'polyp', mat(h * 40, x, y, 0, 0.6 + h * 0.5), lin('#3f8a78'), lin('#5fffd8'), 0.4); else if (o.was === 'spine' || o.was === 'glowsac') this.put(i % 2 ? 'bones' : 'tendril', mat(h * 40, x, y, 0, 0.8 + h * 0.4)); else this.put(i % 3 === 2 ? 'pebbles' : `rock${i % 3}`, mat(h * 40, x, y, -0.02, i % 3 === 2 ? 1.2 : 0.26 + h * 0.2));
    }
  }
  ground(G, seen, near) {
    const L = G.level, t = G.time;
    for (const b of L.bits) if (near(b, 0) && seen(b)) { const m = b.m, q = m === 'glass' ? b.s * 0.4 : b.s, since = this.fx.fights && b.from ? t - b.born : 9; if (since < 0) continue; const fly = since < 1.1; if (fly) this.own(b); this.put(m === 'metal' ? (b.v > 0.5 ? 'scrap' : 'bolts') : m === 'glass' ? 'crystalS' : m === 'bone' ? 'bones' : m === 'flesh' ? 'tendril' : 'pebbles', fly ? thrown(b, q, since) : mat(b.a, b.x, b.y, 0, q), WHITE, WHITE, 0.3); if (fly) this.own(); }
    for (const a of L.areas) if (a.foam && near(a, 2) && seen(a)) { const k = Math.min(1, a.t) * Math.min(1, (a.life - a.t) * 3); for (let i = 0; i < 22; i++) { const h = hash(a.x * 31 + i * 3.7), g = i * 2.4 + h * 0.5, d = a.r * 0.9 * Math.sqrt((i + 0.4) / 22), x = a.x + Math.cos(g) * d, y = a.y + Math.sin(g) * d; if (open(L, x, y)) this.put('suds', mat(h * 40, x, y, (k - 1) * 0.12, 1 + h * 0.7)); } }
    for (const o of L.traps) {
      if (!near(o, 2) || !L.explored[(o.y | 0) * L.w + (o.x | 0)]) continue; const lit = seen(o);
      if (o.off && lit) { const x = o.x + o.r * 0.62, y = o.y + o.r * 0.62; this.fx.splat(x, y, 0.09, 0.05, [0.25, 1, 0.45], 2.4, { soft: 0.3 }); this.lamp(x, y, 0.3, 1.2, [0.3, 1, 0.5], 1.1, 0.2); } // a green tag says somebody has seen to it
      if (o.kind === 'spikes') {
        const k = spikes(o, t), end = SPIKES.cycle - k.k, z = k.out ? -0.62 + 0.62 * Math.min(1, (k.k - SPIKES.out) / 0.07) * Math.min(1, end / 0.2) : k.warn ? -0.62 + 0.24 * Math.min(1, (k.k - SPIKES.warn) / 0.12) + Math.sin(t * 60) * 0.008 : -0.7;
        this.put('spikePlate', mat(o.beat * 6, o.x, o.y, 0, 1)); if (z > -0.65) { this.own(o); this.put('spikes', mat(o.beat * 6, o.x, o.y, z, 1)); this.own(); }
        if (lit && (k.warn || k.out)) { this.fx.shape(5, o.x, o.y, 0.05, o.r, [1, 0.32, 0.08], k.out ? 0.35 : 0.9); this.lamp(o.x + 0.2, o.y + 0.2, 0.6, 2.2, [1, 0.4, 0.12], k.out ? 2 : 3.5, 0.3); }
      } else if (o.kind === 'shredder') this.shredder(L, o, lit); else if (o.kind === 'live') this.put('liveCable', mat(o.beat * 6, o.x, o.y, 0, 1)); else if (o.kind === 'steam') this.put('vent', mat(o.beat * 6, o.x, o.y, 0, 1)); else if (o.kind === 'gas') this.put('vent', mat(o.beat * 6, o.x, o.y, 0, 0.55)); else if (o.kind === 'ice') for (let i = 0; i < 6; i++) { const a = i * 1.05 + o.beat * 6, h = hash(o.beat * 50 + i); this.put('crystalS', mat(h * 30, o.x + Math.cos(a) * o.r * (0.78 + h * 0.2), o.y + Math.sin(a) * o.r * (0.78 + h * 0.2), 0, 0.45 + h * 0.55), ICE, ICE, 0.5); }
      else for (let i = 0; i < 7; i++) { const a = i * 0.9 + o.beat * 6, h = hash(o.beat * 70 + i); this.put(`rock${i % 3}`, mat(h * 30, o.x + Math.cos(a) * o.r * (0.88 + h * 0.16), o.y + Math.sin(a) * o.r * (0.88 + h * 0.16), -0.03, 0.2 + h * 0.16), CHAR); }
    }
  }
  /** Rollers in the floor. They only turn in Office Hours, and what gives them away is the red light. */
  shredder(L, o, lit) {
    const on = working(L) && !o.off && !o.hush ? 1 : 0, t = this.now; o._go = lerp(o._go ?? on, on, 0.05); o._ph = (o._ph || 0) + this.dt * 11 * o._go; this.put('shredPlate', mat(0, o.x, o.y, 0, o.r)); this.own(o);
    for (let i = 0; i < 5; i++) { const y = (i - 2) * 0.33, w = Math.sqrt(Math.max(0, 0.74 - y * y)) * o.r, M = place(o.x, o.y + y * o.r, 0.015, 0, 0, o._ph * (i & 1 ? -1 : 1) + i, 1); for (const j of [0, 4, 8]) M[j] *= w * 2; for (const j of [1, 2, 5, 6, 9, 10]) M[j] *= o.r * 1.15; this.put('shredRoller', M); } this.own();
    if (!lit || o._go < 0.05) return; this.fx.shape(5, o.x, o.y, 0.05, o.r * 1.04, [1, 0.24, 0.08], 0.34 * o._go); this.lamp(o.x + 0.2, o.y + 0.2, 0.5, 2.1, [1, 0.4, 0.2], 0.9 * o._go, 0.4);
  }
  /** Security's torch: how far the light gets before it meets a wall, at five angles, drawn as one fan. */
  torch(L, m) {
    const d = [-1, -0.5, 0, 0.5, 1].map((i) => { const a = m.face + i * TORCH.half * 0.98, c = Math.cos(a), s = Math.sin(a); let q = 0.4; while (q < TORCH.reach && !isRock(L, m.x + c * q, m.y + s * q)) q += 0.2; return Math.min(1, q / TORCH.reach); }), T = m._torch || [m.x, m.y, 0.7], c = Math.cos(m.face), s = Math.sin(m.face);
    this.fx.shape(13, m.x, m.y, 0.04, TORCH.reach, [d[0], d[1], d[2]], d[3], m.face, TORCH.half, d[4]); this.fx.splat(T[0], T[1], T[2], 0.045, [1, 0.93, 0.7], 2.2, { soft: 0.4 }); const far = Math.min(2.4, d[2] * TORCH.reach * 0.6); this.lamp(m.x + c * far, m.y + s * far, 0.9, 3.4, [1, 0.92, 0.68], 5, 1);
  }
  lamp(x, y, z, r, c, k, fog, shadow) { this.fx.lights.push({ x, y, z, r, c: [c[0] * k, c[1] * k, c[2] * k], fog: fog ?? 1, shadow }); }

  drop(g, t) {
    const k = clamp(g.t / 0.4, 0, 1), x = lerp(g.x0, g.x, k), y = lerp(g.y0, g.y, k), z = Math.sin(k * Math.PI) * 0.95 + 0.02, spin = k < 1 ? k * 9 : 0, a = hash(g.x * 7 + g.y) * 6.28;
    const G = this.game, cue = g.kind === 'item' && g.it && G && worthCue(G.hero, G.S, g.it, settings.loot, stashFor(G.hero));
    this.own(g); if (g.kind === 'item') { const it = g.it, [n, o] = itemModel(it, 0, this.have), long = /pistol|rifle|shotgun|blade|hammer|tool|focus|^pick/.test(n); this.put(n, mul(mat(long ? 0.7 + (a - 3) * 0.25 : 0.785, x, y, z + (long ? 0.05 : 0.14)), long ? place(-0.1, 0, 0, spin, 0, 1.45, 1.35) : place(0, 0, 0, spin - 0.5, 0, 0, 1.25)), o.tint, o.glow, 1.2, 0, g.beam ? lin(g.color).map((v) => v * 0.7) : cue ? lin(g.color).map((v) => v * 0.38) : null); } else if (g.kind === 'credits') { this.put('coins', mat(a, x, y, z, 1.3), COINS, WHITE, 1, 0, GILDED); if (k === 1) this.glint(g, t); } else { const s = g.sink || 0; this.put('stim', mul(mat(a, x, y, z + (k < 1 ? 0 : 0.035) - s * 0.12), place(0, 0, 0, k < 1 ? spin : 1.45, 0, 0, 1.25 * (1 - s * 0.75))), lin(g.color), lin(g.color), 1 + s * 5); if (s) this.dissolve(g, s); } this.own();
    const c = lin(g.color || '#ffd76a'); if (k === 1 && g.kind === 'item') this.fx.shape(7, g.x, g.y, 0.03, 0.42, c, 0.32);
    if (cue && !g.beam && k === 1 && g.t > 0.4) this.fx.shape(7, g.x, g.y, 0.034, 0.68, g.it.rarity === 'normal' && g.it.sockets ? [0.78, 0.84, 0.88] : c, 0.34);
    if (g.beam && g.t > 0.4) { const q = Math.min(1, (g.t - 0.4) * 3); this.beam(g, c, q, t); if (g.corker) this.pillar(g, c, q, t); }
  }
  /** Credits catch the light: a little gold on the floor, and now and then a star on one of the coins, so they can be seen in passing. Each pile has its own moment. */
  glint(g, t) {
    const own = hash(g.x * 13 + g.y * 5), at = ((t / 1.5 + own) % 1) * 1.5, k = at < 0.42 ? Math.sin((at / 0.42) * Math.PI) : 0, a = Math.floor(t / 1.5 + own) * 2.4 + own * 6, x = g.x + Math.cos(a) * 0.05, y = g.y + Math.sin(a) * 0.05; this.fx.shape(7, g.x, g.y, 0.03, 0.34, COIN, 0.34 + k * 0.3); this.fx.splat(x, y, 0.09, 0.05, COIN, 0.5 + k * 0.9);
    if (k > 0.02) { const s = 0.2 * k; this.fx.splat(x, y, 0.1, 0.008 + 0.012 * k, SPARK, 2.6 * k, { az: s }); this.fx.splat(x, y, 0.1, 0.007 + 0.011 * k, SPARK, 2.2 * k, { ax: s * 0.6, ay: -s * 0.6 }); this.fx.splat(x, y, 0.1, 0.02 + 0.02 * k, SPARK, 2.4 * k); }
  }
  /** A supply nobody has room for, coming apart into sparks that soak into the floor. */
  dissolve(g, s) {
    const c = lin(g.color), k = Math.sin(Math.min(1, s) * Math.PI); this.fx.shape(7, g.x, g.y, 0.03, 0.2 + s * 0.5, c, k * 0.8); this.lamp(g.x + 0.1, g.y + 0.1, 0.4, 1.8, c, 4 * k, 0.5);
    this.fx.every(g, 42, this.dt, () => { const b = Math.random() * 6.28, d = Math.random() * 0.16; this.fx.part({ x: g.x + Math.cos(b) * d, y: g.y + Math.sin(b) * d, z: 0.06 + Math.random() * 0.16, vx: Math.cos(b) * 0.35, vy: Math.sin(b) * 0.35, vz: 0.2 + Math.random() * 0.5, g: 1.6, r0: 0.012, life: 0.5 + Math.random() * 0.5, c, a: 2.4, fade: 1 }); });
  }
  /** The light over something worth having. */
  /** One of a Kind: the beam goes on up, with two rings of light turning round its foot. */
  pillar(g, c, q, t) {
    for (let i = 0; i < 9; i++) this.fx.splat(g.x, g.y, 3.6 + i * 0.7, 0.13 * (1 - i * 0.07), c, q * 0.8 * (1 - i / 10), { az: 0.42, soft: 0.5 });
    for (let i = 0; i < 10; i++) { const u = (t * 0.45 + i / 10) % 1, a = i * 2.4 + t * 1.8, r = 0.62 * (1 - u * 0.75); this.fx.splat(g.x + Math.cos(a) * r, g.y + Math.sin(a) * r, 0.15 + u * 3.2, 0.055, [1, 0.86, 1], q * (1 - u)); }
    this.fx.shape(7, g.x, g.y, 0.036, 1.25 + Math.sin(t * 3) * 0.12, c, q * 0.55); this.lamp(g.x, g.y, 1.4, 7, c, 8 * q, 1.2);
  }
  beam(g, c, q, t) {
    { const w = 0.075 + Math.sin(t * 5) * 0.014; for (let i = 0; i < 6; i++) this.fx.splat(g.x, g.y, 0.3 + i * 0.62, w * (1 - i * 0.09), c, q * 0.85 * (1 - i / 7), { az: 0.42, soft: 0.5 }); this.fx.splat(g.x, g.y, 1.3, w * 0.35, [c[0] * 0.5 + 0.6, c[1] * 0.5 + 0.6, c[2] * 0.5 + 0.6], q * 0.7, { az: 1.1 }); this.fx.shape(7, g.x, g.y, 0.035, 0.85, c, q * 0.7); this.lamp(g.x + 0.1, g.y + 0.1, 0.9, 4, c, 10 * q, 1.2); this.fx.every(g, 9, this.dt, () => { const b = Math.random() * 6.28; this.fx.part({ x: g.x + Math.cos(b) * 0.2, y: g.y + Math.sin(b) * 0.2, z: 0.05, vz: 0.4 + Math.random() * 1.1, r0: 0.013, life: 0.8 + Math.random(), c, a: 2, fade: 1, wob: 0.5 }); }); }
  }

  /** The roof of the Deep Seam: the grit that marks how far each prop's patch goes, what has come down, and what is about to. */
  roof(L, seen, near, ui) {
    const t = this.now, at = ui.eyed, know = (o) => L.explored[(o.y | 0) * L.w + (o.x | 0)];
    for (const o of L.objs) if (o.type === 'timber' && near(o, 3) && know(o)) {
      const s = o.seed ?? 0.5, r = span(o); this.fx.shape(8, o.x, o.y, 0.028, r * 1.05, WHITE, 0.34); // loose rock overhead takes some of the light
      for (let i = 0; i < 11; i++) { const h = hash(s * 53 + i * 2.7), a = (i + h * 0.7) * 0.5712, d = r * (0.86 + hash(h * 9 + s) * 0.16), x = o.x + Math.cos(a) * d, y = o.y + Math.sin(a) * d; if (open(L, x, y)) this.put('pebbles', mat(h * 40, x, y, 0, 0.75 + h * 0.6)); }
      if (seen(o) && (o === at || t - (o.hitT ?? -9) < 1.2)) this.fx.shape(5, o.x, o.y, 0.05, r, [1, 0.62, 0.2], 0.75);
    }
    for (const q of L.piles) {
      if (!near(q, 2) || !know(q)) continue; const up = standing(q) ? 1 : 0, h = hash(q.s * 77), drop = Math.max(0, 0.22 + q.s * 0.14 - (t - q.born)) * 9, e = q._up = lerp(q._up ?? up, up, Math.min(1, this.dt * 7)), low = up && q.t < 1.4 ? Math.sin(t * 47 + q.s * 9) * 0.012 : 0; // it shivers before it gives
      // Three high, because nothing sees over it. Pale if it came down by itself, dark with a hot edge if a Hewer pulled it down, and with ore in it if breaking it is worth something to you. They give off a little light of their own, because they stand in the dark they make
      const tone = q.by ? SLAG : CHALK, rim = up ? (q.by ? EMBER : DAWN) : null, lift = up ? 0.02 : 0, jolt = Math.max(0, 0.16 - (t - (q.hitT ?? -9))) * Math.sin(t * 90) * 0.3, x = q.x + low + jolt, H = e * (1 + h * 0.12), k = (i) => `rock${((q.s * 3 + i) | 0) % 3}`;
      this.own(q); this.put(k(0), mat(q.s * 40, x, q.y, drop + (e - 1) * 0.36 - 0.04, 1.5 + h * 0.2), tone, WHITE, 1, lift, rim); this.put(k(1), mat(h * 40, x + (h - 0.5) * 0.26, q.y + (q.s - 0.5) * 0.26, drop * 1.3 + 0.48 * H - (1 - e) * 0.32, 1.22 + q.s * 0.25), tone, WHITE, 1, lift, rim); this.put(k(2), mat((h + q.s) * 40, x - (h - 0.5) * 0.3, q.y - (q.s - 0.5) * 0.3, drop * 1.6 + 0.92 * H - (1 - e) * 0.5, 0.86 + h * 0.2), tone, WHITE, 1, lift, rim); this.own();
      if (up && q.xp && this.digger && !drop) { for (let i = 0; i < 4; i++) { const a = q.s * 20 + i * 1.7, r = 0.42 - i * 0.07; this.put('crystalS', mat(a * 3, x + Math.cos(a) * r, q.y + Math.sin(a) * r, 0.22 + i * 0.27 * H, 0.85 - i * 0.08), ORE, ORE, 2.2); } this.fx.every(q, 0.9, this.dt, () => { const a = Math.random() * 6.28; this.fx.part({ x: q.x + Math.cos(a) * 0.45, y: q.y + Math.sin(a) * 0.45, z: 0.3 + Math.random() * 0.9, vz: 0.12, r0: 0.014, life: 1.1, c: ORE, a: 1.5, fade: 1 }); }); }
      if (e < 0.6) this.put('pebbles', mat(h * 20, q.x + 0.2, q.y - 0.15, 0, 1.5));
    }
  }
  /** The Mole on its way: a hump of earth with a crack running up to it. It heaves before it breaks. */
  mound(m, t) {
    const up = m.state === 'heave', k = m._hump = lerp(m._hump ?? 0, up ? 1.55 : 1, Math.min(1, this.dt * 6)), j = Math.sin(t * (up ? 53 : 31)) * (up ? 0.035 : 0.015), rock = isRock(this.floor, m.x, m.y); monster(this.none ||= new Rig(() => {}), m, t, 0, null); if (rock) return;
    this.own(m); this.put('mound', mat(m.face, m.x + j, m.y - j, -0.06, k + j)); for (let i = 1; i < 4; i++) { const x = m.x - Math.cos(m.face) * i * 0.42, y = m.y - Math.sin(m.face) * i * 0.42; if (!up && !isRock(this.floor, x, y)) this.put('mound', mat(m.face + i * 2, x, y, -0.05 * i - 0.05, 0.85 - i * 0.17)); } this.own(); this.fx.shape(8, m.x, m.y, 0.03, 0.75 * k, WHITE, 0.9);
    this.fx.every(m, up ? 46 : 22, this.dt, () => { const a = Math.random() * 6.28, d = Math.random() * 0.45 * k; this.fx.part({ x: m.x + Math.cos(a) * d, y: m.y + Math.sin(a) * d, z: 0.15, vx: Math.cos(a) * 0.9, vy: Math.sin(a) * 0.9, vz: 1 + Math.random() * (up ? 2.6 : 1.2), g: 7, r0: 0.022, life: 0.6, c: [0.2, 0.15, 0.11], a: 1, lit: 1 }); });
  }

  /** The Angler waits under the floor and shows you what you want to see. */
  bait(m, t) {
    const c = lin('#d9a441'); this.put('helm2', mul(mat(0.785, m.x, m.y, 0.16), place(0, 0, 0, -0.5, 0, 0, 1.25)), lin('#d6a94e'), lin('#ffcf5a'), 1.2, 0, c.map((v) => v * 0.7)); this.fx.shape(7, m.x, m.y, 0.03, 0.42, c, 0.32); this.beam(m, c, 1, t);
  }
  /** How deep something stands in the water: 0 to 1, eased so it wades in rather than drops. Leaves rings behind it. */
  wade(o, L, dt, r, moving, show = 1) {
    if (!this.sea) return 0; const on = wetAt(L, o.x, o.y) && !(o.hop > 0) ? 1 : 0, v = lerp(this.depths.get(o) ?? on, on, Math.min(1, dt * 8)); this.depths.set(o, v); if (v < 0.03) return 0;
    this.fx.shape(11, o.x, o.y, 0.035, r * (moving ? 1.25 : 0.95), [0.42, 0.78, 0.74], v * show * (moving ? 0.75 : 0.28), (this.now * (moving ? 1.35 : 0.45) + (o.r || 0) * 7) % 1); return v;
  }
  /** Chain between two points, sagging a little. */
  chain(a, b) {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.min(60, Math.ceil(d / 0.19)), at = (i) => { const q = i / n; return [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, a[2] + (b[2] - a[2]) * q - Math.sin(q * Math.PI) * Math.min(0.3, d * 0.05)]; }; for (let i = 0; i < n; i++) this.put('link', bone(at(i), at(i + 1), 0.112, [1, -1, 0.3], 1.55));
  }

  // ---------- one frame ----------
  draw(G, dt, ui) {
    G.mesh = (level) => this.warm(level); G.hold = (level) => { if (!this.lost) this.geometry(level); };
    if (this.lost ||= this.gl.isContextLost()) return; const { ctx } = this, L = G.level, p = G.p, E = this.ready && this.geometry(L); if (!L.view || L.view.stale) this.prepare(L); this.follow(dt, L); this.move(G, dt); const sh = G.shake;
    this.cam.x = isoX(p.x, p.y) + (sh ? (Math.random() - 0.5) * sh : 0); this.cam.y = isoY(p.x, p.y) - 18 + (sh ? (Math.random() - 0.5) * sh : 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (!E) { ctx.fillStyle = '#050608'; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height); this.wait(this.ready ? this.levels.get(L)?.progress || 0 : this.progress); G.drawn = true; return; }
    const seen = (e) => L.seen[(e.y | 0) * L.w + (e.x | 0)]; this.scene(G, dt, ui, E, seen); this.overlay(G, ui, seen); this.petBars(G, seen, dt); if (this.mapMode && !L.town) this.drawMap(G); G.drawn = true;
  }
  wait(k, at = 0.5) { const { ctx } = this, w = 260, x = this.canvas.width / 2, y = this.canvas.height * at, d = this.dpr; ctx.fillStyle = '#1b2127'; ctx.fillRect(x - (w * d) / 2, y, w * d, 4 * d); ctx.fillStyle = '#ffb347'; ctx.fillRect(x - (w * d) / 2, y, w * d * k, 4 * d); ctx.fillStyle = '#9fb0ba'; ctx.font = `${14 * d}px "DIN Alternate", system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.fillText('Lighting the lamps', x, y - 14 * d); }
  petBars(G, seen, dt) { const { ctx } = this; for (const t of [...G.pets, ...G.allies.flatMap((a) => a.pets.filter(seen))]) if ((t.maxLife > 1 || t.seat !== undefined) && !t.untargetable && t.life < t.maxLife) { const q = this.toPage(t.x, t.y, t.kind === 'walker' ? 52 : 46); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(q.x - 15, q.y, 30, 4); ctx.fillStyle = '#5fe0b0'; ctx.fillRect(q.x - 14, q.y + 1, 28 * Math.max(0, t.life / t.maxLife), 2); } for (const t of G.pets) t.shot = Math.max(0, (t.shot || 0) - dt); }
  /** Anything that was alive a moment ago and now is not falls over and lies there for a while. */
  dead(L, dt, near, seen) {
    if (this.herd !== L) { this.herd = L; this.flock = new Set(); this.bodies = []; } const now = new Set(L.arena ? [] : L.mons); for (const m of this.flock) if (!now.has(m) && m.life <= 0 && known(m) && !m.def.bursts) this.bodies.push({ m, t: 0 }); this.flock = now; if (this.bodies.length > 18) this.bodies.splice(0, this.bodies.length - 18);
    this.bodies = this.bodies.filter((c) => { if (!near(c.m, 3) || !seen(c.m)) { c.t += dt; return c.t < 18; } this.rig.dip = this.sea && wetAt(L, c.m.x, c.m.y) ? 0.05 : 0; this.own(c.m); this.dress(c.m, 'body', this.rig.dip ? 1 : 0); const on = fallen(this.rig, c, dt); this.own(); this.rig.dip = 0; if (on) this.fx.shape(8, c.m.x, c.m.y, 0.03, 0.55 * c.m.def.size, WHITE, 0.7); return on; });
  }
  /** A teammate, with the light they carry. gap: how far the next lamp is. Close together they share, or the picture washes out. */
  ally(a, L, t, dt, gap) {
    const { fx } = this, p = a.p, look = { ...a, time: t }; fx.shape(8, p.x, p.y, 0.03, p.dead ? 0.8 : 0.62, WHITE, 1); fx.shape(6, p.x, p.y, 0.035, 0.44, lin(CLASSES[a.hero.cls].color), p.dead ? 0.5 : 0.22);
    const deepIn = this.wade(p, L, dt, 0.62, p.moving); this.rig.dip = deepIn * 0.15 - (p.lift || 0); this.own(p); this.dress(p, 'player', deepIn, p.moving); const pose = hero(this.rig, look); this.own(); this.rig.dip = 0; if (p.dead) { this.lamp(p.x + 0.3, p.y + 0.3, 1.2, 3.4, [1, 0.25, 0.18], 6 + Math.sin(t * 5) * 3, 0.5); return; }
    this.lamp(p.x + 0.75, p.y + 0.75, 2.6, 8, L.town ? [1, 0.86, 0.7] : [1, 0.84, 0.64], (L.town ? 6 : lerp(4, 26, p.glow)) * clamp(gap / 7, 0.06, 1), 0.02, 1); if (p.barrier > 0) { fx.shape(5, p.x, p.y, 0.05, 0.5, [0.35, 0.72, 1], 0.8); this.lamp(p.x + 0.3, p.y + 0.3, 1, 2.6, [0.35, 0.7, 1], 7, 0.5); } const n = fx.lights.length; this.muzzle(look, pose, dt); for (const l of fx.lights.slice(n)) l.c = l.c.map((v) => v * 0.4);
  }
  /** Eases stop and start so walking blends in and out. */
  ease(o, on, dt) { const v = lerp(this.smooth.get(o) ?? (on ? 1 : 0), on ? 1 : 0, Math.min(1, dt * 11)); this.smooth.set(o, v); return v; }

  scene(G, dt, ui, E, seen) {
    this.digger = isHewer(G);
    this.eased(G); this.balance(); for (let i = 0; i < this.times; i++) this.paint(G, i ? 0 : dt, ui, E, seen); // more than once only in the benchmark
  }
  paint(G, dt, ui, E, seen) {
    const { gl, x, fx, Q } = this, L = G.level, p = G.p, V = L.view, T = this.T, t = G.time, Z = this.zoom, haze = mistOf(L), lungs = haze && this.bounce?.ready && this.air?.ready && this.shape?.ready ? this.air : null; fx.air = Boolean(lungs); const fine = this.fights?.ready && !L.town && G !== this.demo ? this.fights : null; if (fx.fights !== fine) { fx.fights = fine; fine?.reset(); } if (fine) fine.fx = fx; const folk = this.folk = this.figures?.ready ? this.figures : null; folk?.begin(L, dt, fx); fx.folk = folk; this.dt = dt; for (const l of this.inst.values()) { l.n = 0; l.fig = false; } fx.begin(); this.tick++; this.tris = 0; this.own(); this.sea = E.sea; this.now = t; this.floor = L; this.game = G; this.bubbles = [];
    // The camera moves in whole pixels, so nothing that stands still is ever smeared by walking. The rest of the way is made up at the very end. You move with it, or you would be the one who is smeared
    const sx = (U * Z * 2) / this.w, sy = (U * Z * 2) / this.h, J = this.J, out = J[0], gx = 2 / (out.w * sx), gy = 2 / (out.h * sy), ex = this.cam.x / U, ey = -this.cam.y / U, cx = Math.round(ex / gx) * gx, cy = Math.round(ey / gy) * gy, rest = [(ex - cx) * sx * 0.5, (ey - cy) * sy * 0.5]; this.hero = p; this.slide = [(cx - ex) * 0.70711 - (cy - ey) * 1.41421, (ex - cx) * 0.70711 - (cy - ey) * 1.41421];
    const halfW = this.w / 2 / Z / 32, halfH = this.h / 2 / Z / 16, near = (o, m = 2) => Math.abs(o.x - o.y - (p.x - p.y)) < halfW + m && Math.abs(o.x + o.y - (p.x + p.y)) < halfH + m + 3;
    this.fog(L, V, E, dt, p, L.town || L.arena || G === this.demo ? 0 : G.sight(L)); this.strips(L, E, p);
    // Creatures, machines, loot
    this.props(G, E, seen, near); this.ground(G, seen, near); if (L.zone === 3) this.roof(L, seen, near, ui); let pose = null; const allies = G.allies || [];
    const lit = [p]; for (const a of allies) if (seen(a.p) && near(a.p, 3)) { this.ally(a, L, t, dt, Math.min(...lit.map((o) => Math.hypot(o.x - a.p.x, o.y - a.p.y)))); lit.push(a.p); }
    if (p.dead && G !== this.demo) { fx.shape(8, p.x, p.y, 0.03, 0.8, WHITE, 1); this.own(p); this.dress(p, 'player'); hero(this.rig, G); this.own(); this.lamp(p.x + 0.75, p.y + 0.75, 3.1, 7, [1, 0.6, 0.5], 22, 0.02, 2); }
    if (!p.dead) { fx.shape(8, p.x, p.y, 0.03, 0.62, WHITE, 1 - 0.4 * (p.lift || 0)); const deepIn = this.wade(p, L, dt, 0.62, p.moving); this.rig.dip = deepIn * 0.15 - (p.lift || 0); this.own(p); this.dress(p, 'player', deepIn, p.moving); pose = hero(this.rig, G); this.own(); this.rig.dip = 0; const r = G.light, k = 1 + Math.sin(t * 7) * 0.012; this.lamp(p.x + 0.75, p.y + 0.75, 3.1, r * 1.55 + 2.4, L.town ? [1, 0.86, 0.7] : [lerp(0.5, 1, p.glow), lerp(0.7, 0.84, p.glow), lerp(1, 0.64, p.glow)], (L.town ? 15 : lerp(9, 42, p.glow)) * k * (1 - 0.55 * this.shine), 0.02, 2); if (p.stamped > 0) { fx.shape(5, p.x, p.y, 0.05, 0.56, [1, 0.12, 0.08], Math.min(1, p.stamped * 2)); fx.shape(6, p.x, p.y, 0.045, 0.6, [0.9, 0.08, 0.06], 0.35); } if (!L.town && !L.arena && !p.lamp) fx.shape(10, p.x, p.y, 0.035, p.shown, p.shown > NOTICE.dark ? [1, 0.55, 0.2] : [0.4, 0.66, 1], hintOf(p, t) * 0.32); else p._ring = null; this.lamp(p.x + 1.5, p.y + 1.5, 1.7, 3.6, [0.9, 0.95, 1], 4.5, 0); if (p.barrier > 0) { this.shell = [p.x, p.y, Math.min(1, 0.55 + (p.barrier / (p.barrierMax || 1)) * 0.5)]; this.lamp(p.x + 0.3, p.y + 0.3, 1, 2.6, [0.35, 0.7, 1], 5, 0.5); } else this.shell = null; this.muzzle(G, pose, dt); } else this.shell = null; this.bubbles = this.shell ? [[...this.shell, 1, [0.35, 0.72, 1]]] : [];
    if (p.act?.charge && !p.act.fired) { const k = p.act.k || 0, x = p.x + Math.cos(p.face) * 0.42, y = p.y + Math.sin(p.face) * 0.42, z = 0.62; for (let i = 0; i < 3; i++) fx.splat(x + Math.sin(t * 27 + i * 2) * 0.02, y, z + Math.sin(t * 31 + i * 3) * 0.02, (0.06 + 0.17 * k) * (1 - i * 0.25), i ? [1, 0.5, 0.15] : [1, 0.24, 0.04], 1.3 + k, { noise: 0.5, seed: (t * 2 + i * 0.3) % 1 }); fx.light(x, y, z + 0.2, 2 + 3 * k, [1, 0.45, 0.14], 4 + 16 * k, 1); } // a flame somebody is holding on to
    this.wards = L.mons.some((m) => m.mods.includes('warding')) ? G : null;
    for (const m of L.mons) if (m.rival === undefined && seen(m) && near(m, 3)) { if (m.hidden && m.def.burrows) { this.mound(m, t); continue; } if (m.hidden) { this.bait(m, t); known(m) || monster(this.none ||= new Rig(() => {}), m, t, 0, p); continue; } const mv = this.ease(m, walking(m), dt), k = m.def.size, sunk = m.def.floats ? 0 : this.wade(m, L, dt, 0.55 * k + 0.12, mv > 0.3, 0.5); fx.shape(8, m.x, m.y, 0.03, 0.62 * k + 0.08, WHITE, m.hop ? 0.4 : m.def.floats ? 0.55 : 1 - sunk * 0.5); this.rig.dip = sunk * k * (DIP[m.def.look] ?? 0.11); this.own(m); this.dress(m, 'foe', sunk, mv > 0.3, k); this.rig.psi = L.psi; monster(this.rig, m, t, mv, p); if (m.star) this.stars(m, t); this.own(); this.rig.dip = 0; this.aura(m, t, dt); }
    this.dead(L, dt, near, seen);
    for (const q of allies.length ? [...G.pets, ...allies.flatMap((a) => a.pets.filter(seen))] : G.pets) { const o = this.last?.get(q), mv = this.ease(q, o && Math.hypot(q.x - o[0], q.y - o[1]) > dt * 0.4, dt); const deepIn = q.kind === 'drone' ? 0 : this.wade(q, L, dt, 0.5, mv > 0.3); this.rig.dip = deepIn * 0.12; this.own(q); this.dress(q, 'pet', deepIn, mv > 0.3); pet(this.rig, q, t, mv); this.own(); this.rig.dip = 0; (this.last ||= new WeakMap()).set(q, [q.x, q.y]); if (q.kind === 'pylon') { this.lamp(q.x + 0.2, q.y + 0.2, 1.3, 3.4, [0.6, 0.4, 1], 8, 1); fx.every(q, 5, dt, () => fx.bolt(q.x, q.y, 1, q.x + (Math.random() - 0.5) * 0.5, q.y + (Math.random() - 0.5) * 0.5, 1 + (Math.random() - 0.3) * 0.4, [0.62, 0.4, 1], 0.009, Math.random() * 99, 0.05, 1.3)); } if (q.shot > 0 && (q.kind === 'turret' || q.kind === 'drone')) { const d = q.kind === 'drone' ? 0.3 : q.form === 2 ? 0.78 : 0.4, z = q.kind === 'drone' ? 0.6 : q.form === 2 ? 0.5 : 0.4, mx = q.x + Math.cos(q.face) * d, my = q.y + Math.sin(q.face) * d; fx.splat(mx, my, z, 0.05, [1, 0.7, 0.3], 2.4, { ax: Math.cos(q.face) * 0.09, ay: Math.sin(q.face) * 0.09 }); this.lamp(mx, my, z + 0.2, 2.6, [1, 0.65, 0.3], 9, 0.5); } if (q.kind === 'flamer' && q.shot > 0) this.flames(q); }
    if (p.act?.set) { // a machine being put together: it comes up out of the floor as the work goes on
      const a = p.act, k = Math.min(1, a.t / a.dur), q = a.set.pet ||= { kind: a.id, form: G.S.form(a.id), x: a.set.x, y: a.set.y, face: p.face, life: 1, maxLife: 1, t: 0, walk: 0, shot: 0, cd: 9 }, blink = 0.6 + 0.4 * Math.sin(t * 23) * Math.sin(t * 9.1);
      fx.shape(8, q.x, q.y, 0.03, 0.5, WHITE, 0.6); fx.shape(5, q.x, q.y, 0.045, 0.62 - k * 0.1, [0.35, 0.85, 1], 0.5 + 0.3 * blink); this.own(q); this.rig.dip = (1 - k) * (q.kind === 'drone' ? 0.62 : 0.86); pet(this.rig, q, t * (q.kind === 'drone' ? k : 1), 0); this.rig.dip = 0; this.own(); this.lamp(q.x + 0.3, q.y + 0.3, 0.9, 3, [0.7, 0.9, 1], 5 + 9 * blink, 1);
    }
    for (const g of L.items) if (seen(g) && g.t > 0) this.drop(g, t);
    fx.ambient(G, dt, (o, m) => near(o, 1) && seen(o)); fx.gather(G, dt, seen, G.S); fine?.models((o, ...a) => { this.own(o); this.put(...a); this.own(); }, near, dt); for (const m of fx.meteors) this.put('meteor', place(...m, t * 3, t * 2)); for (const b of L.projs) if (b.look === 'anchor' && seen(b)) { const a = Math.atan2(b.vy, b.vx), z = (b.z + (b.h || 0)) * ZP + 0.1; this.own(b); this.put('anchor', place(b.x, b.y, z, 0, a, t * 5, 2)); this.own(); this.chain(b.src?._winch || [b.x0, b.y0, 1.1], [b.x - Math.cos(a) * 0.4, b.y - Math.sin(a) * 0.4, z]); }
    for (const [a, b] of chains(G)) if (seen(a) || seen(b)) { const g = Math.atan2(b.y - a.y, b.x - a.x), z = b.def ? 0.5 * (b.def.size || 1) : 0.5; this.chain([a.x + Math.cos(g) * 0.3, a.y + Math.sin(g) * 0.3, 0.72], [b.x, b.y, z]); }
    if (p.reel && !p.reel.m) { const m = L.mons.find((q) => q._winch); this.chain(m?._winch || [p.reel.x, p.reel.y, 1.1], [p.x, p.y, 0.62]); this.put('anchor', place(p.x, p.y, 0.62, 0, Math.atan2(p.y - p.reel.y, p.x - p.reel.x), 0, 1.7)); }
    for (const b of L.projs) if (b.look === 'memo' && seen(b)) { this.own(b); this.put('sheet', place(b.x, b.y, (b.z + (b.h || 0)) * ZP + 0.1, t * 9 + b.x, t * 7, t * 5, 1.5), WHITE); this.own(); }
    for (const b of L.projs) if (b.lob && seen(b)) { this.own(b); this.put(b.color === STICK.color ? 'dynamite' : 'grenade', place(b.x, b.y, (b.z + (b.h || 0)) * ZP + 0.1, t * 11, t * 7, 0, b.color === STICK.color ? 1.7 : 1), b.color === STICK.color ? WHITE : lin(b.color), b.color === STICK.color ? WHITE : lin(b.color)); this.own(); }
    if (p.intent?.type === 'move') fx.shape(5, p.intent.x, p.intent.y, 0.04, 0.24 + Math.sin(t * 10) * 0.03, [0.3, 0.75, 1], 0.5); if (ui.focus && !ui.focus.gone) fx.shape(5, ui.focus.x, ui.focus.y, 0.045, (ui.focus.r || 0.35) * 1.25 + 0.12 + Math.sin(t * 6) * 0.02, ui.focus.def ? [1, 0.16, 0.08] : [0.3, 0.75, 1], 0.85);
    if (L.town) this.fx.every('emb', 2, dt, () => fx.part({ x: p.x + (Math.random() - 0.5) * 14, y: p.y + (Math.random() - 0.5) * 14, z: Math.random() * 1.5, vx: 0.3, vy: -0.15, vz: 0.15, r0: 0.0095, life: 4, c: [1, 0.45, 0.15], a: 1, fade: 1, wob: 2 }));
    this.stamp(L, E); const charge = this.sea ? L.mons.find((m) => m.state === 'surge') : null, sea = [L.zone === 1 ? 1 : 0, charge ? Math.min(1, charge.t / 1.9) : 0, L.zap === undefined ? 0 : clamp(1 - (t - L.zap) / 0.45, 0, 1), this.sea ? 1 : 0];

    // Camera
    const d0 = (p.x + p.y) * 0.61237;
    const n16 = 1 + (this.tick % 24), jit = [halton(n16, 2) - 0.5, halton(n16, 3) - 0.5], old = this.eye, pan = old ? [(old[0] - cx) * sx * 0.5, (old[1] - cy) * sy * 0.5] : [9, 9]; if (!old || old[2] !== sx || old[3] !== sy || old[4] !== L || Math.abs(pan[0]) + Math.abs(pan[1]) > 0.3) this.keep = false; this.eye = [cx, cy, sx, sy, L];
    const cam = { uCam: [cx - (jit[0] * 2) / (T.w * sx), cy - (jit[1] * 2) / (T.h * sy), sx, sy], uD0: d0, uTime: t % 1000, uFr: this.tick % 61, uFine: T.w / out.w }, lv = { uVis: E.vis, uLevel: [1 / L.w, 1 / L.h] }, res = [T.w, T.h], surf = { uAlb: this.surf.alb, uNrm: this.surf.nrm, uNoise: this.surf.noise };
    const chunk = (c, m = 0) => { if (!c.on) return false; const a = (c.x + 5 - (c.y + 5) - (p.x - p.y)), b = (c.x + c.y + 10 - (p.x + p.y)); return Math.abs(a) < halfW + 10 + m && b < halfH + 14 + m && b > -halfH - 10 - m; };
    const buf = this.upload();

    const bn = this.bounce?.ready ? this.bounce : null, air = airOf(L);
    // Little moves in town, so some of the work takes turns there: light rays and glow on one frame, the shadows of the lamps on the next. Nobody sees that they are a sixtieth of a second old, and what it saves goes into a sharper picture
    const turn = L.town && this.keep && !this.cast, odd = Boolean(this.tick & 1), swap = this.keep && !this.cast && Boolean(Q.bounce); this.cast = false; // down the mine only the rays and the glow swap, and only on Ultra

    const mood = L.zone === 2 ? { uSky: nth(L.floor) ? [0.04, 0.038, 0.066] : [0.036, 0.046, 0.066], uSide: nth(L.floor) ? [0.04, 0.026, 0.04] : [0.028, 0.032, 0.04], uVoid: [0.008, 0.01, 0.014] } : L.town ? { uSky: [0.05, 0.072, 0.082], uSide: [0.066, 0.042, 0.058], uVoid: [0.014, 0.024, 0.024] } : L.slum ? { ...SLUMS[L.like - 1] } : L.zone === 3 && !nth(L.floor) ? { ...SEAM[L.like - 13] } : L.zone === 4 && !nth(L.floor) ? { ...KETTLE[L.like - 17] } : [null, { uSky: [0.052, 0.058, 0.072], uSide: [0.04, 0.034, 0.03], uVoid: [0.012, 0.012, 0.016] }, { uSky: [0.05, 0.06, 0.068], uSide: [0.036, 0.038, 0.034], uVoid: [0.01, 0.014, 0.014] }, { uSky: [0.062, 0.046, 0.062], uSide: [0.052, 0.03, 0.034], uVoid: [0.02, 0.008, 0.014] }, { uSky: [0.064, 0.046, 0.044], uSide: [0.058, 0.032, 0.024], uVoid: [0.022, 0.009, 0.006] }, { uSky: [0.05, 0.044, 0.074], uSide: [0.056, 0.026, 0.04], uVoid: [0.016, 0.006, 0.02] }, { uSky: [0.04, 0.066, 0.066], uSide: [0.026, 0.044, 0.04], uVoid: [0.006, 0.016, 0.016] }, { uSky: [0.05, 0.068, 0.061], uSide: [0.036, 0.046, 0.036], uVoid: [0.007, 0.015, 0.012] }, { uSky: [0.034, 0.063, 0.058], uSide: [0.024, 0.048, 0.036], uVoid: [0.004, 0.018, 0.014] }, { uSky: [0.036, 0.057, 0.071], uSide: [0.028, 0.04, 0.05], uVoid: [0.005, 0.014, 0.02] }, { uSky: [0.04, 0.05, 0.075], uSide: [0.046, 0.026, 0.046], uVoid: [0.012, 0.006, 0.02] }][nth(L.floor) ? (sea[0] ? 10 : 5) : sea[0] ? L.like + 1 : L.like] || { uSky: [0.05, 0.055, 0.07], uSide: [0.04, 0.034, 0.03], uVoid: [0.012, 0.012, 0.016] };
    if (!L.town) for (const k of ['uSky', 'uSide']) mood[k] = mood[k].map((v) => v * 1.75 * (0.42 + 0.58 * Math.min(1, power(L)))); // with the power off, what light there is comes from you and from what burns
    const table = folk?.finish(fx.lights, mood.uSky); // before the pass begins: sending it halfway through makes the graphics card stop and start again
    // 1 surfaces
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LESS); gl.disable(gl.CULL_FACE); x.bind(T.g); gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]); gl.clearBufferfv(gl.COLOR, 1, [0, 0, 1, 0]); gl.clearBufferfv(gl.COLOR, 2, [0, 0, 0, 0]); gl.clearBufferfv(gl.COLOR, 3, [0, 0, 0, 0]); gl.clearBufferfv(gl.DEPTH, 0, [1]);
    x.use(this.p.model, { ...cam, ...lv, ...surf }); this.models(buf, !Q.lo, false); if (folk) { x.use(folk.model, { ...cam, ...lv, ...surf, ...table }); this.models(buf, !Q.lo, true); } // the finer shader costs too much to use for every crate
    const mesh = (m) => { gl.bindVertexArray(m.vao); for (const c of m.chunks) if (chunk(c)) { gl.drawElements(gl.TRIANGLES, c.count, gl.UNSIGNED_INT, c.first * 4); this.tris += c.count / 3; } }; const deep = lungs && this.shape; if (deep) { deep.set(placeOf(L), this.surf); x.bind(T.g); gl.enable(gl.DEPTH_TEST); } x.use(deep ? deep.wall : this.p.wall, { ...cam, ...lv, ...surf, ...deep?.onWall, uDeep: sea[0], uPower: power(L), uMain: L.psi >= 0 ? pipeHue(L.whistle > 0 || L.steam > 0 ? 100 : L.psi) : [0, 0, 0] }); mesh(E.wall); if (E.top) mesh(E.top); x.use(deep ? deep.floor : this.p.floor, { ...cam, ...lv, ...surf, uBlood: E.blood.tex[0], uCoat: air.coat, uWet: air.pools + (L.slum ? (L.town ? 0.07 : 0.1) : sea[0] ? 0.04 : L.zone === 2 ? -0.3 : L.zone === 4 ? -0.12 : L.like === 3 ? 0.05 : 0.015), uHall: L.zone === 2 ? 1 : L.zone === 4 ? 2 : 0, uUnder: this.under(L, t), uWater: E.water, uSea: sea, uLay: sea[0] ? [21, 2, 22, 20] : L.zone === 2 ? [0, 29, 25, 26] : L.zone === 4 ? [34, 3, 20, 2] : L.slum ? [31, 2, 4, 30] : [0, 2, 4, 5], ...deep?.onFloor }); mesh(E.floor);

    // 2 shadows
    const mid = d0 / 1.22474, all = fx.lights.filter((l) => l.c[0] + l.c[1] + l.c[2] > 0.02 && near(l, l.r * 0.75)), casters = all.filter((l) => l.shadow).sort((a, b) => (b.shadow - a.shadow) || Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)).slice(0, Q.shadows); if (!(turn && !(this.tick & 1) && this.sameLamps(casters))) this.shadows(casters, E, L); this.cast = casters;
    if (L.town && !(swap && this.tick % 3)) this.moon(E, L); // the moon stands still, and what little of it gets under the roof is soft: on Ultra every third frame does, which pays for the finer people

    // 3 light
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false); const G4 = { g0: T.g.tex[0], g1: T.g.tex[1], g2: T.g.tex[2], gz: T.g.depth };
    x.bind(T.ao); if (Q.ao) { x.use(this.p.ao, { ...cam, ...G4, uPx: [2 / T.w, 2 / T.h] }); x.full(); } else { gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    bn?.size(T.w, T.h, L.town); 
    const set = new Set(casters), plain = all.filter((l) => !set.has(l)), ld = this.ld ||= new Float32Array(8 * 512); plain.length = Math.min(plain.length, 512); plain.forEach((l, i) => ld.set([l.x, l.y, l.z, l.r, ...l.c, l.fog], i * 8));
    if (lungs) { // the air moves on one frame and is drawn on the next, together with the light that bounces
      lungs.size((halfW * Z * 0.7071) / this.wide, (halfH * Z * 0.7071) / this.wide); lungs.due += dt; if (odd || !lungs.now) { const pushed = stirs(G, seen, near, lungs.was, lungs.due, fx.blasts), k = L.zone === 2 ? this.shine * 0.45 : 0; lungs.step(L, haze, p, lungs.due, t % 1000, pushed, E.water, this.surf.noise, mood.uSky.map((v, i) => v + STRIPS[i] * k), (lamp, sharp, grid) => { x.use(lamp, grid); this.quads(this.ltVao, ld, plain.length); x.use(sharp, { ...grid, uAtlas: this.atlas.depth }); gl.bindVertexArray(x.empty); for (const l of casters) { x.set({ uL: [l.x, l.y, l.z, l.r], uLC: [...l.c, l.fog], uSlot: l.slot, uSpread: l.spread }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } }); lungs.due = 0; }
    }
    const glow = bn?.run(cam, T.g, J[1 - (this.tick & 1)], pan, this.keep, air, swap && odd, lungs && ((uZ, w, h) => lungs.draw(cam, uZ, w, h, this.surf.noise, fx.hots)));
    x.bind(T.hdr); x.use(lungs ? lungs.base : bn ? bn.base : this.p.base, { ...cam, ...G4, ...glow, uNoise: this.surf.noise, uAO: T.ao.tex[0], uPx: [1 / T.w, 1 / T.h], ...mood, uSunDir: L.town ? [...this.moonDir, 1] : [0, 0, 1, 0], uSunCol: [3.1, 3.3, 2.75], uLid: L.town ? 1 : 0, uGap: GAPS, uSunMap: this.moonMap?.depth || this.atlas.depth, uSun: this.moonM || IDENT, uStrips: E.strips, uLevel: lv.uLevel, uHall: L.zone === 2 ? [...STRIPS, L.glow] : [0, 0, 0, 0], ...deep?.beyond }); x.full();
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    x.use(this.p.light, { ...cam, ...G4, uNoise: this.surf.noise, uRes: res, uFog: 0.0034 * Q.fog }); this.quads(this.ltVao, ld, plain.length);
    const sp = this.shadowLight(this.soft(L.town)); x.use(sp, { ...cam, ...G4, uNoise: this.surf.noise, uRes: res, uFog: 0.0034 * Q.fog, uAtlas: this.atlas.depth }); gl.bindVertexArray(x.empty); for (const l of casters) { x.set({ uL: [l.x, l.y, l.z, l.r], uLC: [...l.c, l.fog], uSlot: l.slot, uSpread: l.spread, uSoft: l.shadow === 2 ? 0.0065 : 0.012, uNear: l.shadow === 2 ? 4 : 0.35 }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }

    // 4 shapes on the ground, energy shield, splats
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); fine?.draw(cam, G4, this.surf.noise, res, (...a) => this.quads(...a), near); if (fx.ground.length) { x.use(this.p.ground, { ...cam, gz: T.g.depth, uNoise: this.surf.noise, uRes: res }); this.quads(this.grVao, new Float32Array(fx.ground.flat()), fx.ground.length); }
    for (const [bx, by, bk, bs, bc] of this.bubbles) { x.use(this.p.shell, { ...cam, ...lv, gz: T.g.depth, uNoise: this.surf.noise, uRes: res }); const m = this.assets.m.shell.hi, d = this.shBuf ||= new Float32Array(NF); d.fill(0); d.set(mat(0, bx, by, 0, bs)); d.set(mat(0, bx, by, 0, bs), 24); d.set([1, 1, 1, 0, 0, 0, 0, 0, ...bc, bk * 1.3], 12); gl.bindBuffer(gl.ARRAY_BUFFER, this.dyn); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STREAM_DRAW); gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT); this.drawOne(m, 0, 1); gl.disable(gl.CULL_FACE); }
    const key = [...all].sort((a, b) => (b.c[0] + b.c[1] + b.c[2]) * (b.shadow ? 2 : 1) - (a.c[0] + a.c[1] + a.c[2]) * (a.shadow ? 2 : 1)).slice(0, 12), lp = this.lpBuf ||= new Float32Array(48), lk = this.lkBuf ||= new Float32Array(48); lp.fill(0); lk.fill(0); key.forEach((l, i) => { lp.set([l.x, l.y, l.z, l.r], i * 4); lk.set([...l.c, 1], i * 4); }); for (let i = key.length; i < 12; i++) lp[i * 4 + 3] = 0.01;
    if (fx.n) { const n = fx.n; x.use(this.p.splat, { ...cam, gz: T.g.depth, uNoise: this.surf.noise, uRes: res, uLP: lp, uLK: lk, uSky: L.zone === 2 ? mood.uSky.map((v, i) => v + STRIPS[i] * this.shine * 0.45) : mood.uSky }); this.quads(this.fxVao, fx.sorted(), n); }

    // 5 join
    gl.disable(gl.BLEND); const cur = J[this.tick & 1], prev = J[1 - (this.tick & 1)]; x.bind(cur); x.use(deep ? deep.join : this.p.join, { uSlow: deep ? deep.beyond.uFar[0] : 1, uT: T.hdr.tex[0], uOld: prev.tex[0], uMv: T.g.tex[3], gz: T.g.depth, uIn: res, uOut: [out.w, out.h], uJit: jit, uPan: pan, uKeep: this.keep ? 1 : 0 }); x.full(); this.keep = true;

    // 6 finish
    const B = T.bloom, gone = this.glowGone ||= [0, 0]; gone[0] += pan[0]; gone[1] += pan[1]; if (!((turn ? odd : swap && !odd) && this.glowOf === B)) { this.glowOf = B; this.glowGone = [0, 0]; for (let i = 0; i < B.length; i++) { const src = i ? B[i - 1] : cur; x.bind(B[i]); x.use(this.p.down, { uT: src.tex[0], uPx: [0.5 / B[i].w, 0.5 / B[i].h], uFirst: i ? 0 : 1 }); x.full(); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = B.length - 1; i > 0; i--) { x.bind(B[i - 1]); x.use(this.p.up, { uT: B[i].tex[0], uPx: [1 / B[i].w, 1 / B[i].h], uK: 0.95 }); x.full(); } gl.disable(gl.BLEND); }
    const sk = this.skBuf ||= new Float32Array(24); sk.fill(0); fx.shocks.slice(0, 6).forEach((s, i) => { const q = this.drawnAt(s.x, s.y, 10), k = s.t / 0.45; sk.set([q.x / this.w, 1 - q.y / this.h, (k * s.r * 1.3 * U * Z) / this.h, s.k ? (1 - k) * Math.min(1, k * 6) * Math.min(1, s.r * 0.45) * s.k : (1 - k) * s.r * 0.6], i * 4); }); const demo = G === this.demo, hurt = demo ? 0 : p.dead ? 0.5 : clamp(p.hurt * 2, 0, 1);
    const F = this.F; x.bind(F || null, this.view.width, this.view.height); const coat = this.coat?.ready ? this.coat : null; x.use(lungs ? lungs.final : coat ? coat.final : this.p.final, { ...(this.coat ? this.coat.of(L) : {}), ...(lungs ? { uHeat: glow.uHeat, uLag: glow.uGone.slice(0, 2), uNoise: this.surf.noise } : {}), uT: cur.tex[0], uPx: [1 / out.w, 1 / out.h], uSharp: 0.55, uGrain: F ? 0 : 0.018, uB: B[0].tex[0], uGone: this.glowGone, uShock: sk, uTint: L.slum ? [1.0, 1.0, 0.99] : sea[0] ? [0.97, 1.01, 0.99] : L.zone === 2 ? [lerp(0.97, 1, L.glow), lerp(0.99, 1.01, L.glow), lerp(1.05, 0.97, L.glow)] : [1.03, 1, 0.96], uLift: L.slum ? [0.003, 0.009, 0.011] : sea[0] ? [0.002, 0.008, 0.011] : [0.004, 0.006, 0.012], uExp: L.town ? 1.35 : 1.6, uHurt: hurt, uSat: p.dead && !demo ? 0.35 : 1.1, uAsp: [this.w / this.h, 1], uCam: [cx, cy, sx, sy], uTime: t % 1000, uPush: 1 / this.push, uLean: [(this.lean.x * Z) / this.w, (-this.lean.y * Z) / this.h] }); x.full();
    if (F) { x.bind(null, this.view.width, this.view.height); x.use(this.p.fit, { uT: F.tex[0], uIn: [F.w, F.h], uOff: this.push === 1 ? rest : [rest[0] * this.push, rest[1] * this.push], uSharp: 0.4 + 0.9 * (1 - F.w / this.view.width), uGrain: 0.018, uTime: t % 1000 }); x.full(); } gl.depthMask(true);
  }

  /** What the player can see, softened at the edges and remembered dimly. */
  fog(L, V, E, dt, p, far) {
    const { w, h } = L, d = E.visData, f = Math.min(1, dt * 7), A = V.lit, B = E.ring ||= new Float32Array(w * h), dim = L.town ? 0.72 : 0.36, soft = (r) => { const k = clamp((r - far + 3) / 3.5, 0, 1); return k * k * (3 - 2 * k) * (1 - dim) * 0.85; }; // what you see fades out over the last few steps, so it has no edge
    let changed = E.visReady !== L; E.visReady = L;
    for (let i = 0; i < w * h; i++) if (L.tiles[i]) { const was = A[i], want = L.explored[i] ? (L.seen[i] ? (far ? 1 - soft(Math.hypot((i % w) + 0.5 - p.x, ((i / w) | 0) + 0.5 - p.y)) : 1) : dim) : 0, next = L.explored[i] ? (Math.abs(want - was) < 0.002 ? want : lerp(was, want, f)) : 0; if (next !== was) { A[i] = next; changed = true; } }
    if (changed) {
      const max8 = (S, x, y, want) => { let m = 0; for (let b = Math.max(0, y - 1); b <= Math.min(h - 1, y + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(w - 1, x + 1); a++) { const j = b * w + a; if (Boolean(L.tiles[j]) === want && S[j] > m) m = S[j]; } return m; };
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; B[i] = L.tiles[i] ? A[i] : max8(A, x, y, true); } for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; let v = B[i]; if (!L.tiles[i] && v === 0) v = max8(B, x, y, false) * (L.town ? 0.75 : 0.4); d[i] = clamp(v, 0, 1) * 255; }
      for (const m of [E.wall, E.floor, E.top]) if (m) for (const c of m.chunks) if (!c.on) { for (let y = Math.max(0, c.y - 1); y < Math.min(h, c.y + 11) && !c.on; y++) for (let x = Math.max(0, c.x - 1); x < Math.min(w, c.x + 11); x++) if (d[y * w + x] > 5) { c.on = true; break; } }
      const { gl } = this; gl.bindTexture(gl.TEXTURE_2D, E.vis.tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RED, gl.UNSIGNED_BYTE, d); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    }
    if (E.sea) this.flood(L, E);
  }
  /** How much of the strips' light reaches each tile, for uStrips. Walls take it from the brightest floor beside them. this.shine is what falls on you. */
  strips(L, E, p) {
    this.shine = 0; if (L.zone !== 2) return; const B = brightness(L), { w, h } = L; this.shine = (E.shine = lerp(E.shine ?? 0, B[(p.y | 0) * w + (p.x | 0)], Math.min(1, this.dt * 6))) * L.glow; if (E.bright === B) return; E.bright = B;
    const d = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = B[y * w + x]; if (!L.tiles[y * w + x]) for (let b = Math.max(0, y - 1); b <= Math.min(h - 1, y + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(w - 1, x + 1); a++) v = Math.max(v, B[b * w + a]); d[y * w + x] = Math.min(1, v) * 255; }
    const { gl } = this; gl.bindTexture(gl.TEXTURE_2D, E.strips.tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RED, gl.UNSIGNED_BYTE, d); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  }
  /** Where the water lies, and how deep. A wall beside it counts as wet, so it runs right up to the foot of it. */
  flood(L, E) {
    if (E.swell === L.swell) return; E.swell = L.swell; const { w, h } = L, d = E.waterData, up = [0, 1, clamp(L.swell, 0, 1), clamp(L.swell - 1, 0, 1)];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; let most = 0, least = 1; for (let b = Math.max(0, y - 1); b <= Math.min(h - 1, y + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(w - 1, x + 1); a++) { const j = b * w + a; if (L.tiles[j]) { const v = up[L.water[j]]; if (v > most) most = v; if (v < least) least = v; } }
      const v = L.tiles[i] ? up[L.water[i]] : most; d[i * 2] = v * 255; d[i * 2 + 1] = Math.min(v, least) * 255;
    }
    const { gl } = this; gl.bindTexture(gl.TEXTURE_2D, E.water.tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RG, gl.UNSIGNED_BYTE, d); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  }
  /** Copies every placed model to the card in one go. */
  upload() { const { gl } = this; let n = 0; for (const l of this.inst.values()) n += l.n; if (!this.big || this.big.length < n * NF) this.big = new Float32Array(Math.max(4096, n * NF * 1.5 | 0)); let o = 0; const at = []; for (const [k, l] of this.inst) if (l.n) { this.big.set(l.a.subarray(0, l.n * NF), o * NF); at.push([k, o, l.n, l.fig]); o += l.n; } gl.bindBuffer(gl.ARRAY_BUFFER, this.dyn); gl.bufferData(gl.ARRAY_BUFFER, this.big, gl.STREAM_DRAW, 0, Math.max(NF, n * NF)); this.count = n; return at; }
  drawOne(m, first, n) { const { gl } = this; gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.dyn); for (let i = 0; i < 9; i++) gl.vertexAttribPointer(5 + i, 4, gl.FLOAT, false, STRIDE, first * STRIDE + i * 16); gl.drawElementsInstanced(gl.TRIANGLES, m.count, m.type, 0, n); this.tris += (m.count / 3) * n; }
  /** figs: only what people and monsters are made of, or only the rest. */
  models(at, all, figs) { for (const [k, o, n, fig] of at) { if (Boolean(fig) !== figs) continue; const tiny = k.endsWith('~'), m = this.assets.m[k] || (tiny && this.assets.m[k.slice(0, -1)]); if (m) this.drawOne(all && !tiny && !DEBRIS.has(k) ? m.hi : m.lo, o, n); } }

  shadows(list, E, L) {
    const { gl, x } = this, A = this.atlas; x.bind(A); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.colorMask(false, false, false, false); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 3); const cells = [[2, 0], [3, 0], [2, 1], [3, 1], [0, 2], [1, 2], [2, 2], [3, 2]], q = A.w / 4; let s = 0; const data = []; let used = 0;
    for (const l of list) { const c = l.shadow === 2 ? [0, 0, 2] : [...cells[s++], 1]; l.slot = [c[0] / 4, c[1] / 4, c[2] / 4, c[2] / 4]; l.rect = [c[0] * q, c[1] * q, c[2] * q]; l.spread = Math.min(4.2, (l.r * 0.96) / l.z); l.draws = []; for (const [k, v] of this.inst) { if (!v.n || k.endsWith('~')) continue; const first = used; for (let i = 0; i < v.n; i++) { const o = i * NF; if (Math.abs(v.a[o + 3] - l.x) > l.r + 0.7 || Math.abs(v.a[o + 7] - l.y) > l.r + 0.7) continue; if (k === 'lamp' && Math.hypot(v.a[o + 3] - l.x, v.a[o + 7] - l.y) < 0.3) continue; for (let j = 0; j < 12; j++) data.push(v.a[o + j]); used++; } if (used > first) l.draws.push([k, first, used - first]); } }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.sdyn); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data.length ? data : 12), gl.STREAM_DRAW);
    for (const l of list) { gl.viewport(l.rect[0], l.rect[1], l.rect[2], l.rect[2]); const u = { uL: [l.x, l.y, l.z, l.r], uSpread: l.spread, uIsSun: 0 }; x.use(this.p.shLevel, u); gl.bindVertexArray(E.wall.vao); for (const c of E.wall.chunks) if (c.on && c.x < l.x + l.r && c.x + 10 > l.x - l.r && c.y < l.y + l.r && c.y + 10 > l.y - l.r) gl.drawElements(gl.TRIANGLES, c.count, gl.UNSIGNED_INT, c.first * 4); x.use(this.p.shModel, u); this.shadowModels(l.draws, this.sdyn, 48); }
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.colorMask(true, true, true, true);
  }
  /** Whether last frame's shadows still fit these lamps. The hero's own lantern walks along, so it stays where its shadows were drawn from for that one frame. */
  sameLamps(list) {
    const was = this.cast; if (!was || was.length !== list.length || !list.every((l, i) => was[i].slot && l.shadow === was[i].shadow && l.r === was[i].r && (l.shadow === 2 || (l.x === was[i].x && l.y === was[i].y && l.z === was[i].z)))) return false;
    list.forEach((l, i) => { const { x, y, z, slot, rect, spread } = was[i]; Object.assign(l, { x, y, z, slot, rect, spread }); }); return true;
  }
  shadowModels(draws, buf, stride) { const { gl } = this; for (const [k, first, n] of draws) { const m = this.assets.m[k]?.lo; if (!m) continue; gl.bindVertexArray(m.shadow); gl.bindBuffer(gl.ARRAY_BUFFER, buf); for (let i = 0; i < 3; i++) gl.vertexAttribPointer(5 + i, 4, gl.FLOAT, false, stride, first * stride + i * 16); gl.drawElementsInstanced(gl.TRIANGLES, m.count, m.type, 0, n); } }
  /** Moonlight over the town. */
  moon(E, L) {
    const { gl, x } = this; if (!this.moonMap) this.moonMap = x.target(2048, 2048, [], { depth: 'd24', compare: true });
    const D = this.moonDir = norm([-0.52, 0.34, 0.78]), R = norm(cross([0, 0, 1], D)), Up = cross(D, R), c = [L.w / 2, L.h / 2, 0.6], e = 19, r = 26, dot = (a) => -(a[0] * c[0] + a[1] * c[1] + a[2] * c[2]); this.moonM = new Float32Array([R[0] / e, Up[0] / e, -D[0] / r, 0, R[1] / e, Up[1] / e, -D[1] / r, 0, R[2] / e, Up[2] / e, -D[2] / r, 0, dot(R) / e, dot(Up) / e, -dot(D) / r, 1]);
    x.bind(this.moonMap); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.colorMask(false, false, false, false); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3); const u = { uIsSun: 1, uSun: this.moonM }; x.use(this.p.shLevel, u); gl.bindVertexArray(E.wall.vao); for (const k of E.wall.chunks) gl.drawElements(gl.TRIANGLES, k.count, gl.UNSIGNED_INT, k.first * 4); x.use(this.p.shModel, u); let o = 0; const at = []; for (const [k, l] of this.inst) if (l.n) { at.push([k, o, l.n]); o += l.n; } this.shadowModels(at, this.dyn, STRIDE); gl.disable(gl.POLYGON_OFFSET_FILL); gl.colorMask(true, true, true, true);
  }
  /** How often each spot is looked up in a lamp's shadows. In town the frames that are joined smooth it out just as well with fewer. */
  soft(town) { return town ? Math.min(9, this.Q.taps) : this.Q.taps; }
  shadowLight(taps) { let p = this.shadowP.get(taps); if (!p) this.shadowP.set(taps, p = this.x.program(S.LIGHT_VS, S.LIGHT_FS, `#define SHADOW\n#define TAPS ${taps}`)); return p; }

  /** Blood and scorch marks soak into the floor for good. */
  stamp(L, E) {
    const add = []; for (const d of L.decals) { if (E.stat.has(d) || E.stains.has(d)) continue; E.stains.add(d); const c = lin(d.c), dark = c[0] + c[1] + c[2] < 0.02, k = Math.min(1, 0.13 / Math.max(...c, 0.001)), col = c.map((v) => Math.sqrt(v * k)); for (let i = 0; i < (dark ? 1 : 4); i++) { const a = d.a + i * 1.9, q = i ? d.s * (0.4 + hash(d.a + i) * 0.55) : 0; add.push(d.x + Math.cos(a) * q, d.y + Math.sin(a) * q, d.s * (dark ? 1.15 : i ? 0.32 + hash(d.a * 3 + i) * 0.3 : 0.72), hash(d.a * 7 + i), ...col, dark ? 0.85 : 0.95); } } if (!add.length) return;
    const { gl, x } = this; x.bind(E.blood); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); x.use(this.p.stamp, { uLevel: [1 / L.w, 1 / L.h], uNoise: this.surf.noise }); this.quads(this.stVao, new Float32Array(add), add.length / 8);
  }

  muzzle(G, pose, dt) {
    const p = G.p, own = p.fxOwn ||= { hand: {}, pack: {}, step: 0 }, { fx } = this, w = pose.weapon, act = p.act, c = Math.cos(p.face), s = Math.sin(p.face), H = pose.hand, D = pose.dir, k = 1.06, wx = (f, y) => p.x + (f * c - y * s) * k, wy = (f, y) => p.y + (f * s + y * c) * k, gun = w === 'rifle' || w === 'shotgun' || w === 'pistol', len = { rifle: 0.36, shotgun: 0.36, pistol: 0.18, focus: 0.1, tool: 0.4 }[w] || 0;
    if (gun && act && act.t >= act.fireAt && act.t < act.fireAt + 0.07 && act.look !== 'cast') { const f = H[0] + D[0] * len, y = H[1] + D[1] * len, z = (H[2] + D[2] * len + 0.03) * k, x0 = wx(f, y), y0 = wy(f, y), b = w === 'shotgun' ? 1.6 : 1; for (let i = 0; i < 4; i++) { const q = p.face + (Math.random() - 0.5) * (i ? 1.3 : 0.1), l = (i ? 0.06 : 0.15) * b; fx.splat(x0 + Math.cos(q) * l, y0 + Math.sin(q) * l, z + (Math.random() - 0.5) * 0.05, 0.034 * b, [1, 0.72, 0.32], 2.6, { ax: Math.cos(q) * l, ay: Math.sin(q) * l }); } fx.splat(x0, y0, z, 0.11 * b, [1, 0.5, 0.15], 1.3); this.lamp(x0, y0, z + 0.2, 4.2 * b, [1, 0.68, 0.34], 20 * b, 1); if (act._mz !== act.t) { act._mz = act.t; fx.part({ x: x0, y: y0, z, vx: c * 0.9, vy: s * 0.9, vz: 0.3, drag: 3, r0: 0.04, r1: 0.18, life: 0.55, c: [0.24, 0.23, 0.22], a: 0.32, lit: 1, noise: 0.5 }); if (!act._sh) { act._sh = 1; fx.part({ x: wx(0.15, 0.1), y: wy(0.15, 0.1), z: 0.75, vx: -s * -1.1 + (Math.random() - 0.5), vy: c * -1.1 + (Math.random() - 0.5), vz: 2.2, g: 9, r0: 0.011, life: 0.9, c: [1, 0.72, 0.3], a: 1.6, streak: 0.012, bounce: 1, lit: 1 }); } } }
    if (pose.tips && p.beats >= 1) { const q = Math.min(1, p.beats / 10); pose.tips.forEach(([h, d], i) => { const f = h[0] + d[0] * 0.27, y = h[1] + d[1] * 0.27, z = (h[2] + d[2] * 0.27) * k, x0 = wx(f, y), y0 = wy(f, y); if (q > 0.35) fx.splat(x0, y0, z, 0.03 + q * 0.045, [1, 0.36, 0.08], (q - 0.3) * 1.5); fx.every(i ? own.pack : own.hand, q * q * 16, dt, () => fx.part({ x: x0, y: y0, z, vx: (Math.random() - 0.5) * 1.1, vy: (Math.random() - 0.5) * 1.1, vz: 0.4 + Math.random() * 0.8, g: 5, r0: 0.0105, life: 0.3 + Math.random() * 0.3, c: [1, 0.5, 0.14], a: 2.4, streak: 0.02 })); }); } // beats: the hotter, the more sparks
    if (w === 'focus' || w === 'tool') { const f = H[0] + D[0] * len * 0.8, z = (H[2] + D[2] * len * 0.8 + 0.03) * k, x0 = wx(f, H[1]), y0 = wy(f, H[1]), el = lin(w === 'focus' ? { ember: '#ff8a3c', immolate: '#ff8a3c', flare: '#ff8a3c', shard: '#8adcff', nova: '#8adcff', barrier: '#8adcff' }[act?.id] || '#c9a2ff' : '#9dffe0'), q = act ? Math.sin(Math.min(1, act.t / act.dur) * Math.PI) : 0; fx.splat(x0, y0, z, 0.07 + q * 0.09, el, (w === 'focus' ? 0.45 : 0.25) + q * 1.7); this.lamp(x0, y0, z + 0.15, 2 + q * 2, el, 2.2 + q * 11, 0.7); if (q > 0.1 || w === 'focus') fx.every(own.hand, 6 + q * 60, dt, () => { const a = Math.random() * 6.28, r = 0.05 + q * 0.14; fx.part({ x: x0 + Math.cos(a) * r, y: y0 + Math.sin(a) * r, z: z + (Math.random() - 0.5) * r, vx: -Math.cos(a) * r * 2, vy: -Math.sin(a) * r * 2, vz: 0.25, r0: 0.011, life: 0.45, c: el, a: 1.9, fade: 1 }); }); }
    if (G.hero.cls === 'marine' && p.moving && G.hero.equip.chest) fx.every(own.pack, 7, dt, (y = Math.random() < 0.5 ? 0.107 : -0.107) => fx.part({ x: wx(-0.2, y), y: wy(-0.2, y), z: 0.93, vx: -c * 0.3, vy: -s * 0.3, vz: 0.55, r0: 0.035, r1: 0.14, life: 0.7, c: [0.16, 0.15, 0.15], a: 0.22, lit: 1, noise: 0.45 }));
    if (p.moving) { const st = Math.floor(p.walk / Math.PI); if (st !== own.step) { own.step = st; if (this.sea && G.level && wetAt(G.level, p.x, p.y)) for (let i = 0; i < 7; i++) { const a = Math.random() * 6.28; fx.part({ x: p.x + Math.cos(a) * 0.14, y: p.y + Math.sin(a) * 0.14, z: 0.04, vx: Math.cos(a) * 0.9 + c * 0.6, vy: Math.sin(a) * 0.9 + s * 0.6, vz: 0.9 + Math.random() * 0.9, g: 7, r0: 0.014, life: 0.4, c: [0.4, 0.68, 0.66], a: 0.9, streak: 0.03 }); } else for (let i = 0; i < 3; i++) fx.part({ x: p.x + (Math.random() - 0.5) * 0.25, y: p.y + (Math.random() - 0.5) * 0.25, z: 0.04, vx: -c * 0.3 + (Math.random() - 0.5) * 0.4, vy: -s * 0.3 + (Math.random() - 0.5) * 0.4, vz: 0.12, r0: 0.05, r1: 0.18, life: 0.6, c: [0.2, 0.17, 0.14], a: 0.2, lit: 1, noise: 0.5 }); } }
  }
  flames(q) { const { fx } = this, c = Math.cos(q.face), s = Math.sin(q.face); this.folk?.burn(q.x + c * 1.7, q.y + s * 1.7, 1.4, this.dt * 1.2); fx.every(q, 90, this.dt, () => { const a = q.face + (Math.random() - 0.5) * 0.45, v = 4.5 + Math.random() * 2.5; fx.part({ x: q.x + c * 0.34, y: q.y + s * 0.34, z: 0.39, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: (Math.random() - 0.3) * 0.7, drag: 2.4, r0: 0.05, r1: 0.26, life: 0.35 + Math.random() * 0.25, c: [1, 0.42, 0.1], c1: [0.8, 0.08, 0.01], a: 1.5, noise: 0.42 }); }); this.lamp(q.x + c, q.y + s, 0.7, 4.4, [1, 0.42, 0.12], 17, 1); }
  /** The Employee of the Month wears its award: three gold stars that circle it. */
  stars(m, t) { const k = m.def.size, r = 0.46 * k + 0.22; for (let i = 0; i < 3; i++) { const a = t * 1.5 + i * 2.0944; this.put('award', mat(t * 2.4 + i, m.x + Math.cos(a) * r, m.y + Math.sin(a) * r, 0.42 * k + 0.12 + Math.sin(t * 2.2 + i * 2) * 0.05, 0.85)); } this.lamp(m.x + 0.2, m.y + 0.2, 0.9 * k, 2.8, [1, 0.78, 0.25], 2.6, 0.5); }
  aura(m, t, dt) {
    const { fx } = this, d = m.def, k = d.size, c = lin(d.glow);
    if (m.elite || d.unique) {
      // Gold for a leader, blue for a champion, and motes in the colour of every affix it has
      const e = m.elite === 2 || d.unique ? [1, 0.55, 0.1] : [0.16, 0.34, 1], own = m.mods.map((q) => lin(ELITE_MODS[q].color)); fx.shape(6, m.x, m.y, 0.04, 0.42 * k + 0.12, e, 0.3); this.lamp(m.x + 0.1, m.y + 0.1, 0.35, 2.4, own[0] || e, 2.6, 0.6);
      own.forEach((q, i) => { const a = t * 1.6 + (i / own.length) * 6.28, r = 0.42 * k + 0.2; fx.splat(m.x + Math.cos(a) * r, m.y + Math.sin(a) * r, 0.16 + Math.sin(t * 3 + i) * 0.05, 0.04, q, 2.6, { ax: -Math.sin(a) * 0.07, ay: Math.cos(a) * 0.07 }); fx.splat(m.x + Math.cos(a - 0.35) * r, m.y + Math.sin(a - 0.35) * r, 0.14, 0.026, q, 1.2, { ax: -Math.sin(a - 0.35) * 0.1, ay: Math.cos(a - 0.35) * 0.1 }); });
      fx.every(m, 9, dt, () => { const a = Math.random() * 6.28, r = 0.45 * k; fx.part({ x: m.x + Math.cos(a) * r, y: m.y + Math.sin(a) * r, z: 0.05, vz: 0.5 + Math.random() * 0.6, r0: 0.015, life: 0.9, c: own.length ? own[Math.floor(Math.random() * own.length)] : e, a: 2, fade: 1 }); });
      if (m.state !== 'sleep') for (const q of m.mods) { const o = ELITE_MODS[q]; if (o.aura) fx.shape(6, m.x, m.y, 0.04, o.aura, lin(o.color), 0.13 + Math.sin(t * 2.4) * 0.03); }
    } else if (m.kin) { fx.shape(6, m.x, m.y, 0.04, 0.38 * k + 0.08, [1, 0.5, 0.1], 0.13); const c0 = m.mods[0] && lin(ELITE_MODS[m.mods[0]].color); if (c0) fx.every(m, 3, dt, () => fx.part({ x: m.x + (Math.random() - 0.5) * 0.5, y: m.y + (Math.random() - 0.5) * 0.5, z: 0.05, vz: 0.6, r0: 0.013, life: 0.8, c: c0, a: 1.6, fade: 1 })); }
    if (m.ward > 0) { this.bubbles.push([m.x, m.y, 0.9, k, [1, 0.8, 0.3]]); this.lamp(m.x + 0.3, m.y + 0.3, 1, 2.8, [1, 0.8, 0.36], 5, 0.5); }
    if (d.round && m.state !== 'sleep') this.torch(this.floor, m);
    if (this.wards && m.state !== 'sleep' && warded(this.wards, m)) { fx.shape(5, m.x, m.y, 0.05, 0.4 * k + 0.1, [1, 0.8, 0.42], 0.55); fx.splat(m.x, m.y, 0.5 * k, 0.3 * k, [1, 0.78, 0.4], 0.09, { az: 0.2 * k }); }
    if (d.look === 'contractor' && m.state !== 'sleep') { // its headlamps, what the engine puts out, and gold on rock
      const f = m.face, C = Math.cos(f), S0 = Math.sin(f), hard = m.state === 'aim' || m.state === 'rush' || m.state === 'stuck', b = m._bit || [m.x + C * 1.6, m.y + S0 * 1.6, 0.6]; this.lamp(m.x + C * 2, m.y + S0 * 2, 1.3, 5, [1, 0.86, 0.55], 8, 1); this.lamp(m.x - C * 1, m.y - S0 * 1, 0.8, 3, [1, 0.35, 0.1], m.state === 'stuck' ? 9 + Math.sin(t * 12) * 3 : 3.5, 0.8);
      for (const s of [-1, 1]) fx.every(s > 0 ? d : d.name, hard ? 13 : 7, dt, () => fx.part({ x: m.x - C * 0.66 - S0 * 0.26 * s, y: m.y - S0 * 0.66 + C * 0.26 * s, z: 1.46, vx: 0.1, vy: -0.05, vz: 1, r0: 0.09, r1: 0.4, life: 1.5, c: [0.05, 0.045, 0.045], a: 0.48, lit: 1, noise: 0.55 }));
      if (hard) { this.lamp(b[0], b[1], b[2] + 0.2, 2.6, [1, 0.7, 0.25], 7 + Math.sin(t * 40) * 2, 0.6); fx.every(d.title, 60, dt, () => { const a = f + (Math.random() - 0.5) * 2.6 + (m.state === 'stuck' ? 3.14 : 0), v = 1.5 + Math.random() * 3; fx.part({ x: b[0], y: b[1], z: b[2], vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 0.5 + Math.random() * 3, g: 8, r0: 0.012, life: 0.3 + Math.random() * 0.5, c: [1, 0.66, 0.2], a: 2.8, streak: 0.045, bounce: 1 }); }); }
    }
    if (d.look === 'foreman' && m.state !== 'sleep') { this.lamp(m.x + Math.cos(m.face) * 1.15, m.y + Math.sin(m.face) * 1.15, 0.75, 4.2, [1, 0.3, 0.09], 5 + Math.sin(t * 7) * 1.2, 1); const a = m.face, X = m.x - Math.cos(a) * 0.48, Y = m.y - Math.sin(a) * 0.48; fx.every(d, 14, dt, () => fx.part({ x: X + (Math.random() - 0.5) * 0.4, y: Y + (Math.random() - 0.5) * 0.4, z: 2.35, vx: 0.1, vy: -0.05, vz: 1, r0: 0.1, r1: 0.42, life: 1.5, c: [0.05, 0.045, 0.045], a: 0.5, lit: 1, noise: 0.55 })); fx.every(d.name, 10, dt, () => fx.part({ x: X, y: Y, z: 2.3, vx: (Math.random() - 0.5) * 0.7, vy: (Math.random() - 0.5) * 0.7, vz: 1.4, r0: 0.014, life: 0.9, c: [1, 0.4, 0.1], a: 2.4, wob: 1 })); } else if (d.look === 'officer' && m.state !== 'sleep') { // a lamp on its hat, water running off it, and the charge building
      const f = m.face, L = m._lamp || [m.x, m.y, 2], q = m.state === 'surge' ? Math.min(1, m.t / 1.9) : 0; this.lamp(m.x + Math.cos(f) * 1.3, m.y + Math.sin(f) * 1.3, 1.1, 4.6, [1, 0.86, 0.55], 7, 1); fx.splat(L[0] + Math.cos(f) * 0.24, L[1] + Math.sin(f) * 0.24, L[2] + 0.14, 0.07, [1, 0.88, 0.6], 1.1); fx.every(d, 12, dt, () => fx.drip(m.x + (Math.random() - 0.5) * 0.7, m.y + (Math.random() - 0.5) * 0.7, 0.6 + Math.random() * 0.9));
      if (q > 0) { this.lamp(m.x + 0.3, m.y + 0.3, 1.6, 7, [0.4, 0.72, 1], 8 + q * 26, 1); for (let i = 0; i < 1 + q * 4; i++) { const a = Math.random() * 6.28, r = 0.5 + Math.random() * 0.7 * q; fx.bolt(m.x, m.y, 0.6 + Math.random() * 1.6, m.x + Math.cos(a) * r, m.y + Math.sin(a) * r, 0.05, [0.45, 0.75, 1], 0.013, Math.random() * 99, 0.12, 1.2 + q); } }
    } else if (d.look === 'angler') { const l = m._lure; if (l) { this.lamp(l[0] + Math.cos(m.face) * 0.5, l[1] + Math.sin(m.face) * 0.5, l[2], 4.4, [1, 0.62, 0.2], 6, 1); fx.splat(l[0], l[1], l[2], 0.1, [1, 0.62, 0.2], 0.8, { soft: 0.5 }); } } else if (d.look === 'jelly') {
      const q = m.state === 'wind' ? Math.min(1, m.t / d.wind) : 0, z = 0.85 * k; this.lamp(m.x + 0.1, m.y + 0.1, z, 2.6 + q * 1.6, c, 3 + q * 9, 1); if (Math.random() < 0.05 + q * 0.7) { const a = Math.random() * 6.28, r = 0.2 + Math.random() * 0.25; fx.bolt(m.x, m.y, z, m.x + Math.cos(a) * r, m.y + Math.sin(a) * r, z - 0.2 - Math.random() * 0.5, c, 0.008, Math.random() * 99, 0.06, 1.1); }
    } else if (d.look === 'clutch') this.lamp(m.x + 0.25, m.y + 0.25, 0.6 * k, 2.6 * k, c, 3, 0.7); else if (d.look === 'sac' || d.look === 'spitter' || d.look === 'bloater') this.lamp(m.x + 0.3, m.y + 0.3, 0.5 * k, 1.9 * k, c.map((v) => v * 0.8 + 0.12), 1.3, 0.5);
    if (m.frozen > 0) fx.every(m, 5, dt, () => fx.part({ x: m.x + (Math.random() - 0.5) * 0.5, y: m.y + (Math.random() - 0.5) * 0.5, z: Math.random() * 0.8, vz: -0.1, r0: 0.06, r1: 0.16, life: 0.9, c: [0.4, 0.55, 0.65], a: 0.22, lit: 1, noise: 0.4, fade: 1 })); if (m.stun > 0) for (let i = 0; i < 3; i++) { const g = t * 6 + i * 2.1; fx.splat(m.x + Math.cos(g) * 0.22, m.y + Math.sin(g) * 0.22, 1.15 * k, 0.026, [1, 0.8, 0.2], 2.2); }
    if (m.state === 'wind' && d.ranged && !d.throws) { const q = m.t / d.wind, a = m.face; fx.splat(m.x + Math.cos(a) * 0.35, m.y + Math.sin(a) * 0.35, 0.65, 0.05 + q * 0.07, c, q * 1.8, { noise: 0.2, seed: (t * 2) % 1 }); }
  }
}

const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const IDENT = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const norm = (v) => { const l = Math.hypot(...v); return v.map((a) => a / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const CHIP_HUE = ['#c9c2b2', '#ff9a5c', '#7fd8ff', '#c9a2ff', '#9be564', '#ffd76a', '#ff6a7a', '#6affd8', '#ffffff', '#ff5ca8', '#ffb000', '#ff3b30'], RARE = { magic: '#6a8cff', rare: '#ffe45c', set: '#3fdc5a', unique: '#ffb040' };
/** What has models of its own in tiers 5 to 7. */
const BEST = /^(pistol|rifle|shotgun|blade|hammer|pick|focus|tool|shield|relay|helm|chest|gloves|belt|boots)$/;
/** Which model stands for an item, and in what colours. */
export function itemModel(it, rank = 0, have = null) {
  if (it.chip) { const c = CHIP_HUE[rank] || '#7fd8ff'; return ['chip', { tint: lin('#7a828a'), glow: lin(c) }]; } if (it.relic) return [it.relic === 'transfer' ? 'order' : 'notes', { tint: lin(RELICS[it.relic].color), glow: lin(RELICS[it.relic].color) }];
  const b = BASES[it.base], hi = b.tier > 1 || (b.tier === undefined && +it.base.slice(-1) > 2), o = gearLook(it); if (b.type === 'implant' || b.type === 'module') { o.glow = lin(RARE[it.rarity] || '#8df0ff'); o.tint = lin('#8a929c'); }
  if (b.type === 'focus' && it.rarity !== 'unique' && it.rarity !== 'set' && !(+it.base.slice(-1) > 4)) o.glow = lin(['#8fc0ff', '#5cc8ff', '#ff9a5c', '#b87bff'][+it.base.slice(-1) - 1] || '#b87bff');
  if (+it.base.slice(-1) > 4 && BEST.test(b.type)) return !have || have([it.base]) ? [it.base, o] : itemModel({ ...it, base: `${b.type}4` }, rank);
  const two = { pistol: 1, rifle: 1, shotgun: 1, blade: 1, hammer: 1, focus: 1, tool: 1, pick: 1, shield: 1 }; const n = b.type === 'tool' ? `tool${Math.min(4, +it.base.slice(-1) || 1)}` : two[b.type] ? `${b.type}${hi ? 3 : 1}` : b.type === 'helm' || b.type === 'chest' ? `${b.type}${+it.base.slice(-1) > 1 ? 2 : 1}` : b.type; return [n, o];
}
