// The mixing desk. All sound is synthesised, so there are no files to load.
// sounds.js says what each sound is made of, music.js plays the score, ears.js decides what you can hear.
import { SOUNDS } from './sounds.js';
import { Score } from './music.js';
import { clamp, glide } from './util.js';
import { handheld } from './touch.js';

let ctx = null, B = null, noiseBuf = null, score = null, voices = 0, cur = null, baking = false, baked = {}, bakeJob = null, held = [];
export const audio = { volume: 0.5, music: 0.6, muted: false, score: 'heavy' };
/** Set while the rules run: `on` lets teammates hear what happens near them, `at` is where it is happening. */
export const tap = { on: null, mute: false, at: null };
/** Where the player is standing, and whether rock is between them and a place. */
export const ear = { x: 0, y: 0, wall: null };
const last = {}, rnd = (a, b) => a + Math.random() * (b - a);
/** How many pieces of sound may play at once, and from how many on the faint ones are left out, for each step of `strain` below. A phone starts from the second, and its echoes are shorter: both are lost on a small speaker, and its processor has everything else to do. */
const MOST = [[90, 45], [44, 20], [20, 8]], small = handheld(), most = () => MOST[Math.min(2, strain + (small ? 1 : 0))];
/** Frequent combat recipes, recorded once so a fight is a handful of buffers instead of a graph per hit. */
const COMBAT = new Set(['shot_pistol', 'shot_rifle', 'shot_shotgun', 'shot_focus', 'shot_fist', 'shot_drone', 'swing', 'swing_blade', 'swing_tool', 'swing_hammer', 'swing_pick', 'hit', 'hit_bug', 'hit_metal', 'crit', 'die', 'die_bug', 'die_machine', 'petdie', 'explode', 'slam']);
const mine = (name) => /^(shot_|swing|hurt$|heart$|block$|parry$)/.test(name) || /warn$/.test(name) || name === 'alert_elite';
const loot = (name) => name.startsWith('drop_');
const dropFirst = (name, o, h) => Boolean(o.amb || name.startsWith('far_') || ((name === 'crit' || name.startsWith('hit') || name.startsWith('die') || name.startsWith('voice_') || name.startsWith('bite_')) && h && h.gain < 0.45));
let strain = 0, watch = null, patience = 20, place = null;
/** What to unplug, and when. Chrome lets go of a note once it is over. Safari keeps working through every one there has been until it next tidies up, which can take minutes, and by then the sound has broken up and gone. */
let ends = [], swept = 0;
const until = (t, ...nodes) => { ends.push([t, nodes]); };
function sweep() { const t = ctx.currentTime; reclaim(); if (t - swept < 0.2) return; swept = t; ends = ends.filter(([end, nodes]) => { if (end > t) return true; for (const n of nodes) n.disconnect(); return false; }); }
/** A source that never says it ended must not keep a voice. The scheduled stop is enough. */
function reclaim() { if (!ctx) return; const t = ctx.currentTime; held = held.filter((s) => { if (s.done) return false; if (s.end <= t) { s.done = true; voices = Math.max(0, voices - 1); return false; } return true; }); }
function hold(n, end) { const slot = { end, done: false }; held.push(slot); n.onended = () => { if (slot.done) return; slot.done = true; voices = Math.max(0, voices - 1); }; }

/** Safari, on something you hold. Its sound can stop for good after another app, a call or a locked screen, while it still says that it is playing. Turning it off and on again helps, and if that does not, a new one does. */
const apple = small && /iPhone|iPad|Macintosh/.test(globalThis.navigator?.userAgent || '');
/** asleep: stopped by us. asked: since when it should have been playing. stands: how often its clock was found standing still. broken: the next touch starts a new one. turn: which off and on is the latest. */
let asleep = false, asked = 0, stands = 0, broken = false, turn = 0; const woes = { again: 0, anew: 0 };

