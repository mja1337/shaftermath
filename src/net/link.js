// A direct line between two browsers. Channel a always arrives, in order; channel b is for positions, where only the newest matters.
const PART = 15000, LIMIT = 4e6;
/** A whole floor is about 50 KB. Anything far beyond that is a mistake, and worth a line in the log. */
const HUGE = 3e5;

export class Link {
  /** @param pc an RTCPeerConnection that has not been offered yet @param now it is about to connect. If not, it waits for a person to pass something on, and soon() says when that has happened */
  constructor(pc, now = true) {
    this.inbox = []; this.closed = false; this.sent = 0; this.parts = []; this.size = 0; this.pc = pc; if (!pc) return;
    this.a = pc.createDataChannel('a', { negotiated: true, id: 0 }); this.b = pc.createDataChannel('b', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 });
    this.a.onmessage = (e) => {
      const d = e.data; if (typeof d !== 'string') return;
      this.parts.push(d.slice(1)); this.size += d.length; if (this.size > LIMIT) { this.close(); return; }
      if (d[0] === '.') { const s = this.parts.join(''); this.parts = []; this.size = 0; this.take(s, false); }
    };
    this.b.onmessage = (e) => { if (typeof e.data === 'string' && e.data.length < LIMIT) this.take(e.data, true); };
    this.a.onclose = () => { this.closed = true; };
    let up = false; pc.onconnectionstatechange = () => { if (pc.connectionState === 'closed' || (pc.connectionState === 'failed' && (now || up))) { if (this.recover) this.recover(); else this.closed = true; } }; // until then, one side has been trying alone and gives up now and again. Online play sets recover, and tries the line again before giving up
    this.open = new Promise((ok, no) => { this.a.onopen = () => { up = true; ok(this); }; this.late = (ms = 20000) => { const t = setTimeout(() => no(new Error('No answer')), ms), off = () => clearTimeout(t); this.open.then(off, off); }; this.off = no; }); this.open.catch(() => {}); if (now) this.late();
  }
  take(s, fast) {
    let d; try { d = JSON.parse(s); } catch { return; }
    if (fast) this.inbox.push(['now', d]); else if (Array.isArray(d)) for (const m of d) if (Array.isArray(m) && typeof m[0] === 'string') this.inbox.push(m);
    if (this.inbox.length > 20000) this.close();
  }
  drain() { const l = this.inbox; if (l.length) this.inbox = []; return l; }
  /** Notes a message that is much too big. The other end hangs up when it is over the limit, so that one is left out. */
  weigh(list, s) { if (s.length < HUGE) return false; const [kind, size] = list.map((m) => [m[0], JSON.stringify(m).length]).sort((a, b) => b[1] - a[1])[0]; this.heavy?.(kind, size); return s.length > LIMIT * 0.9; }
  /** @param list messages, each [kind, ...data] */
  send(list) {
    if (this.closed || this.a.readyState !== 'open') return false;
    const s = JSON.stringify(list); if (this.weigh(list, s)) return true; this.sent += s.length; for (let i = 0; i < s.length; i += PART) this.a.send((i + PART < s.length ? '+' : '.') + s.slice(i, i + PART)); return true;
  }
  fast(d) { if (this.closed || this.b.readyState !== 'open' || this.b.bufferedAmount >= 60000) return; const s = JSON.stringify(d); this.sent += s.length; this.b.send(s); }
  /** From now on the other side should answer within seconds. A browser gives up on an address after 15, so there is time for a second go. */
  soon() { this.late(35000); return this.open; }
  close() { this.closed = true; this.pc?.close(); this.off?.(new Error('Closed')); }
}

/** Two ends of a line inside one program, for tests. Everything is still turned into text and back. */
export function pair() {
  const A = new Link(null), B = new Link(null);
  for (const [me, to] of [[A, B], [B, A]]) { me.sent = 0; me.send = (l) => { if (!me.closed) { const s = JSON.stringify(l); if (me.weigh(l, s)) return; me.sent += s.length; to.take(s, false); } }; me.fast = (d) => { if (!me.closed) { const s = JSON.stringify(d); me.sent += s.length; to.take(s, true); } }; me.close = () => { A.closed = B.closed = true; }; }
  return [A, B];
}
