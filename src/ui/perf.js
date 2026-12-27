// How fast the game runs on this computer: a small display while you play, and a benchmark that is the same everywhere.
import { Game } from '../game/world.js';
import { createHero } from '../game/hero.js';
import { RUNGS } from '../render/pace.js';
import { settings } from '../core/save.js';
import { seeded } from '../core/util.js';

const $ = (id) => document.getElementById(id), big = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : `${n}`), esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
/** 'ANGLE (Apple, ANGLE Metal Renderer: Apple M4, Unspecified Version)' is an Apple M4. */
export const cardName = (raw) => { const m = /^ANGLE \([^,]+, (.*)\)$/.exec(raw || ''); return (m ? m[1].replace(/, [^,]*$/, '') : raw || 'Unknown').replace(/^ANGLE Metal Renderer: /, '').replace(/\s*\(0x[0-9a-f]+\)/i, '').replace(/ Direct3D.*$/, '').trim(); };
export function card(r) { if (!r?.gl) return `Classic 2D, painted by the ${r?.byHand ? 'processor, which is quicker here' : 'graphics card'}`; const e = r.gl.getExtension('WEBGL_debug_renderer_info'); return cardName(r.gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : r.gl.RENDERER)); }
/** Frames a second, and what they fall to in the slowest hundredth of all frames, which is what feels like stutter. list: how long each frame took, in ms. */
export function summary(list) {
  if (!list.length) return { fps: 0, low: 0, worst: 0 }; const s = [...list].sort((a, b) => b - a), n = Math.max(1, Math.round(s.length / 100)), mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  return { fps: 1000 / mean(s), low: 1000 / mean(s.slice(0, n)), worst: s[0] };
}

const KEEP = 600;
export class Perf {
  constructor() { this.ms = []; this.rules = []; this.draw = []; this.t = 0; }
  /** After every frame. ms: since the one before. rules and draw: the script's share of it. */
  frame(ms, rules, draw, r, G) {
    if (ms < 1000) for (const [k, v] of [['ms', ms], ['rules', rules], ['draw', draw]]) { this[k].push(v); if (this[k].length > KEEP) this[k].shift(); }
    const el = $('perf'); if (el.hidden === Boolean(settings.perf)) { el.hidden = !settings.perf; this.t = 0; } if (!settings.perf || (this.t -= ms) > 0) return; this.t = 250; this.show(el, r, G);
  }
  show(el, r, G) {
    const S = summary(this.ms.slice(-120)), all = summary(this.ms), avg = (a) => (a.slice(-120).reduce((x, y) => x + y, 0) / Math.max(1, Math.min(120, a.length))).toFixed(1), px = (t) => `${t.w} × ${t.h}`, row = (a, b) => `<dt>${a}</dt><dd>${b}</dd>`; el.innerHTML ||= '<b></b><span>frames a second</span><canvas width="236" height="46"></canvas><dl></dl>';
    if (this.r !== r) { this.r = r; this.card = card(r); } el.children[0].textContent = Math.round(S.fps); el.children[0].className = S.fps > 57 ? 'good' : S.fps > 42 ? 'fair' : 'poor'; const L = G?.level, awake = L ? L.mons.filter((m) => m.state !== 'sleep').length : 0;
    el.children[3].innerHTML = row('Slowest 1%', `${Math.round(all.low)} a second`) + row('Longest frame', `${Math.round(all.worst)} ms`) + row('Script', `${avg(this.rules)} ms rules, ${avg(this.draw)} ms drawing`)
      + (r.T ? row('Drawn at', px(r.T)) + row('Built up to', px(r.J[0])) + row('Resolution', r.full ? 'Full size' : `Automatic, step ${r.pace.rung + 1} of ${RUNGS.length}`) + row('Quality', `${r.Q.name}${r.auto ? ', set by Auto' : ''}`) + row('Scene', `${r.count} models, ${big(r.tris)} triangles, ${r.fx.lights.length} lights`) : row('Quality', 'Classic 2D') + (r.steps ? row('Drawn at', `${r.canvas.width} × ${r.canvas.height}${r.share < 1 ? `, step ${r.pace.rung + 1} of ${r.steps.length}` : ''}`) : '')) + (L ? row('Monsters', `${awake} awake of ${L.mons.length}`) : '') + row('Window', `${innerWidth} × ${innerHeight}${devicePixelRatio === 1 ? '' : ` at ${+devicePixelRatio.toFixed(2)}x`}`) + row('Graphics', esc(r.gl ? this.card : card(r)));
    const c = el.children[2].getContext('2d'), w = 236, h = 46, y = (ms) => h - Math.min(1, ms / 50) * h; c.clearRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.16)'; for (const ms of [16.7, 33.3]) c.fillRect(0, y(ms), w, 1); const f = this.ms.slice(-w); f.forEach((ms, i) => { c.fillStyle = ms < 21.5 ? '#6fd68a' : ms < 36 ? '#ffc65a' : '#ff6a5a'; c.fillRect(w - f.length + i, y(ms), 1, h - y(ms)); });
  }
}

// ---------- the benchmark ----------
/** Where it goes: [name, floor]. The same layouts, the same number of monsters and the same quality everywhere, so two computers can be compared. */
export const SCENES = [['Cinder Point', 0], ['The Undercity', 2], ['Head Office', 10], ['The Kettle', 18]];
const SEED = 4242, CROWD = 26, HD = [1920, 1080, 1];
/** A picture that takes this many ms is long enough to time. A quicker one is drawn several times for each one shown, because a screen hides anything shorter than its own beat. */
const LONG = 26;