/** Starts the sound. Browsers only allow it after a click or a key. @param given a context to use instead, for tests. */
export function initAudio(given) {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!given && !AC) return;
  if (!ctx || given || broken) {
    const old = broken && !given ? { ctx, score } : null; ctx = given || new AC({ latencyHint: 'balanced' }); if (old) { woes.anew++; old.ctx.close?.()?.catch?.(() => {}); } asked = stands = 0; broken = asleep = false; turn++; voices = 0; strain = 0; watch = null; ends = []; swept = 0; held = []; baked = {}; bakeJob = null; // a little more in hand, so one busy moment is not a crackle
    for (const k in last) delete last[k];
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    B = desk(); score = new Score(ctx, B, old?.score); score.style(audio.score); setVolume(audio.volume, audio.muted); const was = place; place = null; if (was) setRoom(was); bakeCombat();
  }
  if (!given && ctx.state !== 'running') { asked ||= performance.now(); ctx.resume()?.catch?.(() => {}); } // an iPhone calls it interrupted after a call, Siri or a locked screen, and never starts again by itself
}

const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
/** Filters move in steps of 3 thousandths of a second. In between, nobody can hear the difference, and it is far less work. */
const filter = (type, f, q, to) => { const n = ctx.createBiquadFilter(); n.type = type; if (n.frequency.automationRate) for (const p of [n.frequency, n.detune, n.Q, n.gain]) p.automationRate = 'k-rate'; n.frequency.value = f; n.Q.value = q; if (to) n.connect(to); return n; };

/** World sounds, ambience and music meet in one filter, so being hurt can muffle everything. Menus skip it. */
function desk() {
  const limit = ctx.createDynamicsCompressor(); Object.assign(limit.threshold, { value: -10 }); limit.knee.value = 8; limit.ratio.value = 9; limit.attack.value = 0.002; limit.release.value = 0.16; const door = gain(1, ctx.destination); limit.connect(door);
  const master = gain(0, limit), muffle = filter('lowpass', 20000, 0.3, master), eq = (type, f, q, db, to) => { const n = filter(type, f, q, to); n.gain.value = db; return n; };
  const valve = (drive, lean, to, over = 'none') => { const w = ctx.createWaveShaper(), c = new Float32Array(2049); for (let i = 0; i < 2049; i++) c[i] = Math.tanh((i / 1024 - 1) * drive + lean) - Math.tanh(lean); w.curve = c; w.oversample = over; w.connect(to); return w; };
  // The world: sounds add up into a valve that bends slowly, with room above it, instead of a hard corner that hisses. Then less boom and more of the middle, which is what sounds thick on a small speaker
  const mids = eq('peaking', 150, 0.8, -4, eq('peaking', 700, 0.6, 7, muffle)), warm = valve(2.6, 0, gain(1.4, mids), small ? 'none' : '2x'), fx = gain(1, gain(0.42, warm)); weight(fx, mids, 1.1, valve);
  const wet = gain(0.9, muffle), echo = ctx.createConvolver(); echo.connect(wet);
  const quiet = gain(1, muffle), body = eq('peaking', 170, 0.8, -3, eq('peaking', 620, 0.6, 4, eq('highshelf', 2600, 0.6, 4, quiet))), music = gain(1, body), amb = gain(1, quiet); weight(music, body, 0.5, valve);
  return { limit, door, master, muffle, fx, ui: gain(1, master), echo, wet, quiet, music, amb, musicSend: gain(0.5, echo), noise: noiseBuf, gain, filter, until, rooms: {} };
}
/** The speakers of a phone, a tablet or a laptop play next to nothing under 180 Hz, and that is where most of a shot, a blast or a low string is. The ear fills in a low note when it hears its overtones, so this makes them: the bottom goes through a valve, and only what that adds higher up is mixed in. The harder something hits, the more of it there is. */
function weight(from, to, v, valve) { const over = filter('highpass', 260, 0.9, filter('lowpass', 1400, 0.5, gain(v, to))); from.connect(filter('lowpass', 170, 0.6, valve(4, 0.35, over))); }
/** The echo of a place: scattered early knocks, then a tail that darkens as it fades. */
function room(name) {
  if (B.rooms[name]) return B.rooms[name];
  const [sec, dark, knocks] = { town: [1.1, 0.5, 4], mine: [2.3, 0.75, 9], pit: [3.4, 0.86, 12] }[name], rate = ctx.sampleRate, n = Math.floor(sec * (small ? 0.6 : 1) * rate), buf = ctx.createBuffer(2, n, rate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c); let lp = 0;
    for (let i = 0; i < n; i++) { const t = i / n, k = 0.55 * (1 - dark * Math.sqrt(t)) + 0.02; lp += (Math.random() * 2 - 1 - lp) * k; d[i] = (lp / Math.sqrt(k / (2 - k))) * (1 - t) ** 3 * Math.min(1, i / (rate * 0.012)) * 0.5; }
    for (let i = 0; i < knocks; i++) d[Math.floor(rate * (0.008 + 0.09 * Math.random()))] += (Math.random() < 0.5 ? -1 : 1) * 3 * (1 - i / knocks);
  }
  return (B.rooms[name] = buf);
}
export function setRoom(name) { if (!ctx || place === name) return; place = name; if (name) B.echo.buffer = room(name); }

