// What happened in a co-op game, in plain text, one line for each thing. The host's browser hands it to the local server,
// which keeps it in the logs folder on the hosting computer, so that a problem can be looked into afterwards.
const EVERY = 2, KEEP = 3000, BATCH = 150;
const two = (n) => String(n).padStart(2, '0');

export class Journal {
  /** @param send (lines) => promise, which fails if they were not stored */
  constructor(send, clock = () => new Date()) { Object.assign(this, { send, clock, lines: [], t: EVERY, busy: false, dropped: 0 }); }
  add(text) {
    const d = this.clock(); this.lines.push(`${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}  ${String(text).replace(/\s*\n\s*/g, ' < ').slice(0, 900)}`);
    if (this.lines.length > KEEP) { this.dropped += 500; this.lines.splice(0, 500); }
  }
  tick(dt) { if ((this.t -= dt) <= 0) { this.t = EVERY; this.flush(); } }
  /** Lines that could not be stored are kept for the next try. */
  async flush() {
    if (this.busy || !this.lines.length) return; this.busy = true; if (this.dropped) { this.lines.unshift(`(${this.dropped} lines were lost here)`); this.dropped = 0; }
    const batch = this.lines.splice(0, BATCH); try { await this.send(batch); } catch { this.lines.unshift(...batch); this.busy = false; return; }
    this.busy = false; if (this.closing) this.flush();
  }
  /** Sends whatever is left. */
  close() { this.closing = true; this.flush(); }
}

/** The browser, the system and the screen, in a few words. Nothing that says whose computer it is. */
export function machine(quality = '') {
  const ua = globalThis.navigator?.userAgent || '', b = /(EdgiOS|EdgA|Edg|OPR|FxiOS|Firefox|CriOS|Chrome|Version)\/(\d+)/.exec(ua.replace(/Chrome\/\d+.*(?=(EdgA|Edg|OPR)\/)/, '')), name = { Edg: 'Edge', EdgA: 'Edge', EdgiOS: 'Edge', OPR: 'Opera', Version: 'Safari', CriOS: 'Chrome', FxiOS: 'Firefox' }[b?.[1]] || b?.[1] || 'a browser';
  return `${name} ${b?.[2] || ''} on ${/iPhone|iPod/.test(ua) ? 'an iPhone' : /iPad/.test(ua) || (/Mac/.test(ua) && globalThis.navigator?.maxTouchPoints > 1) ? 'an iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'a Mac' : /Linux|X11/.test(ua) ? 'Linux' : 'something else'}, window ${globalThis.innerWidth || 0}x${globalThis.innerHeight || 0}${globalThis.devicePixelRatio > 1 ? ` at ${+globalThis.devicePixelRatio.toFixed(2)}x` : ''}, ${globalThis.navigator?.hardwareConcurrency || '?'} cores, graphics ${quality || 'unknown'}`;
}
