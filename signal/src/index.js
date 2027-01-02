// Minimal Cloudflare Worker for Shaftermath online co-op PoC:
// - GET /ice        -> short-lived TURN/STUN credentials (secrets stay server-side)
// - WS  /room/:code -> relays WebRTC offer/answer/ICE between host and guests

const ALLOWED_ORIGINS = new Set([
  'https://mja1337.github.io',
  'http://localhost:8080',
  'http://127.0.0.1:8080',
]);

function corsHeaders(request) {
  const origin = request.headers.get('Origin') || '';
  const allow = ALLOWED_ORIGINS.has(origin) || origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:')
    ? origin
    : 'https://mja1337.github.io';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
  };
}

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request);
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });

    const url = new URL(request.url);

    if (url.pathname === '/ice') {
      if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) {
        return Response.json(
          { error: 'TURN secrets are not configured on this Worker yet.' },
          { status: 500, headers: cors }
        );
      }

      const res = await fetch(
        `https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ ttl: 3600 }),
        }
      );

      if (!res.ok) {
        return Response.json({ error: 'Failed to generate ICE credentials' }, { status: 502, headers: cors });
      }
      const data = await res.json();
      return Response.json(data, { headers: cors });
    }

    const match = url.pathname.match(/^\/room\/([A-Z0-9]{4,8})$/i);
    if (match && request.headers.get('Upgrade') === 'websocket') {
      const code = match[1].toUpperCase();
      const id = env.ROOMS.idFromName(code);
      return env.ROOMS.get(id).fetch(request);
    }

    return new Response('Shaftermath signaling OK', { status: 200, headers: cors });
  },
};

export class Room {
  constructor(state) {
    this.state = state;
  }

  async fetch(request) {
    const url = new URL(request.url);
    const role = url.searchParams.get('role') === 'host' ? 'host' : 'guest';

    // Cap room size for safety during PoC
    const guests = this.state.getWebSockets('guest').length;
    const hosts = this.state.getWebSockets('host').length;
    if (role === 'host' && hosts >= 1) return new Response('Room already has a host', { status: 409 });
    if (role === 'guest' && guests >= 8) return new Response('Room is full', { status: 403 });

    const [client, server] = Object.values(new WebSocketPair());
    const peerId = crypto.randomUUID().slice(0, 8);

    this.state.acceptWebSocket(server, [role, peerId]);
    server.send(JSON.stringify({ type: 'ready', peerId, role }));

    if (role === 'guest') {
      for (const ws of this.state.getWebSockets('host')) {
        ws.send(JSON.stringify({ type: 'peer-joined', peerId }));
      }
    }

    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > 64000) return;
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    const [role, peerId] = this.state.getTags(ws);
    const out = JSON.stringify({ ...msg, from: peerId });

    if (role === 'host' && typeof msg.to === 'string') {
      for (const target of this.state.getWebSockets(msg.to)) target.send(out);
    } else if (role === 'guest') {
      for (const host of this.state.getWebSockets('host')) host.send(out);
    }
  }

  webSocketClose(ws) {
    const [role, peerId] = this.state.getTags(ws);
    if (role === 'host') {
      for (const g of this.state.getWebSockets('guest')) g.close(1000, 'Host left');
    } else {
      for (const h of this.state.getWebSockets('host')) {
        h.send(JSON.stringify({ type: 'peer-left', peerId }));
      }
    }
  }
}
