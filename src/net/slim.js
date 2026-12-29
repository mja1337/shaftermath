// The smallest an invitation or a reply can be, so that it fits in a QR code that any camera can read. A browser describes its end of a line in about 500 letters,
// and all but a few are the same every time. So only those few are sent, and the other side writes the rest again. Anything unusual is left as it is: see pack() in core/code.js.
const ENDS = ['actpass', 'active', 'passive'], WORD = /^[\w+/-]{1,64}$/, MOST = 6;
const HIDDEN = /^([\da-f]{8})-([\da-f]{4})-([\da-f]{4})-([\da-f]{4})-([\da-f]{12})\.local$/i, hex = (l) => [...l].map((x) => x.toString(16).padStart(2, '0')).join(''), unhex = (s) => s.match(/../g).map((x) => parseInt(x, 16));
/** An address the whole internet can see. It is no use to somebody on the same Wi-Fi if there is one for home, and nobody else's business. */
const open = (a) => a?.[0] === 2 && (a[1] & 0xe0) === 0x20;
const four = (a) => { const n = a.split('.').map(Number); return n.length === 4 && n.every((x) => Number.isInteger(x) && x >= 0 && x < 256) ? n : null; };
/** An address as bytes, after one that says which kind it is: a made-up name, four numbers, or eight. */
function where(a) {
  const h = HIDDEN.exec(a); if (h) return [0, ...unhex(h.slice(1).join(''))]; const n = four(a); if (n) return [1, ...n];
  if (!/^[\da-f:]+$/i.test(a) || a.split('::').length > 2) return null; const [l, r] = a.split('::').map((s) => (s ? s.split(':') : [])), gap = 8 - l.length - (r?.length || 0); if (r ? gap < 1 : gap) return null;
  const all = [...l, ...(r ? [...Array(gap).fill('0'), ...r] : [])]; return all.every((x) => x.length && x.length < 5) ? [2, ...all.flatMap((x) => unhex(x.padStart(4, '0')))] : null;
}

/** @param data what goes in a 'join' or a 'reply'. Returns it as bytes, or null if there is something in it that would be lost. */
export function slim(kind, data) {
  const { sdp, id, info, v } = data, one = (r) => r.exec(sdp)?.[1].trim(), out = [], word = (s) => { const b = new TextEncoder().encode(s); out.push(b.length, ...b); };
  const end = ENDS.indexOf(one(/^a=setup:(.+)$/m)), user = one(/^a=ice-ufrag:(.+)$/m), pass = one(/^a=ice-pwd:(.+)$/m), print = one(/^a=fingerprint:sha-256 ([\dA-F:]{95})\s*$/im), most = Number(one(/^a=max-message-size:(\d+)/m) || 65536);
  if (!['join', 'reply'].includes(kind) || end < 0 || !print || ![user, pass, id].every((s) => WORD.test(s || '')) || one(/^a=mid:(.+)$/m) !== '0' || one(/^a=sctp-port:(\d+)/m) !== '5000' || !(most < 2 ** 32) || sdp.match(/^m=/gm)?.length !== 1) return null;
  const ways = [...sdp.matchAll(/^a=candidate:\S+ 1 udp (\d+) (\S+) (\d+) typ host/gim)].sort((a, b) => b[1] - a[1]).map((m) => [where(m[2]), Number(m[3])]).filter(([a], i, all) => !open(a) || !all.some(([q]) => q?.[0] === 1)); if (!ways.length || ways.some(([a, p]) => !a || !(p > 0 && p < 65536))) return null;
  if (kind === 'join') { out.push(v, Math.min(255, info.level), (info.players & 15) | (info.hardcore ? 16 : 0)); word(String(info.name).slice(0, 14)); } word(id); out.push(end); word(user); word(pass); out.push(...unhex(print.replace(/:/g, '')), most >>> 24, (most >> 16) & 255, (most >> 8) & 255, most & 255);
  for (const [a, p] of ways.slice(0, MOST)) out.push(...a, p >> 8, p & 255); return out.every((x) => Number.isInteger(x) && x >= 0 && x < 256) ? Uint8Array.from(out) : null;
}
/** The other way round, as pack() was given it. It throws if any of it is missing. */
export function full(kind, b) {
  let at = 0; const take = (n) => { if (at + n > b.length) throw new Error('Too short'); return b.subarray(at, at += n); }, one = () => take(1)[0], word = () => new TextDecoder().decode(take(one())), sure = (s) => { if (!WORD.test(s)) throw new Error('Not a link'); return s; }, d = {};
  if (kind === 'join') { d.v = one(); const level = one(), n = one(); d.info = { name: word(), level, players: n & 15, hardcore: Boolean(n & 16) }; } d.id = sure(word());
  const end = ENDS[one()], user = sure(word()), pass = sure(word()), print = hex(take(32)).toUpperCase().match(/../g).join(':'), most = take(4).reduce((s, x) => s * 256 + x, 0), ways = []; if (!end) throw new Error('Not a link');
  while (at < b.length) { const kind_ = one(); if (kind_ > 2) throw new Error('Not a link'); const a = [...take([16, 4, 16][kind_])], h = hex(a), name = [() => `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}.local`, () => a.join('.'), () => h.match(/..../g).join(':')][kind_](), p = take(2); ways.push(`a=candidate:${ways.length + 1} 1 udp ${2130706431 - ways.length * 256} ${name} ${p[0] * 256 + p[1]} typ host`); }
  if (!ways.length || ways.length > MOST) throw new Error('Not a link');
  d.sdp = `${['v=0', 'o=- 1 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0', 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0', ...ways, `a=ice-ufrag:${user}`, `a=ice-pwd:${pass}`, `a=fingerprint:sha-256 ${print}`, `a=setup:${end}`, 'a=mid:0', 'a=sctp-port:5000', `a=max-message-size:${most}`].join('\r\n')}\r\n`; return d;
}