export function setVolume(v, muted = audio.muted, music = audio.music) {
  audio.volume = v; audio.muted = muted; audio.music = music; if (!ctx) return;
  B.master.gain.setTargetAtTime(muted ? 0 : (v * v * 1.1) / (1 + 0.57 * v ** 4), ctx.currentTime, 0.02); B.music.gain.setTargetAtTime(music * music * 1.35, ctx.currentTime, 0.05);
}
/** Which soundtrack to play: 'heavy' or 'baroque'. */
export function setScore(name) { if (audio.score === name) return; audio.score = name; score?.style(name); }
/** Holds the music and ambience down for a moment, so something big has room. */
function duck(depth, hold) { const g = B.quiet.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(1 - depth, t, 0.015); g.setTargetAtTime(1, t + hold, 0.4); }
/** 0 is clear, 1 is barely conscious. */
export function setMuffle(k) { if (ctx) glide(B.muffle.frequency, 20000 * 0.035 ** clamp(k, 0, 1), ctx.currentTime, 0.12); }

// ---------- what sounds are made of ----------
// Each piece plays into the sound being built, `cur`, which holds its pitch, loudness and place, and when it starts: just ahead, because Safari's clock moves on while a sound is being put together, and would cut off how it begins.
/** No two plays are quite alike: each piece of a sound is a little louder or softer, longer or shorter. Menus always sound the same. */
const env = (g, t, a, d, v) => { if (cur.loose) { v *= 1 + rnd(-1, 1) * cur.loose; d *= 1 + rnd(-0.6, 0.6) * cur.loose; } g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
const run = (n, t, end, off) => { cur.end = Math.max(cur.end, end); if (!baking) { if (!cur.mine && voices >= most()[0]) return; voices++; hold(n, end); } n.start(t, off); n.stop(end); };
const kit = {
  rnd,
  /** A note that slides from f0 to f1. */
  tone(f0, f1, d, v = 0.2, type = 'sine', delay = 0, a = 0.004) {
    const t = cur.at + delay, o = ctx.createOscillator(), g = ctx.createGain(), p = cur.pitch; o.type = type;
    o.frequency.setValueAtTime(f0 * p, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * p), t + a + d); env(g, t, a, d, v); o.connect(g); g.connect(cur.out); run(o, t, t + a + d + 0.05);
  },
  /** Hiss through a filter that slides from f0 to f1. */
  noise(f0, f1, d, v = 0.2, type = 'lowpass', q = 1, delay = 0, a = 0.002) {
    const t = cur.at + delay, s = ctx.createBufferSource(), p = cur.pitch, f = filter(type, f0 * p, q), g = ctx.createGain(); s.buffer = noiseBuf; s.loop = true;
    f.frequency.setValueAtTime(f0 * p, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1 * p), t + a + d); env(g, t, a, d, v); s.connect(f); f.connect(g); g.connect(cur.out); run(s, t, t + a + d + 0.05, Math.random() * 1.9);
  },
  /** One note bending another: struck metal, bells, electronics. */
  metal(f, ratio, bend, d, v = 0.2, delay = 0, f1 = f, a = 0.002) {
    const t = cur.at + delay, o = ctx.createOscillator(), m = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain(), p = cur.pitch;
    o.frequency.setValueAtTime(f * p, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * p), t + a + d); m.frequency.value = f * p * ratio;
    mg.gain.setValueAtTime(f * p * bend, t); mg.gain.exponentialRampToValueAtTime(1, t + a + d * 0.8); m.connect(mg); mg.connect(o.frequency); env(g, t, a, d, v); o.connect(g); g.connect(cur.out); run(o, t, t + a + d + 0.05); run(m, t, t + a + d + 0.05);
  },
  /** A throat: a rough buzz shaped by two mouth resonances. */
  growl(f0, f1, d, v = 0.2, rough = 34, mouth = [520, 1150], delay = 0, a = 0.03) {
    const t = cur.at + delay, o = ctx.createOscillator(), r = ctx.createOscillator(), rg = ctx.createGain(), am = ctx.createGain(), g = ctx.createGain(), p = cur.pitch, end = t + a + d + 0.05; o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0 * p, t); o.frequency.linearRampToValueAtTime(f0 * p * 1.12, t + a + d * 0.2); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * p), t + a + d);
    r.type = 'triangle'; r.frequency.setValueAtTime(rough * rnd(0.85, 1.15), t); r.frequency.linearRampToValueAtTime(rough * 0.6, end); rg.gain.value = 0.5; am.gain.value = 0.55; r.connect(rg); rg.connect(am.gain); o.connect(am);
    for (const [i, m] of mouth.entries()) { const b = filter('bandpass', m * p * 1.15, 4 - i, g); b.frequency.exponentialRampToValueAtTime(m * p * 0.8, end); am.connect(b); } env(g, t, a, d, v * 2.4); g.connect(cur.out); run(o, t, end); run(r, t, end);
  },
  chime(notes, d, v, type = 'triangle', gap = 0.09) { notes.forEach((n, i) => { kit.tone(n, n, d, v, type, i * gap); if (!small) kit.tone(n * 2.01, n * 2, d * 0.5, v * 0.25, 'sine', i * gap); }); },
};

