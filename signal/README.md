# Shaftermath Signaling Worker (Cloudflare)

Tiny PoC signaling + TURN credential Worker for online WebRTC co-op.

- `GET /ice` — mints short-lived STUN/TURN credentials from Cloudflare Realtime TURN (your API token stays server-side).
- `WS /room/<CODE>?role=host|guest` — relays WebRTC offer/answer/ICE messages via a SQLite Durable Object with WebSocket Hibernation.

## First-time deploy (secrets stay off GitHub)

Run from `signal/`:

```powershell
npm.cmd install
npx wrangler login
npx wrangler secret put TURN_KEY_ID
npx wrangler secret put TURN_KEY_API_TOKEN
npx wrangler deploy
```

`wrangler secret put` encrypts your credentials directly inside Cloudflare. Never commit `TURN_KEY_ID`, `TURN_KEY_API_TOKEN`, or `.dev.vars` to git.

## Local dev

Create `signal/.dev.vars` (gitignored):

```env
TURN_KEY_ID=your-turn-key-id
TURN_KEY_API_TOKEN=your-turn-api-token
```

Then run `npm.cmd run dev`.
