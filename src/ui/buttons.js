// What a controller's buttons are called, and the signs PlayStation puts on four of them. Everything that names a button asks here.
// A button is known by its Xbox name. What it does goes by where it sits, so cross is A, circle is B, square is X and triangle is Y.
import { settings } from '../core/save.js';

const SONY = { A: '✕', B: '○', X: '□', Y: '△', LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', LS: 'L3', RS: 'R3', View: 'Create', Menu: 'Options', '': 'PlayStation controller' };
const NAMES = { xbox: { '': 'Xbox controller' }, ps5: SONY, ps4: { ...SONY, View: 'Share' } };
/** What kind of controller this is, going by what the browser calls it. Anything unknown gets the Xbox names, as most of them copy that one. */
export const kindOfPad = (id = '') => (/dualshock|\bPS4\b|0?54c.*0?(9cc|5c4|ba0)\b/i.test(id) ? 'ps4' : /dualsense|playstation|\bPS5\b|(^|\W)0?54c(\W|$)/i.test(id) ? 'ps5' : 'xbox');
let found = 'xbox';
/** The controller in use. Returns whether its buttons are called something else than the last one's. */
export function usePad(id) { const was = found; found = kindOfPad(id); return was !== found; }
/** The setting: as the controller says, or one of the two whatever it says. Some programs make every controller look like an Xbox one to the browser. */
export const BUTTONS = { auto: 'Automatic', xbox: 'Xbox', ps5: 'PlayStation' };
const kind = () => (settings.buttons && settings.buttons !== 'auto' && NAMES[settings.buttons] ? settings.buttons : found);
/** What to call a button: cap('A') is 'A' or '✕'. cap('') is the controller itself. */
export const cap = (k) => NAMES[kind()][k] ?? k;

const draw = (name, color, inner) => `<svg class="ps" viewBox="0 0 16 16" role="img" aria-label="${name}" fill="none" stroke="${color}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
const SIGNS = { '✕': draw('cross', '#8fc1ff', '<path d="M3 3l10 10M13 3L3 13"/>'), '○': draw('circle', '#ff8f94', '<circle cx="8" cy="8" r="5.6"/>'), '□': draw('square', '#f0a3df', '<path d="M2.8 2.8h10.4v10.4H2.8z"/>'), '△': draw('triangle', '#74e0bb', '<path d="M8 2.2l6 10.9H2z"/>') };
/** Draws the four signs in a piece of the page. What is inside a tag stays as it is. */
export const signs = (html) => (/[✕○□△]/.test(html) ? html.replace(/(<[^>]*>)|[✕○□△]/g, (m, tag) => tag || SIGNS[m]) : html);
