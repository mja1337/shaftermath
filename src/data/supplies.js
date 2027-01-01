// Stims and energy cells come in five grades, one for each zone. All of yours are always the same grade: the best you have found or bought.
import { FLOORS, ZONES, zoneOf, THREATS } from './depth.js';

/** The colour of each player's recall beacon: its light, and a deeper one. The host is first, and so are you when you play alone. Everybody sees the same colours. */
export const BEACON_HUES = [['#7fd8ff', '#4f9dff'], ['#ffb45e', '#ff8420'], ['#a6ff7a', '#36d44e'], ['#ff9cec', '#ee4fd0'], ['#fff2a0', '#ffd83c'], ['#cbb0ff', '#8d52ff']], beaconHue = (seat) => BEACON_HUES[seat] || BEACON_HUES[0];

/** pct: how much of your life or energy it brings back, on top of a flat amount. now: how much of that is there at once. secs: how long the rest takes. price: times the usual. */
export const GRADES = {
  stim: [{ pct: 50, now: 8, secs: 2.2, price: 1 }, { pct: 55, now: 10, secs: 1.9, price: 1.2 }, { pct: 60, now: 12, secs: 1.6, price: 1.4 }, { pct: 65, now: 15, secs: 1.3, price: 1.6 }, { pct: 70, now: 18, secs: 1.1, price: 1.8 }],
  cell: [{ pct: 50, now: 0, secs: 1.6, price: 1 }, { pct: 60, now: 0, secs: 1.4, price: 1.2 }, { pct: 70, now: 0, secs: 1.2, price: 1.4 }, { pct: 80, now: 0, secs: 1, price: 1.6 }, { pct: 90, now: 0, secs: 0.8, price: 1.8 }],
};
export const FLAT = { stim: 30, cell: 20 };
/** Seconds until you can use another one. The same for every grade. */
export const WAIT = { stim: 1.6, cell: 1 };
export const TOP_GRADE = 5;
const ROMAN = ['', ' II', ' III', ' IV', ' V'], NAME = { stim: 'Stim', cell: 'Energy Cell' };
export const gradeMark = (n) => ROMAN[n - 1].trim();
export const gradeName = (kind, n) => NAME[kind] + ROMAN[n - 1];
export const gradeText = (kind, n) => { const g = GRADES[kind][n - 1]; return `Restores ${g.pct}% of your ${kind === 'stim' ? 'life' : 'energy'} over ${g.secs} ${g.secs === 1 ? 'second' : 'seconds'}`; };
/** The grade that is found on a floor. */
export const gradeAt = (floor) => (floor > FLOORS ? TOP_GRADE : floor > 0 ? zoneOf(floor) + 1 : 1);
/** What Doc Imre has: as good as anything this shift has reached, and never worse than what you carry. */
export const soldGrade = (hero, run) => Math.max(hero.grades.stim, hero.grades.cell, ...run.lifts.map(gradeAt));
/** Reads the grades from a save. Characters from before there were any get what the floors they had reached would have given them. */
export function cleanGrades(hero) {
  const g = hero.grades, ok = (v) => (Number.isInteger(v) ? Math.min(TOP_GRADE, Math.max(1, v)) : 1);
  const earned = () => Math.max(1, ...(hero.run?.lifts || []).map(gradeAt), ...ZONES.map((z, i) => (hero.quests && THREATS.some((t) => hero.quests[z.boss + t]) ? Math.min(TOP_GRADE, i + 2) : 1)));
  if (g) hero.grades = { stim: ok(g.stim), cell: ok(g.cell) }; else { const n = earned(); hero.grades = { stim: n, cell: n }; }
}
