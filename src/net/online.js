// Online WebRTC co-op via the Cloudflare signaling Worker + Realtime TURN.
// Leaves LAN play (lobby.js / tools/lan.mjs) untouched and plugs straight into Host/Guest and Link.
import { Link } from './link.js';
import { gathered, greet } from './lobby.js';
import { Trace } from './trace.js';

export const SIGNAL_URL = 'https://shaftermath-signal.markaswr.workers.dev';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Generates a readable room code (no 0/O or 1/I confusion). */
export function makeCode(len = 6) {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return [...bytes].map((b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
}

/** Fetches short-lived STUN/TURN credentials from the Cloudflare Worker. */
export async function fetchIce(signalUrl = SIGNAL_URL) {
  const r = await fetch(`${signalUrl.replace(/\/$/, '')}/ice`, { cache: 'no-store' });
  if (!r.ok) throw new Error('Could not get online connection servers');
  const d = await r.json();
  if (!Array.isArray(d?.iceServers)) throw new Error('Invalid ICE server response');
  return d.iceServers;
}

const wsUrl = (signalUrl, code, role) =>
  `${signalUrl.replace(/\/$/, '').replace(/^http/, 'ws')}/room/${encodeURIComponent(code.trim().toUpperCase())}?role=${role}`;

/** Host side: opens a room on the signaling Worker and passes each connected Link to onLink. */
export class OnlineLobby {
  constructor(onLink, onClosed, { signalUrl = SIGNAL_URL, code = makeCode() } = {}) {
    Object.assign(this, { onLink, onClosed, signalUrl, code: code.trim().toUpperCase(), ws: null, open: false });
  }

  async start() {
    const iceServers = await fetchIce(this.signalUrl);
    await new Promise((ok, no) => {
      const ws = this.ws = new WebSocket(wsUrl(this.signalUrl, this.code, 'host'));
      let ready = false;
      ws.onmessage = (e) => {
        let msg; try { msg = JSON.parse(e.data); } catch { return; }
        if (msg.type === 'ready' && !ready) { ready = this.open = true; ok(this); }
        else if (msg.type === 'offer' && msg.from && msg.sdp) this.meet(msg, iceServers);
      };
      ws.onerror = () => { if (!ready) no(new Error('Could not reach the online signaling server')); };
      ws.onclose = () => {
        const was = this.open; this.open = false; this.ws = null;
        if (!ready) no(new Error('Room closed before opening'));
        else if (was) this.onClosed?.();
      };
    });
    return this;
  }

  async meet({ from, sdp }, iceServers) {
    const pc = new RTCPeerConnection({ iceServers }), link = new Link(pc), trace = new Trace('host');
    trace.watch(pc);
    try {
      await pc.setRemoteDescription({ type: 'offer', sdp });
      await pc.setLocalDescription(await pc.createAnswer());
      await gathered(pc);
      if (this.ws?.readyState !== WebSocket.OPEN) { link.close(); return; }
      this.ws.send(JSON.stringify({ type: 'answer', to: from, sdp: pc.localDescription.sdp }));
      await link.open;
      trace.end(true, 'Connected');
      if (this.open) this.onLink(link); else link.close();
    } catch (e) {
      trace.fail(e);
      link.close();
    }
  }

  /** No-op for online room codes (the Worker does not maintain a LAN lobby listing yet). */
  tell() {}

  close() {
    const ws = this.ws; this.open = false; this.ws = null;
    if (ws && ws.readyState < 2) ws.close(1000, 'Host closed room');
  }
}

/** Guest side: connects to a host's room code and returns { link, welcome }. */
export async function joinOnline(code, hero, { signalUrl = SIGNAL_URL } = {}) {
  const clean = String(code || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{4,8}$/.test(clean)) throw new Error('Enter a 4 to 8 character room code');

  const iceServers = await fetchIce(signalUrl);
  const pc = new RTCPeerConnection({ iceServers }), link = new Link(pc), trace = new Trace('friend');
  trace.watch(pc);
  let ws = null;
  try {
    ws = new WebSocket(wsUrl(signalUrl, clean, 'guest'));
    await new Promise((ok, no) => {
      const timer = setTimeout(() => no(new Error('Timed out waiting for the host')), 20000);
      const done = (fn, v) => { clearTimeout(timer); fn(v); };
      ws.onopen = async () => {
        try {
          await pc.setLocalDescription(await pc.createOffer());
          await gathered(pc);
          ws.send(JSON.stringify({ type: 'offer', sdp: pc.localDescription.sdp }));
        } catch (e) { done(no, e); }
      };
      ws.onmessage = async (e) => {
        let msg; try { msg = JSON.parse(e.data); } catch { return; }
        if (msg.type === 'answer' && msg.sdp) {
          try { await pc.setRemoteDescription({ type: 'answer', sdp: msg.sdp }); done(ok); } catch (e) { done(no, e); }
        }
      };
      ws.onerror = () => done(no, new Error('Could not reach the online signaling server'));
      ws.onclose = () => done(no, new Error('Could not join that room'));
    });
    ws.close(1000, 'Handshake done');
    ws = null;
    await link.open.catch(() => { throw new Error('Could not connect to the host'); });
    const w = await greet(link, hero);
    trace.end(true, 'Let in');
    return w;
  } catch (e) {
    ws?.close();
    trace.fail(e);
    link.close();
    throw e;
  }
}
