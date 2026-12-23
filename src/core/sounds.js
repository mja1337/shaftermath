// What every sound is made of. Each entry: [shortest gap between plays in ms, recipe, options].
// Options: ui = not in the world, amb = goes with the ambience, wet = how much echo, vary = pitch change per play,
// duck/hold = push the music down, vol = overall level.
// Weapon sounds take v from 0 (starter gear) to 1 (the best), so a better gun sounds like one.

const UI = { ui: true, vary: 0, wet: 0 }, LOOT = { ui: true, vary: 0, wet: 1.6 }, FAR = { amb: true, wet: 3.2, vary: 0.2 };

export const SOUNDS = {
  // ---------- your weapons: a crack, a body, a tail, and the machinery ----------
  shot_pistol: [40, (k, v = 0) => { k.noise(5200, 900, 0.05, 0.3, 'highpass', 0.7); k.noise(2600, 260, 0.1 + v * 0.05, 0.42); k.tone(300, 62, 0.09, 0.34, 'square'); k.tone(120, 44, 0.1 + v * 0.08, 0.3 + v * 0.2); k.metal(2100, 1.41, 1.5, 0.03, 0.05, 0.07); }, { vary: 0.06, wet: 1.4 }],
  shot_rifle: [40, (k, v = 0) => { k.noise(6000, 1500, 0.035, 0.3, 'highpass', 0.7); k.noise(3400, 320, 0.09, 0.44); k.tone(230, 52, 0.08, 0.32, 'sawtooth'); k.tone(140, 46, 0.09 + v * 0.07, 0.32 + v * 0.2); if (k.rnd(0, 1) < 0.4) k.metal(k.rnd(2600, 3300), 2.7, 1, 0.05, 0.03, 0.12); }, { vary: 0.07, wet: 1.3 }],
  shot_shotgun: [40, (k, v = 0) => { k.noise(4200, 1200, 0.05, 0.5, 'highpass', 0.6); k.noise(2400, 130, 0.3 + v * 0.1, 0.8); k.tone(150, 34, 0.24, 0.6, 'square'); k.tone(82, 28, 0.32 + v * 0.1, 0.6); k.noise(1900, 900, 0.05, 0.14, 'bandpass', 3, 0.26); k.noise(1300, 2300, 0.05, 0.16, 'bandpass', 3, 0.36); k.metal(900, 1.7, 2, 0.05, 0.06, 0.36); }, { wet: 1.8, duck: 0.25 }],
  shot_focus: [40, (k, v = 0) => { k.metal(740, 1.5, 2.2, 0.2, 0.17, 0, 330); k.tone(1500, 420, 0.13, 0.1, 'triangle'); k.noise(3000, 900, 0.1, 0.12, 'bandpass', 3); k.tone(180, 70, 0.14, 0.14 + v * 0.16); if (v > 0.5) k.tone(2960, 1480, 0.3, 0.03, 'sine', 0.03); }, { vary: 0.09, wet: 2 }],
  shot_tool: [40, (k, v = 0) => { k.metal(1500, 0.5, 3, 0.1, 0.13, 0, 480); k.noise(5200, 1800, 0.08, 0.16, 'highpass'); k.tone(240, 70, 0.1, 0.2 + v * 0.16, 'square'); }, { vary: 0.08, wet: 1.3 }],
  shot_fist: [40, (k) => { k.noise(900, 300, 0.08, 0.24); k.tone(130, 60, 0.07, 0.2); }],
  shot_drone: [70, (k) => { k.metal(1150, 2, 1.4, 0.06, 0.07, 0, 460); k.noise(4200, 1600, 0.04, 0.07, 'highpass'); }, { vary: 0.12 }],
  swing: [60, (k, v = 0.6) => { k.noise(480, 2300, 0.1, 0.22 * v + 0.05, 'bandpass', 1.8, 0, 0.05); k.noise(2300, 600, 0.09, 0.12 * v, 'bandpass', 1.6, 0.08, 0.02); }, { vary: 0.12 }],
  swing_blade: [60, (k, v = 0) => { k.noise(900, 4800, 0.09, 0.26, 'bandpass', 2.6, 0, 0.045); k.noise(4800, 1400, 0.1, 0.14, 'bandpass', 2.6, 0.08, 0.02); k.metal(2500 - v * 500, 1.51, 0.5, 0.24, 0.025 + v * 0.02, 0.05); }, { vary: 0.12 }],
  swing_hammer: [60, (k, v = 0) => { k.noise(200, 900, 0.17, 0.4, 'bandpass', 1.3, 0, 0.09); k.tone(70, 130, 0.16, 0.16 + v * 0.14, 'sine', 0, 0.06); k.metal(300, 1.4, 1, 0.1, 0.04, 0.02); }, { vary: 0.1 }],
  draw_gun: [60, (k) => { k.noise(1500, 2900, 0.05, 0.2, 'bandpass', 3); k.metal(780, 1.6, 2, 0.05, 0.1, 0.03); k.noise(2600, 1200, 0.05, 0.24, 'bandpass', 3, 0.13); k.metal(520, 1.7, 2.4, 0.07, 0.15, 0.13); }, UI],
  draw_melee: [60, (k) => { k.noise(1800, 6500, 0.2, 0.18, 'bandpass', 4, 0, 0.08); k.metal(1900, 1.51, 0.8, 0.5, 0.07, 0.1); }, UI],
  draw_psi: [60, (k) => { k.metal(420, 1.5, 1.6, 0.4, 0.12, 0, 840, 0.06); k.tone(840, 1260, 0.3, 0.06, 'triangle', 0.08, 0.05); }, UI],
  draw_fist: [60, (k) => k.noise(700, 1400, 0.1, 0.16, 'bandpass', 1.5), UI],

  // ---------- hits: v is how hard, and what it landed on ----------
  hit: [30, (k, v = 0.3) => { k.noise(1500, 220, 0.08, 0.3 + v * 0.2); k.tone(165, 52, 0.08, 0.28 + v * 0.2, 'square'); k.noise(600, 1500, 0.05, 0.12, 'bandpass', 5, 0.015); }, { vary: 0.14 }],
  hit_bug: [30, (k, v = 0.3) => { k.noise(3600, 1200, 0.035, 0.26, 'bandpass', 2); k.noise(1100, 260, 0.07, 0.26 + v * 0.2); k.tone(300, 80, 0.06, 0.18, 'square'); k.noise(2600, 900, 0.03, 0.14, 'bandpass', 4, 0.03); }, { vary: 0.18 }],
  hit_metal: [30, (k, v = 0.3) => { k.metal(k.rnd(380, 640), 1.73, 3, 0.16 + v * 0.1, 0.2); k.noise(5200, 2200, 0.05, 0.2, 'highpass'); k.tone(150, 60, 0.07, 0.22, 'square'); }, { vary: 0.12, wet: 1.5 }],
  crit: [60, (k) => { k.noise(4600, 300, 0.12, 0.34); k.tone(95, 34, 0.2, 0.5); k.metal(1250, 1.41, 2, 0.16, 0.1); }, { vary: 0.08, wet: 1.5, duck: 0.12 }],
  hurt: [160, (k, v = 0.4) => { k.growl(230, 105, 0.16 + v * 0.1, 0.24 + v * 0.14, 46, [620, 1300], 0, 0.01); k.noise(900, 180, 0.13, 0.32 + v * 0.2); k.tone(110, 40, 0.16, 0.3 + v * 0.3); }, { duck: 0.25 }],
  block: [80, (k) => { k.metal(860, 1.58, 2.6, 0.26, 0.24); k.noise(5000, 2600, 0.06, 0.18, 'highpass'); k.tone(170, 80, 0.08, 0.24, 'square'); }, { vary: 0.1, wet: 1.6 }],
  shieldup: [100, (k) => { k.metal(520, 2, 1, 0.6, 0.12, 0, 780, 0.12); k.chime([1040, 1560], 0.4, 0.05, 'sine', 0.08); }, { wet: 2 }],

  // ---------- monsters ----------
  die: [50, (k) => { k.growl(k.rnd(150, 200), 52, 0.5, 0.32, 28, [480, 980]); k.noise(700, 110, 0.3, 0.34); k.noise(500, 1600, 0.1, 0.2, 'bandpass', 3, 0.1); k.tone(80, 36, 0.14, 0.3, 'sine', 0.34); }, { vary: 0.16 }],
  die_bug: [40, (k) => { k.growl(k.rnd(620, 860), 170, 0.18, 0.18, 70, [1500, 3000], 0, 0.006); k.noise(3200, 500, 0.12, 0.3, 'bandpass', 1.6); k.noise(900, 200, 0.12, 0.26, 'lowpass', 1, 0.05); }, { vary: 0.2 }],
  die_machine: [60, (k) => { k.tone(420, 30, 0.7, 0.24, 'square'); k.noise(4000, 140, 0.45, 0.42); k.metal(240, 1.67, 4, 0.5, 0.26, 0.06); k.metal(610, 1.4, 3, 0.18, 0.12, 0.3); k.metal(430, 1.4, 3, 0.2, 0.1, 0.45); for (let i = 0; i < 4; i++) k.noise(k.rnd(3000, 6000), 1500, 0.03, 0.12, 'bandpass', 3, 0.1 + i * k.rnd(0.05, 0.12)); }, { wet: 1.6 }],
  petdie: [60, (k) => { k.tone(620, 50, 0.4, 0.16, 'square'); k.noise(3000, 250, 0.24, 0.24); k.metal(520, 1.7, 3, 0.2, 0.12, 0.08); }],
  alert_bug: [260, (k) => { for (let i = 0; i < 5; i++) k.noise(k.rnd(2600, 4200), 1900, 0.03, 0.2, 'bandpass', 5, i * 0.045); k.growl(900, 520, 0.24, 0.12, 80, [1700, 3100], 0.05); }, { vary: 0.16, wet: 1.6 }],
  alert_flesh: [300, (k) => { k.growl(110, 160, 0.5, 0.34, 26, [420, 900], 0, 0.12); k.noise(500, 900, 0.4, 0.1, 'bandpass', 2, 0, 0.12); }, { vary: 0.16, wet: 1.6 }],
  alert_machine: [300, (k) => { k.tone(55, 110, 0.6, 0.26, 'sawtooth', 0, 0.12); k.metal(330, 1.5, 2, 0.12, 0.2, 0.05); k.metal(330, 1.5, 2, 0.12, 0.2, 0.25); k.noise(600, 2400, 0.5, 0.12, 'bandpass', 2, 0, 0.2); }, { wet: 1.6 }],
  alert_elite: [900, (k) => { k.growl(70, 48, 1.1, 0.5, 19, [300, 760], 0, 0.08); k.tone(52, 34, 1.2, 0.4, 'sawtooth'); k.metal(196, 1.41, 1.5, 1.4, 0.16, 0.05); k.metal(208, 1.41, 1.5, 1.4, 0.14, 0.05); }, { duck: 0.4, hold: 0.5, wet: 2 }],
  voice_bug: [120, (k) => { const n = 2 + Math.floor(k.rnd(0, 4)); for (let i = 0; i < n; i++) k.noise(k.rnd(2200, 4600), 1800, 0.02, 0.15, 'bandpass', 6, i * 0.035); }, { vary: 0.25 }],
  voice_flesh: [200, (k) => k.growl(k.rnd(85, 130), 78, k.rnd(0.35, 0.8), 0.22, k.rnd(20, 34), [k.rnd(360, 560), 1000], 0, 0.1), { vary: 0.2 }],
  voice_machine: [200, (k) => { k.tone(k.rnd(60, 90), 52, 0.4, 0.14, 'sawtooth', 0, 0.06); k.metal(k.rnd(700, 1200), 0.5, 2, 0.08, 0.05, 0.1); }, { vary: 0.1 }],
  bite_bug: [60, (k) => { k.noise(3000, 1400, 0.03, 0.2, 'bandpass', 3); k.noise(2400, 900, 0.04, 0.24, 'bandpass', 3, 0.05); }, { vary: 0.2 }],
  bite_flesh: [80, (k) => { k.growl(170, 90, 0.16, 0.22, 40, [560, 1200], 0, 0.01); k.noise(420, 1500, 0.09, 0.2, 'bandpass', 1.6, 0.02); }, { vary: 0.16 }],
  stomp: [120, (k, v = 0.6) => { k.tone(92, 32, 0.2, 0.5 * v); k.noise(420, 90, 0.16, 0.4 * v); k.metal(210, 1.7, 2, 0.1, 0.09 * v, 0.02); }, { vary: 0.1, wet: 1.5 }],
  shout: [100, (k) => { k.growl(140, 220, 0.42, 0.44, 40, [640, 1300], 0, 0.04); k.growl(142, 214, 0.42, 0.3, 31, [500, 2300], 0, 0.05); }, { wet: 1.8 }],
  screech: [140, (k) => { k.growl(1050, 520, 0.34, 0.2, 90, [1900, 3400], 0, 0.02); k.noise(3400, 1300, 0.26, 0.16, 'bandpass', 5); }, { vary: 0.14, wet: 1.8 }],
  spit: [80, (k) => { k.noise(700, 2600, 0.06, 0.2, 'bandpass', 3); k.noise(1700, 420, 0.18, 0.3, 'bandpass', 2.4, 0.05); k.growl(300, 130, 0.14, 0.14, 60, [700, 1500]); }, { vary: 0.16 }],
  boss: [600, (k) => { k.growl(66, 40, 1.7, 0.75, 17, [260, 640], 0, 0.1); k.growl(99, 58, 1.5, 0.5, 23, [420, 1200], 0.04, 0.1); k.tone(49, 30, 1.8, 0.55, 'sawtooth'); k.noise(420, 80, 1.5, 0.5); k.metal(110, 1.41, 2.4, 2.2, 0.24); }, { duck: 0.65, hold: 1.1, wet: 2.4, vary: 0.02 }],

  // ---------- skills and big moments ----------
  explode: [45, (k, v = 0.8) => { k.noise(5200, 700, 0.06, 0.5 * v, 'highpass'); k.noise(1900, 50, 0.7, 0.9 * v); k.tone(130, 24, 0.6, 0.85 * v); k.noise(300, 60, 1.1, 0.35 * v, 'lowpass', 1, 0.05, 0.05); for (let i = 0; i < 4 * v; i++) k.noise(k.rnd(900, 2600), 400, 0.05, 0.12 * v, 'bandpass', 2, 0.2 + k.rnd(0, 0.45)); }, { duck: 0.5, wet: 1.8, vary: 0.1 }],
  slam: [80, (k, v = 1) => { k.tone(110, 22, 0.6, 0.95 * v); k.noise(900, 50, 0.45, 0.7 * v); k.metal(160, 1.67, 3, 0.4, 0.2 * v); for (let i = 0; i < 3; i++) k.noise(k.rnd(700, 1700), 300, 0.06, 0.12 * v, 'bandpass', 2, 0.15 + k.rnd(0, 0.35)); }, { duck: 0.45, wet: 1.8 }],
  rail: [80, (k) => { k.tone(3000, 70, 0.34, 0.26, 'sawtooth'); k.noise(8000, 300, 0.4, 0.5); k.tone(92, 26, 0.45, 0.65); k.metal(1400, 1.5, 4, 0.5, 0.12, 0.02, 200); }, { duck: 0.4, wet: 2.4 }],
  charge: [100, (k) => { k.noise(260, 3000, 0.36, 0.4, 'bandpass', 1, 0, 0.1); k.tone(60, 260, 0.34, 0.26, 'sawtooth', 0, 0.06); k.tone(90, 40, 0.16, 0.4); }, { wet: 1.3 }],
  throw: [80, (k) => { k.noise(420, 1700, 0.16, 0.2, 'bandpass', 2, 0, 0.05); k.metal(1300, 1.4, 1, 0.05, 0.05, 0.02); }, { vary: 0.12 }],
  gas: [100, (k) => { k.noise(4600, 2200, 1.1, 0.34, 'bandpass', 0.8, 0, 0.05); k.noise(900, 500, 0.7, 0.2, 'bandpass', 3); }],
  fire: [50, (k) => { k.noise(1500, 200, 0.45, 0.46); k.noise(500, 1100, 0.2, 0.2, 'bandpass', 1, 0, 0.05); k.tone(190, 70, 0.24, 0.2, 'sawtooth'); for (let i = 0; i < 4; i++) k.noise(k.rnd(1800, 4200), 1200, 0.02, 0.1, 'bandpass', 3, k.rnd(0.08, 0.4)); }, { vary: 0.12, wet: 1.4 }],
  flame: [90, (k) => k.noise(800, 260, 0.26, 0.17, 'lowpass', 1, 0, 0.05), { vary: 0.2 }],
  ice: [60, (k, v = 1) => { [1500, 2130, 2870, 3700].forEach((f, i) => k.metal(f * k.rnd(0.96, 1.04), 1.41, 0.5, 0.3, 0.07 * v, i * 0.022)); k.noise(7500, 3000, 0.22, 0.2 * v, 'highpass'); k.noise(1200, 300, 0.1, 0.2 * v); }, { vary: 0.1, wet: 2 }],
  volt: [50, (k, v = 1) => { for (let i = 0; i < 6; i++) k.noise(k.rnd(2200, 7000), 1200, 0.03, k.rnd(0.14, 0.34) * v, 'bandpass', 2.4, i * k.rnd(0.018, 0.034)); k.tone(118, 96, 0.2, 0.2 * v, 'sawtooth'); k.tone(70, 32, 0.16, 0.3 * v); }, { vary: 0.14, wet: 1.6 }],
  blink: [60, (k) => { k.metal(260, 2, 1.4, 0.15, 0.2, 0, 1900); k.noise(600, 5200, 0.14, 0.14, 'bandpass', 2.4); k.metal(1900, 2, 1, 0.24, 0.14, 0.11, 330); k.tone(100, 44, 0.14, 0.24, 'sine', 0.11); }, { wet: 2.2 }],
  summon: [80, (k) => { k.metal(330, 1.5, 2, 0.1, 0.16); k.metal(660, 1.5, 2, 0.13, 0.14, 0.09); k.noise(900, 2600, 0.1, 0.16, 'bandpass', 3, 0.18); k.tone(80, 160, 0.28, 0.16, 'sawtooth', 0.05); }, { wet: 1.4 }],
  stim: [80, (k) => { k.noise(2400, 6200, 0.12, 0.16, 'highpass'); k.tone(260, 640, 0.3, 0.16, 'triangle', 0.05); k.tone(520, 1280, 0.26, 0.06, 'sine', 0.09); k.tone(70, 48, 0.12, 0.3, 'sine', 0.16); }],
  crate: [50, (k) => { k.noise(2400, 300, 0.12, 0.42); k.tone(210, 80, 0.1, 0.26, 'square'); for (let i = 0; i < 5; i++) k.noise(k.rnd(700, 2200), 400, 0.04, 0.2, 'bandpass', 4, k.rnd(0.04, 0.3)); }, { vary: 0.14, wet: 1.4 }],
  rock_chip: [45, (k, v = 0.3) => { k.noise(k.rnd(2600, 4200), 900, 0.035, 0.2 + v * 0.14, 'bandpass', 2.4); k.tone(k.rnd(200, 300), 90, 0.04, 0.12 + v * 0.12, 'triangle'); for (let i = 0; i < 2 + v * 3; i++) k.noise(k.rnd(1500, 3600), 800, 0.018, 0.1, 'bandpass', 5, k.rnd(0.05, 0.26)); }, { vary: 0.2, wet: 1.5 }],
  bell: [300, (k) => { for (const t of [0, 0.24]) { k.metal(1180, 1.505, 1.3, 1.4, 0.24, t); k.metal(590, 2.41, 0.8, 1.7, 0.12, t); k.noise(5200, 2200, 0.03, 0.2, 'bandpass', 2, t); } }, { vary: 0, wet: 1.6 }],
  knock: [600, (k) => { for (const t of [0, 0.2, 0.4]) { k.tone(170, 74, 0.1, 0.6, 'sine', t); k.noise(1100, 300, 0.045, 0.4, 'lowpass', 1, t); k.noise(2600, 900, 0.02, 0.12, 'bandpass', 2, t); } }, { vary: 0.05, wet: 2.6 }],
  spikes: [70, (k) => { k.noise(2600, 700, 0.05, 0.4, 'bandpass', 2); k.metal(520, 1.51, 2.2, 0.35, 0.2); k.metal(1330, 1.41, 1, 0.5, 0.09, 0.01); k.tone(120, 46, 0.1, 0.4); }, { vary: 0.08, wet: 1.8 }],
  spikes_warn: [70, (k) => { k.noise(1300, 2100, 0.04, 0.22, 'bandpass', 5); k.metal(880, 1.6, 1.2, 0.05, 0.09, 0.03); k.noise(1700, 1200, 0.05, 0.16, 'bandpass', 5, 0.09); }, { vary: 0.06, wet: 1.4 }],
  burn: [260, (k) => { k.noise(5200, 2200, 0.3, 0.3, 'bandpass', 0.9, 0, 0.03); k.noise(900, 300, 0.2, 0.16); for (let i = 0; i < 3; i++) k.noise(k.rnd(2200, 5200), 1500, 0.02, 0.14, 'bandpass', 4, k.rnd(0.02, 0.24)); }, { vary: 0.12 }],
  chill: [500, (k) => { [2100, 2790, 3560, 4420].forEach((f, i) => k.metal(f * k.rnd(0.97, 1.03), 1.41, 0.4, 0.5, 0.05, i * 0.035)); k.noise(6800, 3600, 0.4, 0.12, 'highpass', 0.7, 0, 0.1); }, { vary: 0.08, wet: 1.8 }],
  rock_break: [60, (k, v = 0.6) => { k.noise(1500, 110, 0.32, 0.5 * v + 0.14); k.tone(120, 38, 0.2, 0.42 * v + 0.1); for (let i = 0; i < 9; i++) k.noise(k.rnd(500, 2400), 260, 0.045, k.rnd(0.1, 0.24), 'bandpass', 3, k.rnd(0.05, 0.6)); }, { vary: 0.16, wet: 1.8, duck: 0.12 }],

  // ---------- loot, money and menus ----------
  chest: [100, (k) => { k.metal(180, 1.67, 2, 0.2, 0.2); k.noise(700, 2600, 0.3, 0.2, 'bandpass', 3, 0.04, 0.08); k.noise(3000, 700, 0.3, 0.16, 'bandpass', 2, 0.2); k.chime([523, 659, 784, 1046], 0.3, 0.07, 'triangle', 0.07); }, { wet: 1.6 }],
  credits: [50, (k) => { k.metal(1760, 1.5, 0.6, 0.09, 0.08); k.metal(2350, 1.5, 0.6, 0.18, 0.08, 0.05); k.metal(k.rnd(2700, 3200), 1.5, 0.5, 0.12, 0.04, 0.1); }, { ui: true, wet: 0, vary: 0.05 }],
  pickup: [40, (k) => { k.tone(420, 580, 0.07, 0.16, 'triangle'); k.noise(2200, 900, 0.05, 0.12); }, { ui: true, wet: 0, vary: 0.05 }],
  lamp: [60, (k, v = 1) => { k.metal(v ? 1250 : 820, 1.6, 1.4, 0.05, 0.14); k.noise(3800, 1500, 0.03, 0.1, 'highpass'); if (v) k.tone(180, 320, 0.12, 0.05, 'triangle', 0.02); }, { ui: true, wet: 0.4, vary: 0.04 }],
  equip: [40, (k) => { k.noise(2600, 500, 0.07, 0.24); k.metal(340, 1.67, 2, 0.1, 0.16); k.noise(1500, 900, 0.04, 0.14, 'bandpass', 3, 0.08); }, { ui: true, wet: 0, vary: 0.08 }],
  ui: [25, (k) => { k.tone(720, 900, 0.03, 0.06, 'square'); k.noise(3600, 2400, 0.015, 0.06, 'highpass'); }, UI],
  open: [40, (k) => { k.noise(500, 2300, 0.11, 0.13, 'bandpass', 1.6, 0, 0.04); k.metal(520, 1.5, 1, 0.09, 0.07, 0.07); }, UI],
  close: [40, (k) => { k.noise(2300, 500, 0.1, 0.12, 'bandpass', 1.6, 0, 0.01); k.metal(390, 1.5, 1, 0.07, 0.06, 0.05); }, UI],
  error: [120, (k) => { k.tone(190, 170, 0.1, 0.14, 'square'); k.tone(142, 132, 0.15, 0.14, 'square', 0.1); }, UI],
  reel: [30, (k) => { k.metal(k.rnd(620, 680), 1.4, 1.4, 0.03, 0.12); k.noise(2600, 1400, 0.02, 0.1, 'bandpass', 3); }, UI],
  reel_stop: [30, (k, v = 0) => { k.metal(330 * 2 ** (v * 0.6), 1.5, 2, 0.24, 0.2); k.noise(1800, 400, 0.07, 0.3); k.tone(110, 60, 0.1, 0.3); k.chime([660 * 2 ** (v * 0.6)], 0.3, 0.1); }, UI],
  drop_normal: [50, (k) => { k.metal(300, 1.67, 1.4, 0.08, 0.1); k.noise(1400, 500, 0.05, 0.12); }, { ui: true, wet: 0.5, vary: 0.12 }],
  drop_magic: [50, (k) => k.chime([880, 1174], 0.2, 0.09), LOOT], drop_rare: [80, (k) => { k.chime([784, 988, 1318], 0.34, 0.12); k.tone(196, 196, 0.4, 0.12); }, LOOT],
  drop_chip: [80, (k) => { k.chime([1318, 1318, 1760], 0.2, 0.08, 'square', 0.07); k.metal(660, 2, 1.5, 0.3, 0.08, 0.14); }, LOOT],
  drop_set: [200, (k) => { k.chime([523, 659, 784, 1046, 1318], 0.6, 0.14, 'triangle', 0.08); k.tone(130, 130, 1.1, 0.24); k.tone(196, 196, 1, 0.12, 'triangle', 0.1); }, { ...LOOT, duck: 0.6, hold: 0.8 }],
  drop_unique: [200, (k) => { k.tone(98, 98, 1.8, 0.36); k.tone(49, 49, 1.6, 0.3); k.chime([392, 523, 659, 784, 1046, 1568], 0.9, 0.15, 'triangle', 0.09); k.metal(196, 1.41, 1, 2, 0.14); k.noise(5000, 11000, 1.1, 0.07, 'highpass', 1, 0.3, 0.3); }, { ...LOOT, duck: 0.75, hold: 1.3 }],
  protocol: [200, (k) => { k.tone(82, 82, 2, 0.4); k.tone(41, 82, 1.2, 0.3, 'sawtooth', 0, 0.4); k.chime([330, 440, 554, 659, 880, 1108, 1318], 0.9, 0.11, 'sawtooth', 0.07); k.noise(400, 7000, 0.7, 0.14, 'bandpass', 2, 0, 0.45); }, { ...LOOT, duck: 0.75, hold: 1.4 }],
  level: [200, (k) => { k.chime([523, 659, 784, 1046, 1318], 0.8, 0.16, 'triangle', 0.1); k.tone(131, 262, 1, 0.26); k.tone(65, 65, 1.2, 0.3); k.noise(700, 6000, 0.8, 0.12, 'bandpass', 1.5, 0, 0.4); }, { ...LOOT, duck: 0.65, hold: 1 }],
  portal: [200, (k) => { k.metal(110, 2, 3, 0.9, 0.24, 0, 440, 0.2); k.noise(400, 4200, 0.8, 0.24, 'bandpass', 3, 0, 0.25); k.tone(55, 110, 0.9, 0.3, 'sine', 0, 0.2); k.metal(880, 1.5, 1, 0.8, 0.07, 0.35); }, { wet: 2.4 }],
  // Contract jobs. v is how far along it is
  pump_start: [300, (k) => { k.metal(190, 1.67, 3, 0.3, 0.26); k.tone(34, 62, 1.3, 0.34, 'sawtooth', 0.12, 0.5); k.noise(300, 900, 1.2, 0.26, 'bandpass', 2, 0.1, 0.5); for (let i = 0; i < 4; i++) k.metal(260 + i * 30, 1.6, 2, 0.08, 0.12, 0.3 + i * 0.26); }, { wet: 2 }],
  pump: [200, (k, v = 0) => { k.tone(58 + v * 26, 36, 0.24, 0.42); k.noise(420 + v * 300, 160, 0.2, 0.3, 'lowpass', 1); k.metal(210 + v * 70, 1.67, 2.4, 0.12, 0.12, 0.02); k.noise(1500, 3200 + v * 1500, 0.26, 0.1, 'bandpass', 2, 0.3, 0.06); }, { vary: 0.03, wet: 1.8 }],
  cart_roll: [200, (k) => { k.noise(260, 180, 0.7, 0.24, 'lowpass', 2, 0, 0.12); for (const t of [0.02, 0.14, 0.44, 0.56]) { k.metal(k.rnd(300, 360), 1.71, 2.4, 0.07, 0.12, t); k.noise(1900, 700, 0.03, 0.12, 'bandpass', 3, t); } }, { vary: 0.08, wet: 1.7 }],
  job_step: [300, (k) => { k.metal(170, 1.67, 2, 0.3, 0.2); k.chime([392, 523, 659], 0.5, 0.12, 'triangle', 0.09); }, { wet: 1.8, duck: 0.3, hold: 0.4 }],
  job_done: [400, (k) => { k.chime([392, 523, 659, 784, 1046], 0.9, 0.15, 'triangle', 0.09); k.tone(98, 196, 0.9, 0.24); k.noise(700, 5000, 0.6, 0.1, 'bandpass', 1.5, 0, 0.3); }, { ...LOOT, duck: 0.6, hold: 0.9 }],
  lift: [300, (k) => { k.metal(150, 1.67, 3, 0.35, 0.3); k.tone(48, 84, 1.7, 0.4, 'sawtooth', 0.1, 0.4); k.noise(260, 760, 1.6, 0.3, 'bandpass', 2, 0.1, 0.4); for (let i = 0; i < 7; i++) k.metal(300, 1.6, 2, 0.05, 0.08, 0.3 + i * 0.2); k.metal(130, 1.67, 3, 0.5, 0.3, 1.9); }, { wet: 2, duck: 0.4, hold: 1.2, vary: 0.02 }],
  death: [500, (k) => { k.growl(200, 60, 0.9, 0.4, 24, [520, 1000]); k.tone(120, 26, 2.4, 0.6, 'sawtooth'); k.metal(98, 1.41, 2, 3, 0.3, 0.2); k.metal(73, 1.41, 2, 3.2, 0.26, 0.9); k.noise(500, 60, 2, 0.4); }, { duck: 0.9, hold: 2.4, wet: 2.4, vary: 0 }],
  heart: [200, (k, v = 0.5) => { k.tone(74, 38, 0.13, 0.5 + v * 0.35); k.tone(62, 34, 0.15, 0.36 + v * 0.3, 'sine', 0.2); }, { ui: true, wet: 0, vary: 0.02 }],
  revive_tick: [200, (k, v = 0) => k.tone(330 * 2 ** v, 340 * 2 ** v, 0.09, 0.12, 'triangle'), UI],

  // ---------- feet: rock, metal plate, rails ----------
  step_rock: [90, (k, v = 0.5) => { k.noise(900, 240, 0.055, 0.17 * v); k.tone(105, 55, 0.05, 0.16 * v); k.noise(k.rnd(2600, 4200), 1500, 0.03, 0.05 * v, 'bandpass', 2, 0.03); }, { vary: 0.16 }],
  step_metal: [90, (k, v = 0.5) => { k.metal(k.rnd(250, 330), 1.71, 1.8, 0.1, 0.09 * v); k.noise(1700, 500, 0.04, 0.13 * v); k.tone(120, 60, 0.05, 0.15 * v); }, { vary: 0.12, wet: 1.6 }],
  step_flesh: [90, (k, v = 0.5) => { k.noise(380, 1200, 0.07, 0.2 * v, 'bandpass', 3); k.tone(95, 48, 0.07, 0.16 * v); }, { vary: 0.2 }],
  servo: [200, (k, v = 0.5) => k.tone(k.rnd(300, 340), 420, 0.07, 0.022 * v, 'sawtooth', 0, 0.02), { vary: 0.1 }],

  // ---------- things you hear going on in the dark ----------
  far_drip: [100, (k) => { const f = k.rnd(900, 1700); k.tone(f, f * 1.7, 0.045, 0.16); k.tone(f * 1.2, f * 1.9, 0.04, 0.07, 'sine', k.rnd(0.12, 0.22)); }, FAR],
  far_creak: [400, (k) => { k.growl(k.rnd(70, 120), k.rnd(60, 150), k.rnd(0.7, 1.5), 0.16, k.rnd(9, 16), [700, 1900], 0, 0.2); k.metal(k.rnd(150, 240), 1.67, 1, 1.2, 0.05, 0.3); }, FAR],
  far_rocks: [400, (k) => { k.noise(300, 70, 1.2, 0.4, 'lowpass', 1, 0, 0.1); for (let i = 0; i < 8; i++) k.noise(k.rnd(400, 1500), 260, 0.05, k.rnd(0.06, 0.2), 'bandpass', 3, k.rnd(0.1, 1.3)); }, FAR],
  far_clang: [400, (k) => { const f = k.rnd(150, 320); k.metal(f, 1.67, 2.4, 1.6, 0.18); k.metal(f * 1.02, 1.41, 1.6, 1.2, 0.09, k.rnd(0.2, 0.5)); }, FAR],
  far_howl: [400, (k) => { const f = k.rnd(150, 240); k.growl(f, f * 0.55, k.rnd(1, 1.8), 0.2, 21, [430, 1050], 0, 0.3); }, FAR],
  far_skitter: [400, (k) => { const n = 9 + Math.floor(k.rnd(0, 8)); for (let i = 0; i < n; i++) k.noise(k.rnd(2200, 4800), 1700, 0.018, 0.1, 'bandpass', 5, i * k.rnd(0.03, 0.055)); }, FAR],
  far_steam: [400, (k) => k.noise(4200, 2600, k.rnd(0.5, 1.2), 0.16, 'bandpass', 0.9, 0, 0.08), FAR],
  far_buzz: [400, (k) => { for (let i = 0; i < 5; i++) { const t = k.rnd(0, 0.5); k.tone(100, 100, 0.05, 0.08, 'sawtooth', t); k.noise(5200, 3000, 0.03, 0.07, 'bandpass', 2, t); } }, FAR],
  far_heave: [400, (k) => { k.tone(44, 34, 1.3, 0.4, 'sine', 0, 0.4); k.noise(240, 420, 1.1, 0.24, 'bandpass', 3, 0, 0.4); }, FAR],
  far_gust: [400, (k) => k.noise(300, 700, k.rnd(1.4, 2.6), 0.24, 'bandpass', 1.6, 0, 1), { ...FAR, wet: 1 }],
  far_radio: [400, (k) => { k.noise(1900, 1700, 0.5, 0.05, 'bandpass', 5, 0, 0.02); for (let i = 0; i < 6; i++) k.growl(k.rnd(120, 190), 130, k.rnd(0.05, 0.11), 0.045, 60, [k.rnd(500, 900), k.rnd(1500, 2300)], i * 0.085, 0.01); }, { ...FAR, wet: 1 }],
  far_tannoy: [400, (k) => k.chime([659, 523], 0.7, 0.05, 'triangle', 0.32), FAR],
  far_bell: [400, (k) => { k.metal(98, 1.41, 1.6, 4, 0.3); k.metal(196, 2.76, 0.7, 2.6, 0.12); k.metal(49, 2, 1, 3.4, 0.26); }, { ...FAR, vary: 0 }],
};

