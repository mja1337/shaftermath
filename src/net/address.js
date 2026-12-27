// Browsers hide their address behind a made-up name that some networks do not pass on.
/** Adds the real address next to it. Used by the local server, and by an invitation when the host has typed theirs in. */
export const reachable = (sdp, ips) => sdp.replace(/^a=candidate:(\S+) (\d+) (udp) (\d+) (\S+\.local) (\d+) (.*)$/gim, (line, id, part, kind, rank_, name, port, rest) => [line, ...ips.map((ip, i) => `a=candidate:${id}${i} ${part} ${kind} ${rank_} ${ip} ${port} ${rest}`)].join('\r\n'));
/** Whether this is an address on a home or office network, which is the only kind that is any use here. */
export const isLocal = (ip) => { const n = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(String(ip).trim())?.slice(1).map(Number); return Boolean(n) && n.every((x) => x < 256) && (n[0] === 10 || (n[0] === 192 && n[1] === 168) || (n[0] === 172 && n[1] > 15 && n[1] < 32) || (n[0] === 169 && n[1] === 254)); };
