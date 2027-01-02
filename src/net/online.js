// Online WebRTC co-op via the Cloudflare signaling Worker + Realtime TURN.
// Leaves LAN play (lobby.js / tools/lan.mjs) untouched and plugs straight into Host/Guest and Link.
import { Link } from './link.js';
import { greet } from './lobby.js';
import { Trace } from './trace.js';

export const SIGNAL_URL = 'https://shaftermath-signal.markaswr.workers.dev';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const GIVE_UP = 12000;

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

const sendWs = (ws, msg) => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg)); };

/** Keeps trickle ICE and a later restart on the signaling socket, so a 4G blip does not dump the player out of the party. */
function keepAlive(pc, link, send, { host = false } = {}) {
  const pending = [];
  const add = async (c) => { if (!c) return; if (!pc.remoteDescription) pending.push(c); else try { await pc.addIceCandidate(c); } catch { /* a late candidate from before a restart */ } };
  const flush = async () => { while (pending.length) await add(pending.shift()); };
  pc.onicecandidate = (e) => { if (e.candidate) send({ type: 'ice', candidate: e.candidate }); };
  let restarting = false, drop = 0, giveUp = 0;
  const restart = async () => {
    if (!host || restarting || pc.signalingState !== 'stable') return;
    restarting = true;
    try {
      const offer = await pc.createOffer({ iceRestart: true });
      await pc.setLocalDescription(offer);
      send({ type: 'offer', sdp: pc.localDescription.sdp, restart: true });
    } catch { /* the next failure will try again */ }
    restarting = false;
  };
  const recover = () => {
    if (link.closed) return;
    if (host) restart(); else send({ type: 'need-ice' });
    clearTimeout(giveUp); giveUp = setTimeout(() => { if (pc.connectionState !== 'connected' && pc.connectionState !== 'completed') link.closed = true; }, GIVE_UP);
  };
  link.recover = recover;
  pc.addEventListener('connectionstatechange', () => {
    if (pc.connectionState === 'connected' || pc.connectionState === 'completed') { clearTimeout(drop); clearTimeout(giveUp); }
    else if (pc.connectionState === 'disconnected') { clearTimeout(drop); drop = setTimeout(() => { if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') recover(); }, 2500); }
    else if (pc.connectionState === 'failed') recover();
  });
  return {
    add, flush,
    async hear(msg) {
      if (msg?.type === 'ice' && msg.candidate) await add(msg.candidate);
      else if (msg?.type === 'need-ice') recover();
      else if (msg?.type === 'offer' && msg.sdp && msg.restart) {
        await pc.setRemoteDescription({ type: 'offer', sdp: msg.sdp }); await flush();
        await pc.setLocalDescription(await pc.createAnswer());
        send({ type: 'answer', sdp: pc.localDescription.sdp, restart: true });
      } else if (msg?.type === 'answer' && msg.sdp && msg.restart) {
        await pc.setRemoteDescription({ type: 'answer', sdp: msg.sdp }); await flush();
      }
    },
    stop() { clearTimeout(drop); clearTimeout(giveUp); },
  };
}

/** Host side: opens a room on the signaling Worker and passes each connected Link to onLink. */
export class OnlineLobby {
  constructor(onLink, onClosed, { signalUrl = SIGNAL_URL, code = makeCode() } = {}) {
    Object.assign(this, { onLink, onClosed, signalUrl, code: code.trim().toUpperCase(), ws: null, open: false, peers: new Map(), early: new Map() });
  }

  async start() {
    const iceServers = await fetchIce(this.signalUrl);
    await new Promise((ok, no) => {
      const ws = this.ws = new WebSocket(wsUrl(this.signalUrl, this.code, 'host'));
      let ready = false;
      ws.onmessage = (e) => {
        let msg; try { msg = JSON.parse(e.data); } catch { return; }
        if (msg.type === 'ready' && !ready) { ready = this.open = true; ok(this); }
        else if (msg.type === 'offer' && msg.from && msg.sdp && !msg.restart) this.meet(msg, iceServers);
        else if (msg.from && this.peers.has(msg.from)) this.peers.get(msg.from).hear(msg);
        else if (msg.from) this.early.set(msg.from, [...(this.early.get(msg.from) || []), msg]);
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
    const send = (msg) => sendWs(this.ws, { ...msg, to: from });
    const session = keepAlive(pc, link, send, { host: true });
    this.peers.set(from, session);
    for (const msg of this.early.get(from) || []) session.hear(msg); this.early.delete(from);
    const close = link.close.bind(link); link.close = () => { session.stop(); this.peers.delete(from); this.early.delete(from); close(); };
    trace.watch(pc);
    try {
      await pc.setRemoteDescription({ type: 'offer', sdp });
      await session.flush();
      await pc.setLocalDescription(await pc.createAnswer());
      if (this.ws?.readyState !== WebSocket.OPEN) { link.close(); return; }
      send({ type: 'answer', sdp: pc.localDescription.sdp });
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
  let ws = null, session = null;
  try {
    ws = new WebSocket(wsUrl(signalUrl, clean, 'guest'));
    const send = (msg) => sendWs(ws, msg);
    session = keepAlive(pc, link, send);
    const close = link.close.bind(link); link.close = () => { session.stop(); if (ws && ws.readyState < 2) ws.close(); close(); };
    await new Promise((ok, no) => {
      const timer = setTimeout(() => no(new Error('Timed out waiting for the host')), 20000);
      const done = (fn, v) => { clearTimeout(timer); fn(v); };
      let answered = false;
      ws.onopen = async () => {
        try {
          await pc.setLocalDescription(await pc.createOffer());
          send({ type: 'offer', sdp: pc.localDescription.sdp });
        } catch (e) { done(no, e); }
      };
      ws.onmessage = async (e) => {
        let msg; try { msg = JSON.parse(e.data); } catch { return; }
        if (msg.type === 'answer' && msg.sdp && !answered) {
          answered = true;
          try { await pc.setRemoteDescription({ type: 'answer', sdp: msg.sdp }); await session.flush(); done(ok); } catch (e) { done(no, e); }
        } else session.hear(msg);
      };
      ws.onerror = () => done(no, new Error('Could not reach the online signaling server'));
      ws.onclose = () => { if (!answered) done(no, new Error('Could not join that room')); };
    });
    await link.open.catch(() => { throw new Error('Could not connect to the host'); });
    const w = await greet(link, hero);
    trace.end(true, 'Let in');
    return w;
  } catch (e) {
    session?.stop();
    ws?.close();
    trace.fail(e);
    link.close();
    throw e;
  }
}