/** Set by measuring each one, so hiss and metal, long and short, end up as loud as they should be next to each other. */
const LEVEL = { spikes_warn: 2.6, shot_shotgun: 0.75, shot_fist: 1.32, shot_drone: 1.62, swing: 3.94, swing_blade: 2.51, swing_hammer: 1.27, draw_gun: 2.07, draw_melee: 1.53, draw_psi: 1.04, draw_fist: 4.42, alert_bug: 1.66, voice_bug: 4.32, voice_flesh: 0.77, voice_machine: 0.46, bite_bug: 4.12, bite_flesh: 1.51, spit: 1.91, throw: 2.72, flame: 2.24, rock_chip: 1.82, credits: 1.6, pickup: 1.88, equip: 1.35, ui: 2.48, open: 2.09, close: 2.19, error: 1.16, reel: 2.04, drop_normal: 1.76, drop_magic: 2.14, drop_rare: 1.26, drop_chip: 1.43, drop_set: 1.19, revive_tick: 2.26, servo: 2.21, far_drip: 1.53, far_creak: 1.35, far_rocks: 2.19, far_howl: 0.93, far_skitter: 4.9, far_buzz: 1.76, far_heave: 0.53, far_gust: 2.51, far_radio: 3.2, far_tannoy: 1.22, far_bell: 0.68, gas: 0.62, lift: 0.76, portal: 0.65, slam: 0.84, pump: 0.7, cart_roll: 2.3, job_step: 1.2, job_done: 1.65 };
for (const k in LEVEL) SOUNDS[k][2] = { ...SOUNDS[k][2], vol: LEVEL[k] };