/** How a place sounds from where you stand: side, loudness, dullness and how much of it is echo. */
export function heard(at) {
  const dx = at.x - ear.x, dy = at.y - ear.y, d = Math.hypot(dx, dy), wall = d > 1.5 && Boolean(ear.wall?.(at.x, at.y));
  return { pan: clamp((dx - dy) * 0.065, -0.8, 0.8), gain: clamp(1.1 - d / 17, 0, 1) ** 1.3 * (wall ? 0.6 : 1), cut: 19000 * 0.88 ** d * (wall ? 0.35 : 1), wet: 0.16 + d * 0.035 + (wall ? 0.15 : 0) };
}
/**
 * Plays a sound.
 * @param v how strong it is, for sounds that vary
 * @param level how loud, on top of distance
 * @param at where it is. While the rules run this is worked out from whoever is acting.
 */
export function sfx(name, v, level = 1, at = tap.at?.() || null) {
  tap.on?.(name, v, at);
  if (tap.mute || !ctx || audio.muted || (ctx.state !== 'running' && !B.test)) return;
  const s = SOUNDS[name]; if (!s) return; reclaim();
  const [gap, make, o = {}] = s, now = ctx.currentTime * 1000; if (now - (last[name] ?? -1e9) < gap) return;
  const h = at && !o.ui ? heard(at) : null, loud = level * (h ? h.gain : 1), [cap, faint] = most(), kept = mine(name) || loot(name);
  if (dropFirst(name, o, h) && voices >= faint) return;
  if (mine(name) ? voices >= cap * 2 : voices >= cap) return;
  if (!kept && loud < (voices >= faint ? 0.3 : 0.02)) return;
  const rested = o.ui ? 0.5 : clamp((now - (last[name] ?? -1e9) - 150) / 700, 0, 1); last[name] = now;
  const out = gain(loud * (o.vol ?? 1) * (0.88 + rested * 0.24)); // the first shot of a burst is the hard one
  let end = out;
  if (h && h.cut < 15000) { const f = filter('lowpass', h.cut, 0.4); end.connect(f); end = f; }
  if (h && Math.abs(h.pan) > 0.04) { const p = ctx.createStereoPanner(); p.pan.value = h.pan; end.connect(p); end = p; }
  const send = o.wet !== 0 && gain((h ? h.wet : 0.14) * (o.wet ?? 1), B.echo); end.connect(o.ui ? B.ui : o.amb ? B.amb : B.fx); if (send) end.connect(send);
  cur = { out, at: ctx.currentTime + 0.004, end: 0, pitch: 1 + rnd(-1, 1) * (o.vary ?? 0.05), loose: o.ui || o.vary === 0 ? 0 : 0.2, mine: mine(name) }; if (!playTake(name, v)) make(kit, v); until(cur.end + 0.05, end, ...(send ? [send] : [])); cur = null;
  if (o.duck && loud > 0.3) duck(o.duck * Math.min(1, loud), o.hold ?? 0.12);
}
/** What the score should be doing. See Score.set. */
export function mood(state, dt) { if (ctx && !mute && (ctx.state === 'running' || B.test)) try { sweep(); score.set(state, dt); } catch (e) { mute = true; console.error('The music stopped:', e); } } // a wrong note must never take the picture down with it
let mute = false;
/** Turns the loop of something close by up or down. */
export function loops(name, k, pan) { if (ctx) score.loop(name, k, pan); }
/**
 * Call every frame. When a computer cannot make the sound as fast as it is played, it crackles and then stops, and the sound's own clock falls behind the real one.
 * So there is less of it until that is over: first no loops and fewer sounds at once, then no echo either. Each time it was too early to go back, it waits longer.
 */
