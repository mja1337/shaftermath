// The mixing desk. All sound is synthesised, so there are no files to load.
// sounds.js says what each sound is made of, music.js plays the score, ears.js decides what you can hear.
import { SOUNDS } from './sounds.js';
import { Score } from './music.js';
import { clamp, glide } from './util.js';
import { handheld } from './touch.js';

let ctx = null, B = null, noiseBuf = null, score = null, voices = 0, cur = null;
export const audio = { volume: 0.5, music: 0.6, muted: false, score: 'heavy' };
/** Set while the rules run: `on` lets teammates hear what happens near them, `at` is where it is happening. */
export const tap = { on: null, mute: false, at: null };
/** Where the player is standing, and whether rock is between them and a place. */
export const ear = { x: 0, y: 0, wall: null };
const last = {}, rnd = (a, b) => a + Math.random() * (b - a);
/** How many pieces of sound may play at once, and from how many on the faint ones are left out, for each step of `strain` below. A phone starts from the second, and its echoes are shorter: both are lost on a small speaker, and its processor has everything else to do. */
const MOST = [[90, 45], [44, 20], [20, 8]], small = handheld(), most = () => MOST[Math.max(strain, small ? 1 : 0)];
let strain = 0, watch = null, patience = 20;

/** Starts the sound. Browsers only allow it after a click or a key. @param given a context to use instead, for tests. */
export function initAudio(given) {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!given && !AC) return;
  if (!ctx || given) {
    ctx = given || new AC({ latencyHint: 'balanced' }); voices = 0; strain = 0; watch = null; // a little more in hand, so one busy moment is not a crackle
    for (const k in last) delete last[k];
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    B = desk(); score = new Score(ctx, B); score.style(audio.score); setVolume(audio.volume, audio.muted);
  }
  if (!given && ctx.state !== 'running') ctx.resume()?.catch?.(() => {}); // an iPhone calls it interrupted after a call, Siri or a locked screen, and never starts again by itself
}

const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
/** Filters move in steps of 3 thousandths of a second. In between, nobody can hear the difference, and it is far less work. */
const filter = (type, f, q, to) => { const n = ctx.createBiquadFilter(); n.type = type; if (n.frequency.automationRate) for (const p of [n.frequency, n.detune, n.Q, n.gain]) p.automationRate = 'k-rate'; n.frequency.value = f; n.Q.value = q; if (to) n.connect(to); return n; };

/** World sounds, ambience and music meet in one filter, so being hurt can muffle everything. Menus skip it. */
function desk() {
  const limit = ctx.createDynamicsCompressor(); Object.assign(limit.threshold, { value: -10 }); limit.knee.value = 8; limit.ratio.value = 9; limit.attack.value = 0.002; limit.release.value = 0.16; limit.connect(ctx.destination);
  const master = gain(0, limit), muffle = filter('lowpass', 20000, 0.3, master), warm = ctx.createWaveShaper();
  const curve = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = (i / 512 - 1) * 1.6; curve[i] = Math.tanh(x) / Math.tanh(1.6); } warm.curve = curve; warm.connect(muffle);
  const wet = gain(0.9, muffle), echo = ctx.createConvolver(); echo.connect(wet);
  const quiet = gain(1, muffle), music = gain(1, quiet), amb = gain(1, quiet);
  return { master, muffle, fx: gain(1, warm), ui: gain(1, master), echo, wet, quiet, music, amb, musicSend: gain(0.5, echo), noise: noiseBuf, gain, filter, rooms: {} };
}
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
let place = null;
export function setRoom(name) { if (!ctx || place === name) return; place = name; if (name) B.echo.buffer = room(name); }

export function setVolume(v, muted = audio.muted, music = audio.music) {
  audio.volume = v; audio.muted = muted; audio.music = music; if (!ctx) return;
  B.master.gain.setTargetAtTime(muted ? 0 : v * v * 0.55, ctx.currentTime, 0.02); B.music.gain.setTargetAtTime(music * music * 1.6, ctx.currentTime, 0.05);
}
/** Which soundtrack to play: 'heavy' or 'baroque'. */
export function setScore(name) { if (audio.score === name) return; audio.score = name; score?.style(name); }
/** Holds the music and ambience down for a moment, so something big has room. */
function duck(depth, hold) { const g = B.quiet.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(1 - depth, t, 0.015); g.setTargetAtTime(1, t + hold, 0.4); }
/** 0 is clear, 1 is barely conscious. */
export function setMuffle(k) { if (ctx) glide(B.muffle.frequency, 20000 * 0.035 ** clamp(k, 0, 1), ctx.currentTime, 0.12); }

