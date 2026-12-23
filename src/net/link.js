// A direct line between two browsers. Channel a always arrives, in order; channel b is for positions, where only the newest matters.
const PART = 15000, LIMIT = 4e6;

export class Link {
  /** @param pc an RTCPeerConnection that has not been offered yet */
  constructor(pc) {
    this.inbox = []; this.closed = false; this.parts = []; this.size = 0; this.pc = pc; if (!pc) return;
    this.a = pc.createDataChannel('a', { negotiated: true, id: 0 }); this.b = pc.createDataChannel('b', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 });
    this.a.onmessage = (e) => {
      const d = e.data; if (typeof d !== 'string') return;
      this.parts.push(d.slice(1)); this.size += d.length; if (this.size > LIMIT) { this.close(); return; }
      if (d[0] === '.') { const s = this.parts.join(''); this.parts = []; this.size = 0; this.take(s, false); }
    };
    this.b.onmessage = (e) => { if (typeof e.data === 'string' && e.data.length < LIMIT) this.take(e.data, true); };
    this.a.onclose = () => { this.closed = true; };
    pc.onconnectionstatechange = () => { if (['failed', 'closed'].includes(pc.connectionState)) this.closed = true; };
    this.open = new Promise((ok, no) => { this.a.onopen = () => ok(this); setTimeout(() => no(new Error('No answer')), 20000); }); this.open.catch(() => {});
  }
  take(s, fast) {
    let d; try { d = JSON.parse(s); } catch { return; }
    if (fast) this.inbox.push(['now', d]); else if (Array.isArray(d)) for (const m of d) if (Array.isArray(m) && typeof m[0] === 'string') this.inbox.push(m);
    if (this.inbox.length > 20000) this.close();
  }
  drain() { const l = this.inbox; if (l.length) this.inbox = []; return l; }
  /** @param list messages, each [kind, ...data] */
  send(list) {
    if (this.closed || this.a.readyState !== 'open') return;
    const s = JSON.stringify(list); for (let i = 0; i < s.length; i += PART) this.a.send((i + PART < s.length ? '+' : '.') + s.slice(i, i + PART));
  }
  fast(d) { if (!this.closed && this.b.readyState === 'open' && this.b.bufferedAmount < 60000) this.b.send(JSON.stringify(d)); }
  close() { this.closed = true; this.pc?.close(); }
}

/** Two ends of a line inside one program, for tests. Everything is still turned into text and back. */
export function pair() {
  const A = new Link(null), B = new Link(null);
  for (const [me, to] of [[A, B], [B, A]]) { me.sent = 0; me.send = (l) => { if (!me.closed) { const s = JSON.stringify(l); me.sent += s.length; to.take(s, false); } }; me.fast = (d) => { if (!me.closed) { const s = JSON.stringify(d); me.sent += s.length; to.take(s, true); } }; me.close = () => { A.closed = B.closed = true; }; }
  return [A, B];
}