export function tend(now = performance.now()) {
  if (!ctx || asleep) { watch = null; asked = 0; return; } if (ctx.state !== 'running') { watch = null; if (asked && now - asked > 4000) broken = true; return; } asked = 0; reclaim(); if (!watch || now - watch.now > 3000) { watch = { now, at: ctx.currentTime, good: 0, fresh: true, still: 0 }; return; } // the first moments after a start or a pause do not count
  const wait = small ? 0.45 : 1.5, real = (now - watch.now) / 1000; if (real < wait) return; const drift = ctx.currentTime - watch.at, frozen = !watch.fresh && drift < real * 0.1;
  if (frozen) { watch.still = (watch.still || 0) + real; if (watch.still >= 1.5) { if (stands++) broken = true; else again(); watch = null; return; } } else { watch.still = 0; if (!watch.fresh) stands = 0; } // a combat hitch is not a stopped clock: again() waits until it has stood still for a full second and a half
  const slow = frozen || (!watch.fresh && drift < real * 0.94); Object.assign(watch, { now, at: ctx.currentTime, good: slow ? 0 : watch.good + real, fresh: false });
  if (slow && strain < 2) { if (!strain) patience = Math.min(300, patience * 1.5); ease(strain + 1); } else if (strain && watch.good >= patience) { watch.good = 0; ease(strain - 1); }
}
function ease(n) { const was = strain; strain = n; score.lean = n > 0; if (n === 2) B.echo.disconnect(); else if (was === 2) B.echo.connect(B.wet); if (n > was) console.info(`The sound could not keep up, so there is less of it for now (${n} of 2)`); }
/** Browsers keep playing sound in a hidden tab. A game that has stopped should not. */
export function sleep(on) { if (!ctx) return; asleep = on; turn++; if (on) ctx.suspend()?.catch?.(() => {}); else if (small) again(); else open(ctx); }
const open = (c) => { c.resume()?.catch?.(() => {}); const g = B.door.gain; g.cancelScheduledValues(c.currentTime); g.setTargetAtTime(1, c.currentTime, 0.015); };
/** Off and on again, with a moment in between, because at once is not always enough. The way out closes first, so that it does not click. */
function again() { const c = ctx, mine = ++turn, still = () => mine === turn && c === ctx; woes.again++; B.door.gain.setTargetAtTime(0, c.currentTime + 0.08, 0.015); setTimeout(() => { if (still()) c.suspend()?.catch?.(() => {}); }, 160); setTimeout(() => { if (still()) open(c); }, 410); }
/** Somebody has opened the menu, which is where people go when the sound has gone. On an iPhone or an iPad nothing can tell that it has, so there it is simply started again. */
export function freshen() { if (ctx && apple && !asleep && ctx.state === 'running') again(); }
/** For a report: how the sound is doing, in a few words. */
export const health = () => (!ctx ? 'not started' : `${ctx.state}, ${ctx.sampleRate} Hz${strain ? `, less of it (${strain} of 2)` : ''}${woes.again ? `, off and on: ${woes.again}` : ''}${woes.anew ? `, started anew: ${woes.anew}` : ''}${broken ? ', stuck' : ''}`);
/** Plays a baked combat take as one buffer, if the recording is ready. */
function playTake(name, v) {
  const takes = baked[name]; if (!takes?.length) return false;
  const buf = takes[Math.min(takes.length - 1, Math.round(clamp(v ?? 0.5, 0, 1) * (takes.length - 1)))], s = ctx.createBufferSource(), rate = cur.pitch; s.buffer = buf; s.playbackRate.value = rate; s.connect(cur.out);
  run(s, cur.at, cur.at + buf.duration / rate + 0.02); return true;
}
/** Records the frequent combat recipes in the background, the same idea as the heavy soundtrack. Until a take is ready, that sound is still built live. */
function bakeCombat() {
  const Off = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext; if (!Off || !ctx || bakeJob) return bakeJob;
  const live = ctx, rate = live.sampleRate, noise = noiseBuf;
  bakeJob = (async () => {
    for (const name of COMBAT) {
      if (!SOUNDS[name] || ctx !== live) return;
      const takes = [];
      for (let i = 0; i < 3; i++) { const buf = await renderTake(Off, name, i / 2, live, rate, noise); if (buf) takes.push(buf); }
      if (takes.length && ctx === live) baked[name] = takes;
    }
  })().catch(() => {});
  return bakeJob;
}
async function renderTake(Off, name, v, live, rate, noise) {
  const sec = 2.5, off = new Off(1, Math.ceil(sec * rate), rate), hush = off.createBuffer(1, Math.max(1, Math.floor(rate * 2)), rate), src = noise.getChannelData(0), dst = hush.getChannelData(0); dst.set(src.subarray(0, dst.length));
  baking = true; ctx = off; noiseBuf = hush; let end = 0.2;
  try { cur = { out: off.destination, at: 0.004, end: 0, pitch: 1, loose: 0.2 }; SOUNDS[name][1](kit, v); end = cur.end; cur = null; }
  catch { cur = null; baking = false; ctx = live; noiseBuf = noise; return null; }
  baking = false; ctx = live; noiseBuf = noise;
  try {
    const rendered = await off.startRendering(), n = Math.max(1, Math.min(rendered.length, Math.ceil((end + 0.05) * rate))), buf = live.createBuffer(1, n, rate);
    buf.copyToChannel(rendered.getChannelData(0).subarray(0, n), 0); return buf;
  } catch { return null; }
}
/** For tests: the parts, so a sound can be rendered and measured. */
export const parts = () => ({ ctx, B, score, kit, names: Object.keys(SOUNDS), get voices() { return voices; }, get strain() { return strain; }, get baked() { return Object.keys(baked); }, get cap() { return most()[0]; }, bake: () => bakeJob, reclaim });
