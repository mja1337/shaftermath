// All sound is synthesised, so there are no files to load.
let ctx = null, master = null, noiseBuf = null, amb = null;
export const audio = { volume: 0.5, muted: false };
const last = {};
/** Set while the rules run in co-op, so teammates hear what happens near them. */
export const tap = { on: null, mute: false };
let loud = 1;

export function initAudio() {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) return;
  if (!ctx) {
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    master = ctx.createGain(); master.connect(comp); comp.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    setVolume(audio.volume, audio.muted);
  }
  if (ctx.state === 'suspended') ctx.resume();
}
export function setVolume(v, muted = audio.muted) {
  audio.volume = v; audio.muted = muted;
  if (master) master.gain.value = muted ? 0 : v * v * 0.9;
}

const env = (g, t, a, d, v) => { v *= loud; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
function tone(f0, f1, d, v = 0.2, type = 'sine', delay = 0, a = 0.004) {
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d);
  env(g, t, a, d, v); o.connect(g); g.connect(master); o.start(t); o.stop(t + a + d + 0.05);
}
function noise(f0, f1, d, v = 0.2, type = 'lowpass', q = 1, delay = 0, a = 0.002) {
  const t = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; s.loop = true; f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + d);
  env(g, t, a, d, v); s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random()); s.stop(t + a + d + 0.05);
}
const rnd = (a, b) => a + Math.random() * (b - a);
const chime = (notes, d, v, type = 'triangle', gap = 0.09) => notes.forEach((n, i) => tone(n, n, d, v, type, i * gap));

