// What a player copies when something is wrong, so that whoever looks into it knows where and on what it happened. Nothing in it says who they are.
import { CLASSES, SKILLS } from '../data/classes.js';
import { FORMS, formOf } from '../data/forms.js';
import { floorName, floorLabel } from '../data/depth.js';
import { TIER_NAMES } from '../data/monsters.js';
import { itemName } from '../game/items.js';
import { machine } from '../net/journal.js';
import { summary, card } from './perf.js';
import { settings } from '../core/save.js';
import { health } from '../core/audio.js';

/** Mistakes the game ran into since the page was opened. The same one is counted, not listed again. */
export const faults = [];
export function fault(e, clock = () => new Date()) {
  const text = String(e?.message || e || 'Unknown').slice(0, 160), spot = /([\w-]+\.js)(?:\?[^:]*)?:(\d+)/.exec(e?.stack || ''), said = `${text}${spot ? ` (${spot[1]}:${spot[2]})` : ''}`, was = faults.find((f) => f.said === said);
  if (was) was.n++; else if (faults.length < 8) faults.push({ said, n: 1, at: clock() });
}
const two = (n) => String(n).padStart(2, '0'), day = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`, spell = (s) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min` : `${Math.max(1, Math.round(s / 60))} min`);
const place = (f) => (f ? `${floorLabel(f)}, ${floorName(f)}` : 'town');

/** @param o renderer, perf, deaths: the ones since the page was opened, input: 'mouse', 'pad' or 'touch' */
export function tell(G, { renderer: r, perf, deaths = [], input = 'mouse' } = {}, now = new Date()) {
  const L = [`Shaftermath report, ${day(now)}`, 'What went wrong: ', '']; const made = globalThis.document?.lastModified && new Date(document.lastModified); if (made && now - made > 60000) L.push(`Game version: ${day(made)}`);
  if (G) {
    const h = G.hero, w = h.equip.weapon, skills = Object.entries(h.skills).filter(([, n]) => n).sort((a, b) => b[1] - a[1]).map(([id, n]) => { const f = formOf(h, id); return `${SKILLS[id].name} ${n}${f ? ` (${FORMS[id][f - 1].name})` : ''}`; });
    L.push(`Playing: ${CLASSES[h.cls].name}, level ${h.level}${h.hardcore ? ', Hardcore' : ''}, ${spell(h.played)} played, ${h.deaths} death${h.deaths === 1 ? '' : 's'}`, `Where: ${place(G.level.floor)}, ${TIER_NAMES[h.run.tier] || `Threat Level ${h.run.tier}`}${h.run.job ? ', on a contract' : ''}${h.run.daily ? ', daily shift' : ''}${G.party ? `, co-op with ${G.party.size} players${G.guest ? ' (joined)' : ' (host)'}` : ''}`, `Mine: ${h.run.seed}`);
    L.push(`Life ${Math.round(G.p.life)} of ${Math.round(G.S.maxLife)}, armour ${Math.round(G.S.armour)}, ${Math.round(G.S.dps)} damage a second, ${h.stims} stims`, `Weapon: ${w ? itemName(w) : 'none'}`, `Skills: ${skills.join(', ') || 'none'}`);
  } else L.push('Playing: nobody, this is from the title screen');
  if (deaths.length) L.push(`Deaths since the page was opened: ${deaths.slice(-5).map((d) => `${d.by} on ${place(d.floor)} at level ${d.level}`).join('; ')}`);
  const S = perf ? summary(perf.ms) : null; L.push('', `Played on: ${machine(r?.quality || 'Classic 2D')}`, `With: ${{ pad: 'a controller', touch: 'touch' }[input] || 'mouse and keyboard'}`); if (r) L.push(`Graphics: ${card(r)}, setting ${settings.graphics}`);
  if (S?.fps) L.push(`Frame rate just now: ${Math.round(S.fps)} a second, slowest 1% ${Math.round(S.low)}${r?.T ? `, drawn at ${r.T.w} x ${r.T.h}` : ''}`);
  L.push(`Sound: ${health()}`); L.push(`Errors: ${faults.length ? faults.map((f) => `${f.said}${f.n > 1 ? ` x${f.n}` : ''} at ${two(f.at.getHours())}:${two(f.at.getMinutes())}`).join('; ') : 'none'}`); return L.join('\n');
}
