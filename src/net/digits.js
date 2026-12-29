// The six digits a friend types to join. They are the host's address on this network, written shorter, so nobody has to look anything up:
// the last two of its four numbers, and which kind of home network it is on. The same computer mostly keeps the same code.
export const PORT = 5173;
/** How many can play together, the host included. */
export const SEATS = 6;
/** How nearly every home, office and phone hotspot numbers its network. On any other there is no code, only the address. */
const NETS = ['192.168', '10.0', '172.20', '172.16', '10.1', '10.10', '10.2', '10.100', '172.17', '172.18', '172.19', '172.21', '172.31', '10.8', '10.42'];
/** Stirred, so that it looks like a code, and two computers side by side have codes that are nothing like each other. BACK undoes MIX. */
const ALL = NETS.length * 65536, MIX = 611953, BACK = 502417, ADD = 271828;

/** @param ip such as '192.168.1.20'. Returns '' if there is no code for it. */
export function codeFor(ip) {
  const n = String(ip).split('.').map(Number), net = NETS.indexOf(`${n[0]}.${n[1]}`); if (n.length !== 4 || net < 0 || !n.every((x) => Number.isInteger(x) && x >= 0 && x < 256)) return '';
  return String(((net * 65536 + n[2] * 256 + n[3]) * MIX + ADD) % ALL).padStart(6, '0');
}
/** The other way round. Spaces and dashes do not matter. Returns '' if that is no code. */
export function addressOf(code) {
  const t = String(code).replace(/[\s-]/g, ''); if (!/^\d{6}$/.test(t) || Number(t) >= ALL) return '';
  const n = ((Number(t) - ADD + ALL) % ALL) * BACK % ALL; return `${NETS[n >> 16]}.${(n >> 8) & 255}.${n & 255}`;
}
/** The codes for the addresses a game is open at, the likeliest first. */
export const codesOf = (urls) => urls.map((u) => new URL(u)).filter((u) => Number(u.port) === PORT).map((u) => codeFor(u.hostname)).filter(Boolean);
/** As it is easiest to read out: 482 913. */
export const spaced = (code) => `${code.slice(0, 3)} ${code.slice(3)}`;
