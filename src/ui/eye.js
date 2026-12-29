// The camera, for reading the QR code on a friend's screen. The picture never leaves this page, and the camera is off again as soon as nobody can see what it sees.
import { scan } from '../core/scan.js';
import { handheld } from '../core/touch.js';
import { device } from '../core/keep.js';

/** How big a picture it looks for a code in, and how often at most, in milliseconds. */
const SIDE = 720, EVERY = 130;
/** Whether there may be a camera at all. Browsers only allow it on a page that came over a safe line, so not on one from another computer in the house. */
export const seeing = () => Boolean(globalThis.isSecureContext && globalThis.navigator?.mediaDevices?.getUserMedia);
const WHY = { NotAllowedError: 'The camera is not allowed here. Press the sign next to the page’s address, allow the camera, and try again. Or use links instead', app: 'The camera is not allowed here. Close the game, open it again, and allow the camera when it asks. Or use links instead', NotFoundError: 'There is no camera here. Use links instead', NotReadableError: 'Another app is using the camera. Close that one, then try again' };
/** A tick in place of the picture, for a moment: it has been read, and whoever scans this screen next does not get that code by mistake. */
const REST = 2500, tick = (c) => { const g = c.getContext('2d'), w = c.width, m = c.classList.contains('mirror'); g.setTransform(m ? -1 : 1, 0, 0, 1, m ? w : 0, 0); g.fillStyle = '#0f2a1c'; g.fillRect(0, 0, w, w); g.strokeStyle = '#7dffb0'; g.lineWidth = w * 0.06; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(w * 0.32, w * 0.52); g.lineTo(w * 0.45, w * 0.65); g.lineTo(w * 0.69, w * 0.37); g.stroke(); g.setTransform(1, 0, 0, 1, 0, 0); };
const dark = (stream) => { for (const t of stream?.getTracks() || []) t.stop(); };

export class Eye {
  /** @param found gets what a code says, and answers whether it was one of ours. @param changed is called when there is something else to draw. It draws what it sees on every canvas with data-eye */
  constructor(found, changed) { Object.assign(this, { found, changed, state: 'asking', problem: '', ids: [], blind: 0, at: 0, said: '', saidAt: 0, rest: 0, odd: false }); this.hide = () => { if (document.hidden) this.close(); }; document.addEventListener('visibilitychange', this.hide); this.start(); }
  async start(id) {
    const turn = this.turn = {}; dark(this.stream); this.stream = null;
    try {
      const size = { width: { ideal: 1280 }, height: { ideal: 720 } }, stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: id ? { ...size, deviceId: { exact: id } } : handheld() ? { ...size, facingMode: { ideal: 'environment' } } : size }); if (this.turn !== turn) { dark(stream); return; }
      this.stream = stream; const [track] = stream.getVideoTracks(), is = track.getSettings?.() || {}; this.id = is.deviceId; this.away = is.facingMode === 'environment'; track.onended = () => { if (this.turn === turn) this.close(); };
      if (!this.video) { this.video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, className: 'lens-in' }); document.body.append(this.video); } this.video.srcObject = stream; await this.video.play(); if (this.turn !== turn) return;
      this.ids = (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter((d) => d.kind === 'videoinput').map((d) => d.deviceId); if (this.turn !== turn) return; this.state = 'on'; this.blind = 0; if (!this.frame) this.look();
    } catch (e) { if (this.turn !== turn) return; this.close(WHY[e.name === 'NotAllowedError' && device().app ? 'app' : e.name] || 'The camera did not start. Use links instead'); return; }
    this.changed();
  }
  /** The next camera, for a computer that has several. */
  next() { this.start(this.ids[(this.ids.indexOf(this.id) + 1) % this.ids.length]); }
  look() {
    this.frame = requestAnimationFrame(() => this.look()); const v = this.video, page = document.querySelector('canvas[data-eye]'), w = v.videoWidth, h = v.videoHeight, side = Math.min(w, h), now = performance.now(); if (!page) { if (++this.blind > 30) this.close(); return; } this.blind = 0; if (now < this.rest) { tick(page); return; } if (!side || v.readyState < 2) return;
    const l = (w - side) / 2, t = (h - side) / 2; page.getContext('2d').drawImage(v, l, t, side, side, 0, 0, page.width, page.height); if (now < this.at) return;
    const n = Math.min(SIDE, side), c = this.page ||= document.createElement('canvas'); if (c.width !== n) c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(v, l, t, side, side, 0, 0, n, n); const { data } = g.getImageData(0, 0, n, n), grey = new Uint8Array(n * n); for (let i = 0; i < grey.length; i++) grey[i] = (data[i * 4] * 77 + data[i * 4 + 1] * 151 + data[i * 4 + 2] * 28) >> 8;
    this.odd = !this.odd; const text = scan(grey, n, n, this.odd ? 1.16 : 1.04), took = performance.now() - now; this.at = now + Math.max(EVERY, took * 4); // a slow phone has a game to draw as well
    if (text && (text !== this.said || now - this.saidAt > 4000)) { this.said = text; this.saidAt = now; if (this.found(text)) this.rest = now + REST; }
  }
  close(problem = '') {
    if (this.state === 'off') return; this.state = 'off'; this.problem = problem; this.turn = null; dark(this.stream); this.stream = null; cancelAnimationFrame(this.frame); this.video?.remove(); document.removeEventListener('visibilitychange', this.hide); this.changed();
  }
}