// Each entry: [minimum gap between plays in ms, sound]
const SFX = {
  shot_pistol: [40, () => { noise(3800, 500, 0.09, 0.28); tone(rnd(240, 280), 70, 0.08, 0.2, 'square'); }],
  shot_rifle: [40, () => { noise(4600, 700, 0.08, 0.3); tone(rnd(190, 220), 55, 0.09, 0.22, 'sawtooth'); }],
  shot_shotgun: [40, () => { noise(3000, 200, 0.24, 0.5); tone(130, 38, 0.18, 0.4, 'square'); }],
  shot_focus: [40, () => { tone(rnd(820, 900), 320, 0.12, 0.12, 'triangle'); noise(2600, 900, 0.07, 0.06, 'bandpass', 4); }],
  shot_tool: [40, () => { tone(1300, 500, 0.09, 0.07, 'sawtooth'); noise(5200, 1800, 0.08, 0.1, 'highpass'); }],
  shot_fist: [40, () => noise(900, 300, 0.08, 0.15)], shot_drone: [70, () => { tone(rnd(900, 1000), 420, 0.05, 0.05, 'square'); }],
  swing: [60, (v = 0.6) => noise(700, 2400, 0.13, 0.16 * v + 0.05, 'bandpass', 1.4)],
  hit: [35, () => { noise(rnd(1100, 1500), 250, 0.07, 0.22); tone(rnd(140, 170), 60, 0.07, 0.18, 'square'); }],
  hurt: [160, () => { tone(210, 90, 0.16, 0.22, 'sawtooth'); noise(800, 200, 0.12, 0.2); }],
  block: [80, () => { tone(1500, 900, 0.1, 0.12, 'square'); noise(5000, 2600, 0.06, 0.12, 'highpass'); }],
  die: [60, () => { tone(rnd(170, 210), 48, 0.36, 0.2, 'sawtooth'); noise(700, 120, 0.3, 0.24); }],
  die_bug: [50, () => { tone(rnd(700, 950), 130, 0.16, 0.1, 'sawtooth'); noise(1900, 300, 0.12, 0.2, 'bandpass', 2); }],
  die_machine: [60, () => { tone(320, 32, 0.5, 0.22, 'square'); noise(4000, 160, 0.42, 0.3); }],
  petdie: [60, () => { tone(520, 60, 0.3, 0.12, 'square'); noise(3000, 300, 0.2, 0.14); }],
  explode: [50, (v = 0.8) => { noise(1700, 60, 0.55, 0.6 * v); tone(115, 26, 0.5, 0.6 * v); }],
  slam: [80, (v = 1) => { tone(105, 24, 0.5, 0.6 * v); noise(600, 60, 0.4, 0.45 * v); }],
  rail: [80, () => { tone(2400, 90, 0.3, 0.2, 'sawtooth'); noise(6500, 400, 0.3, 0.34); tone(80, 30, 0.3, 0.4); }],
  charge: [100, () => { noise(300, 2600, 0.36, 0.3, 'bandpass', 1); tone(70, 240, 0.32, 0.2, 'sawtooth'); }],
  throw: [80, () => noise(500, 1600, 0.14, 0.12, 'bandpass', 2)], gas: [100, () => noise(3600, 1200, 0.7, 0.16, 'highpass')],
  fire: [50, () => { noise(900, 260, 0.3, 0.3); tone(250, 110, 0.2, 0.08, 'sawtooth'); }], flame: [90, () => noise(600, 300, 0.2, 0.1)],
  ice: [60, (v = 1) => { [1900, 2500, 3150].forEach((f, i) => tone(f * rnd(0.97, 1.03), f * 0.72, 0.2, 0.05 * v, 'triangle', i * 0.02)); noise(6500, 3500, 0.16, 0.12 * v, 'highpass'); }],
  volt: [50, (v = 1) => { for (let i = 0; i < 4; i++) noise(rnd(2500, 6000), 1200, 0.04, 0.2 * v, 'bandpass', 3, i * 0.028); tone(120, 90, 0.14, 0.12 * v, 'sawtooth'); }],
  blink: [60, () => { tone(280, 1700, 0.13, 0.13, 'sine'); tone(1700, 380, 0.16, 0.09, 'sine', 0.1); }],
  summon: [80, () => { tone(320, 640, 0.09, 0.12, 'square'); tone(640, 960, 0.12, 0.1, 'square', 0.09); }],
  stim: [80, () => { noise(3000, 5000, 0.14, 0.1, 'highpass'); tone(300, 620, 0.22, 0.12, 'triangle', 0.05); }],
  shout: [100, () => { tone(150, 210, 0.36, 0.3, 'sawtooth'); noise(700, 420, 0.36, 0.2, 'bandpass', 1); }],
  screech: [140, () => { tone(rnd(1000, 1300), 480, 0.26, 0.08, 'sawtooth'); noise(2400, 1100, 0.22, 0.1, 'bandpass', 5); }],
  spit: [80, () => { noise(1300, 420, 0.16, 0.2, 'bandpass', 2.4); tone(330, 140, 0.13, 0.07, 'sawtooth'); }],
  boss: [600, () => { tone(74, 42, 1.3, 0.55, 'sawtooth'); tone(111, 60, 1.2, 0.3, 'square'); noise(420, 90, 1.2, 0.35); }],
  crate: [60, () => { noise(1500, 260, 0.2, 0.34); tone(190, 90, 0.1, 0.16, 'square'); }],
  chest: [100, () => { tone(150, 270, 0.2, 0.16, 'square'); noise(2300, 600, 0.26, 0.16); chime([520, 660, 780], 0.16, 0.07, 'triangle', 0.07); }],
  credits: [50, () => { tone(1750, 1750, 0.05, 0.07, 'square'); tone(2350, 2350, 0.09, 0.07, 'square', 0.05); }],
  pickup: [40, () => { tone(420, 560, 0.07, 0.14, 'triangle'); noise(2200, 900, 0.05, 0.08); }],
  equip: [40, () => { noise(2600, 500, 0.08, 0.18); tone(220, 160, 0.09, 0.16, 'square'); }],
  ui: [25, () => tone(700, 880, 0.035, 0.06, 'square')], error: [120, () => { tone(190, 170, 0.1, 0.13, 'square'); tone(150, 140, 0.13, 0.13, 'square', 0.1); }],
  drop_normal: [50, () => { tone(300, 210, 0.05, 0.1, 'triangle'); noise(1400, 500, 0.05, 0.08); }],
  drop_magic: [50, () => chime([880, 1174], 0.13, 0.07)], drop_rare: [80, () => chime([784, 988, 1318], 0.22, 0.1)],
  drop_chip: [80, () => chime([1318, 1318, 1760], 0.14, 0.09, 'square', 0.07)],
  drop_set: [200, () => { chime([523, 659, 784, 1046, 1318], 0.42, 0.13, 'triangle', 0.08); tone(130, 130, 0.9, 0.2); }],
  drop_unique: [200, () => { chime([392, 523, 659, 784, 1046, 1568], 0.62, 0.15, 'triangle', 0.09); tone(98, 98, 1.4, 0.32); noise(6000, 9000, 0.9, 0.05, 'highpass', 1, 0.3, 0.2); }],
  protocol: [200, () => { chime([330, 440, 554, 659, 880, 1108, 1318], 0.7, 0.14, 'sawtooth', 0.07); tone(82, 82, 1.6, 0.35); }],
  level: [200, () => { chime([523, 659, 784, 1046], 0.55, 0.16, 'triangle', 0.1); tone(131, 262, 0.8, 0.2); }],
  portal: [200, () => { tone(110, 440, 0.6, 0.2, 'sawtooth'); noise(500, 3500, 0.7, 0.15, 'bandpass', 3); }],
  lift: [300, () => { tone(60, 90, 1.1, 0.35, 'sawtooth'); noise(300, 800, 1, 0.2, 'bandpass', 2); }],
  death: [500, () => { tone(220, 40, 1.8, 0.4, 'sawtooth'); chime([311, 261, 196, 155], 0.8, 0.16, 'triangle', 0.24); }],
  reel: [30, () => tone(rnd(520, 560), 500, 0.025, 0.09, 'square')],
};
export function sfx(name, v, gain = 1) {
  tap.on?.(name, v);
  if (tap.mute) return;
  if (!ctx || audio.muted || ctx.state !== 'running') return;
  const s = SFX[name], now = performance.now();
  if (!s || now - (last[name] || 0) < s[0]) return;
  last[name] = now; loud = gain;
  s[1](v); loud = 1;
}

/** Low machine hum in the mine, softer wind in town. */
export function ambience(place) {
  if (!ctx) return;
  if (!amb) {
    amb = { g: ctx.createGain(), f: ctx.createBiquadFilter(), o: ctx.createOscillator(), o2: ctx.createOscillator(), og: ctx.createGain(), n: ctx.createBufferSource() };
    amb.n.buffer = noiseBuf; amb.n.loop = true; amb.f.type = 'lowpass'; amb.n.connect(amb.f); amb.f.connect(amb.g);
    amb.o.type = 'sine'; amb.o2.type = 'triangle'; amb.og.gain.value = 0.35; amb.o.connect(amb.og); amb.o2.connect(amb.og); amb.og.connect(amb.g);
    amb.g.gain.value = 0; amb.g.connect(master); amb.n.start(); amb.o.start(); amb.o2.start();
  }
  const t = ctx.currentTime, town = place === 'town';
  amb.f.frequency.setTargetAtTime(town ? 420 : 170, t, 1.5); amb.o.frequency.setTargetAtTime(town ? 65 : 46, t, 1.5); amb.o2.frequency.setTargetAtTime(town ? 97.5 : 48.7, t, 1.5);
  amb.g.gain.setTargetAtTime(place ? (town ? 0.05 : 0.11) : 0, t, 1.5);
}