export class Bench {
  /** tell: (what, k) for the progress line. done: (result) when it is over. */
  constructor(r, tell, done) {
    Object.assign(this, { r, tell, done, i: 0, out: SCENES.map(([name]) => ({ name })), rules: [], draw: [] }); this.G = new Game(createHero('Benchmark', 'marine'), { died() {}, openPanel() {} }); this.G.hero.level = 20;
    this.was = { q: r.quality, auto: r.auto, near: r.near }; r.auto = false; r.near = null; r.push = 1; if (r.quality !== 'high') r.setQuality('high'); this.open();
  }
  get last() { return SCENES.length * 2; }
  /** Every scene twice: at the size that is the same for everybody, then at the full size of this window. */
  open() {
    const { G, r } = this, [name, floor] = SCENES[this.i >> 1], whole = this.i % 2 === 1; r.fixed = whole ? null : HD; r.hold = [1, 1]; r.times = 1; r.resize(); this.next('build'); this.tell(`${this.i + 1} of ${this.last}: ${name}, ${whole ? 'this window' : '1080p'}`, this.i / this.last);
    if (!whole) seeded(SEED + floor, () => this.stage(floor));
  }
  /** Goes to a floor and stands a crowd around the player, the same one everywhere. */
  stage(floor) {
    const { G } = this; G.run.seed = SEED; delete G.levels[floor]; G.enter(floor); if (!floor) return; const L = G.level, p = G.p; let n = 0, i = 0;
    for (const m of L.mons) { if (m.def.boss || n >= CROWD) continue; for (let tries = 0; tries < 40; tries++) { const a = ++i * 2.4, d = 2 + (i % 9) * 0.8, x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d; if (L.tiles[(y | 0) * L.w + (x | 0)] !== 1) continue; Object.assign(m, { x, y, state: 'chase', wake: true, life: 1e9, maxLife: 1e9 }); n++; break; } }
  }
  /** One frame. ms: since the last one. */
  frame(ms) {
    if (ms > 1500 && this.phase !== 'build') { this.r.times = 1; this.next('try'); return; } // the tab was away
    const { G, r } = this, p = G.p, dt = Math.min(0.05, ms / 1000), a = performance.now(); p.safe = 1e9; p.life = G.S.maxLife; p.energy = G.S.maxEnergy; const foe = G.level.mons.filter((m) => m.state !== 'sleep').sort((q, s) => Math.hypot(q.x - p.x, q.y - p.y) - Math.hypot(s.x - p.x, s.y - p.y))[0]; G.update(dt, { move: null, held: [Boolean(foe), false, false, false, false, false], aim: { x: foe?.x ?? p.x, y: foe?.y ?? p.y, target: foe || null } });
    const b = performance.now(); r.mapMode = 0; r.draw(G, dt, { focus: null, eyed: null, showNumbers: true }); const c = performance.now(); if (this.phase === 'one' || this.phase === 'two') { this.rules.push(b - a); this.draw.push((c - b) / r.times); }
    if (this.phase === 'build') { if (r.ready && r.levels.get(G.level)?.ready && ++this.n > 12) this.next('try'); return; } if (this.skip > 0) { this.skip--; return; } this.n++; this.T += ms; const mean = this.T / this.n;
    // The screen shows no more than 60 pictures a second, or whatever it can. So more are drawn for each one shown until they take longer than that
    if (this.phase === 'try' && this.T > 320) { if (mean < LONG && r.times < 32) { r.times *= 2; this.next('try'); } else this.next('one'); }
    else if (this.phase === 'one' && this.T > 1000) { this.one = mean; r.times *= 2; this.next('two'); }
    else if (this.phase === 'two' && this.T > 1200) { this.out[this.i >> 1][this.i % 2 ? 'full' : 'hd'] = Math.max(0.1, (mean - this.one) / (r.times / 2)); if (this.i % 2) this.size = [r.J[0].w, r.J[0].h]; if (++this.i < this.last) this.open(); else this.end(true); } // what doubling the work adds is the work itself, without the browser's own share
  }
  next(phase) { this.phase = phase; this.n = this.T = 0; this.skip = 4; }
  end(ok) {
    const { r, out } = this, page = [r.w, r.h, r.dpr], mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length); r.fixed = r.hold = null; r.times = 1; r.auto = this.was.auto; r.near = this.was.near; if (r.quality !== this.was.q) r.setQuality(this.was.q); else r.resize();
    this.done(ok ? { scenes: out, hd: mean(out.map((s) => s.hd)), full: mean(out.map((s) => s.full)), rules: mean(this.rules), draw: mean(this.draw), window: page, size: this.size, card: card(r) } : null);
  }
}
const rate = (ms) => Math.round(1000 / ms);
/** What to send to somebody with another computer. on: the browser and the system. */
export const report = (R, on) => [`Shaftermath benchmark, High quality`, `Graphics: ${R.card}`, `Computer: ${on}`, `Window: ${R.window[0]} x ${R.window[1]}${R.window[2] === 1 ? '' : ` at ${+R.window[2].toFixed(2)}x`}`, '', `1080p: ${rate(R.hd)} fps (${R.hd.toFixed(1)} ms)`, `Full window, ${R.size.join(' x ')}: ${rate(R.full)} fps (${R.full.toFixed(1)} ms)`, `Script: ${R.rules.toFixed(1)} ms rules, ${R.draw.toFixed(1)} ms drawing`, '', ...R.scenes.map((s) => `${s.name}: ${rate(s.hd)} / ${rate(s.full)} fps`)].join('\n');
export const benchTable = (R) => `<table class="bench"><tr><th></th><th>1080p</th><th>This window</th></tr>${R.scenes.map((s) => `<tr><td>${s.name}</td><td>${rate(s.hd)}</td><td>${rate(s.full)}</td></tr>`).join('')}<tr class="sum"><td>Average</td><td>${rate(R.hd)}</td><td>${rate(R.full)}</td></tr></table>`;