// ---------- what sounds are made of ----------
// Each piece plays into the sound being built, `cur`, which holds its pitch, loudness and place.
const env = (g, t, a, d, v) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
const run = (n, t, end, off) => { voices++; n.onended = () => { voices--; }; n.start(t, off); n.stop(end); };
const kit = {
  rnd,
  /** A note that slides from f0 to f1. */
  tone(f0, f1, d, v = 0.2, type = 'sine', delay = 0, a = 0.004) {
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain(), p = cur.pitch; o.type = type;
    o.frequency.setValueAtTime(f0 * p, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * p), t + a + d); env(g, t, a, d, v); o.connect(g); g.connect(cur.out); run(o, t, t + a + d + 0.05);
  },
  /** Hiss through a filter that slides from f0 to f1. */
  noise(f0, f1, d, v = 0.2, type = 'lowpass', q = 1, delay = 0, a = 0.002) {
    const t = ctx.currentTime + delay, s = ctx.createBufferSource(), p = cur.pitch, f = filter(type, f0 * p, q), g = ctx.createGain(); s.buffer = noiseBuf; s.loop = true;
    f.frequency.setValueAtTime(f0 * p, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1 * p), t + a + d); env(g, t, a, d, v); s.connect(f); f.connect(g); g.connect(cur.out); run(s, t, t + a + d + 0.05, Math.random() * 1.9);
  },
  /** One note bending another: struck metal, bells, electronics. */
  metal(f, ratio, bend, d, v = 0.2, delay = 0, f1 = f, a = 0.002) {
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), m = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain(), p = cur.pitch;
    o.frequency.setValueAtTime(f * p, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * p), t + a + d); m.frequency.value = f * p * ratio;
    mg.gain.setValueAtTime(f * p * bend, t); mg.gain.exponentialRampToValueAtTime(1, t + a + d * 0.8); m.connect(mg); mg.connect(o.frequency); env(g, t, a, d, v); o.connect(g); g.connect(cur.out); run(o, t, t + a + d + 0.05); run(m, t, t + a + d + 0.05);
  },
  /** A throat: a rough buzz shaped by two mouth resonances. */
  growl(f0, f1, d, v = 0.2, rough = 34, mouth = [520, 1150], delay = 0, a = 0.03) {
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), r = ctx.createOscillator(), rg = ctx.createGain(), am = ctx.createGain(), g = ctx.createGain(), p = cur.pitch, end = t + a + d + 0.05; o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0 * p, t); o.frequency.linearRampToValueAtTime(f0 * p * 1.12, t + a + d * 0.2); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * p), t + a + d);
    r.type = 'triangle'; r.frequency.setValueAtTime(rough * rnd(0.85, 1.15), t); r.frequency.linearRampToValueAtTime(rough * 0.6, end); rg.gain.value = 0.5; am.gain.value = 0.55; r.connect(rg); rg.connect(am.gain); o.connect(am);
    for (const [i, m] of mouth.entries()) { const b = filter('bandpass', m * p * 1.15, 4 - i, g); b.frequency.exponentialRampToValueAtTime(m * p * 0.8, end); am.connect(b); } env(g, t, a, d, v * 2.4); g.connect(cur.out); run(o, t, end); run(r, t, end);
  },
  chime(notes, d, v, type = 'triangle', gap = 0.09) { notes.forEach((n, i) => { kit.tone(n, n, d, v, type, i * gap); kit.tone(n * 2.01, n * 2, d * 0.5, v * 0.25, 'sine', i * gap); }); },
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
  const s = SOUNDS[name]; if (!s) return;
  const [gap, make, o = {}] = s, now = ctx.currentTime * 1000; if (now - (last[name] ?? -1e9) < gap || voices > most()[0] * (o.duck ? 2 : 1)) return;
  const h = at && !o.ui ? heard(at) : null, loud = level * (h ? h.gain : 1); if (loud < (voices > most()[1] ? 0.3 : 0.02)) return;
  last[name] = now;
  const out = gain(loud * (o.vol ?? 1)); let end = out;
  if (h && h.cut < 15000) { const f = filter('lowpass', h.cut, 0.4); end.connect(f); end = f; }
  if (h && Math.abs(h.pan) > 0.04) { const p = ctx.createStereoPanner(); p.pan.value = h.pan; end.connect(p); end = p; }
  end.connect(o.ui ? B.ui : o.amb ? B.amb : B.fx); if (o.wet !== 0) end.connect(gain((h ? h.wet : 0.14) * (o.wet ?? 1), B.echo));
  cur = { out, pitch: 1 + rnd(-1, 1) * (o.vary ?? 0.05) }; make(kit, v); cur = null;
  if (o.duck && loud > 0.3) duck(o.duck * Math.min(1, loud), o.hold ?? 0.12);
}
/** What the score should be doing. See Score.set. */
export function mood(state, dt) { if (ctx && !mute && (ctx.state === 'running' || B.test)) try { score.set(state, dt); } catch (e) { mute = true; console.error('The music stopped:', e); } } // a wrong note must never take the picture down with it
let mute = false;
/** Turns the loop of something close by up or down. */
export function loops(name, k, pan) { if (ctx) score.loop(name, k, pan); }
/**
 * Call every frame. When a computer cannot make the sound as fast as it is played, it crackles and then stops, and the sound's own clock falls behind the real one.
 * So there is less of it until that is over: first no loops and fewer sounds at once, then no echo either. Each time it was too early to go back, it waits longer.
 */
export function tend(now = performance.now()) {
  if (!ctx || ctx.state !== 'running') { watch = null; return; } if (!watch || now - watch.now > 3000) { watch = { now, at: ctx.currentTime, good: 0, fresh: true }; return; } // the first moments after a start or a pause do not count
  const real = (now - watch.now) / 1000; if (real < 1.5) return; const slow = !watch.fresh && ctx.currentTime - watch.at < real * 0.94; Object.assign(watch, { now, at: ctx.currentTime, good: slow ? 0 : watch.good + real, fresh: false });
  if (slow && strain < 2) { if (!strain) patience = Math.min(300, patience * 1.5); ease(strain + 1); } else if (strain && watch.good >= patience) { watch.good = 0; ease(strain - 1); }
}
function ease(n) { const was = strain; strain = n; score.lean = n > 0; if (n === 2) B.echo.disconnect(); else if (was === 2) B.echo.connect(B.wet); if (n > was) console.info(`The sound could not keep up, so there is less of it for now (${n} of 2)`); }
/** Browsers keep playing sound in a hidden tab. A game that has stopped should not. */
export function sleep(on) { if (ctx) (on ? ctx.suspend() : ctx.resume())?.catch?.(() => {}); }
/** For tests: the parts, so a sound can be rendered and measured. */
export const parts = () => ({ ctx, B, score, kit, names: Object.keys(SOUNDS), get voices() { return voices; }, get strain() { return strain; } });
