import http from 'node:http';
import { WebSocketServer } from 'ws';

const PORT = Number(process.env.NOSTR_RELAY_PORT || 7777);
const HOST = process.env.NOSTR_RELAY_HOST || '127.0.0.1';
const MAX_STORED = Number(process.env.NOSTR_RELAY_MAX_EVENTS || 5000);
const EPHEMERAL_TTL_MS = Number(process.env.NOSTR_RELAY_EPHEMERAL_TTL_MS || 120_000);

/** @type {Map<string, { event: object, expiresAt: number | null }>} */
const store = new Map();

/** @type {WeakMap<object, Map<string, object[]>>} */
const subscriptions = new WeakMap();

const NIP11 = {
  name: 'AXYGATE Nostr Relay',
  description: 'Signaling-only relay for AXYGATE / AXYCODE DHT radio mesh (Trystero).',
  software: 'https://axygate.com/',
  supported_nips: [1, 11, 16],
  limitation: {
    max_message_length: 262144,
    max_subscriptions: 64,
    max_filters: 16,
    max_limit: 500,
    auth_required: false,
    payment_required: false,
  },
};

function isEphemeralKind(kind) {
  return kind >= 20000 && kind < 30000;
}

function pruneStore() {
  const now = Date.now();
  for (const [id, row] of store) {
    if (row.expiresAt != null && row.expiresAt <= now) store.delete(id);
  }
  while (store.size > MAX_STORED) {
    const oldest = store.keys().next().value;
    if (oldest == null) break;
    store.delete(oldest);
  }
}

function matchesFilter(event, filter) {
  if (filter.ids?.length && !filter.ids.some((id) => event.id.startsWith(id))) return false;
  if (filter.authors?.length && !filter.authors.some((a) => event.pubkey.startsWith(a))) {
    return false;
  }
  if (filter.kinds?.length && !filter.kinds.includes(event.kind)) return false;
  if (filter.since != null && event.created_at < filter.since) return false;
  if (filter.until != null && event.created_at > filter.until) return false;

  for (const [key, values] of Object.entries(filter)) {
    if (!key.startsWith('#') || !Array.isArray(values) || values.length === 0) continue;
    const tagName = key.slice(1);
    const tagValues = event.tags
      .filter((t) => Array.isArray(t) && t[0] === tagName)
      .map((t) => t[1]);
    if (!values.some((v) => tagValues.includes(v))) return false;
  }
  return true;
}

function sendJson(ws, payload) {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(payload));
}

function broadcastEvent(event) {
  for (const client of wss.clients) {
    if (client.readyState !== client.OPEN) continue;
    const subs = subscriptions.get(client);
    if (!subs) continue;
    for (const [subId, filters] of subs) {
      if (filters.some((f) => matchesFilter(event, f))) {
        sendJson(client, ['EVENT', subId, event]);
      }
    }
  }
}

function acceptEvent(raw) {
  if (!raw || typeof raw !== 'object') return 'invalid event';
  const { id, pubkey, created_at, kind, tags, content, sig } = raw;
  if (typeof id !== 'string' || id.length !== 64) return 'invalid id';
  if (typeof pubkey !== 'string' || pubkey.length !== 64) return 'invalid pubkey';
  if (!Number.isInteger(created_at)) return 'invalid created_at';
  if (!Number.isInteger(kind)) return 'invalid kind';
  if (!Array.isArray(tags)) return 'invalid tags';
  if (typeof content !== 'string') return 'invalid content';
  if (typeof sig !== 'string' || sig.length < 64) return 'invalid sig';
  if (Buffer.byteLength(JSON.stringify(raw), 'utf8') > 262144) return 'event too large';
  return null;
}

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && (req.headers.accept || '').includes('application/nostr+json')) {
    res.writeHead(200, {
      'content-type': 'application/nostr+json; charset=utf-8',
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'Accept',
    });
    res.end(JSON.stringify(NIP11));
    return;
  }
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'Accept',
      'access-control-allow-methods': 'GET, OPTIONS',
    });
    res.end();
    return;
  }
  res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
  res.end('AXYGATE Nostr relay — connect via WebSocket (wss://axygate.com/nostr)\n');
});

const wss = new WebSocketServer({ server, maxPayload: 262144 });

wss.on('connection', (ws) => {
  subscriptions.set(ws, new Map());

  ws.on('message', (data) => {
    let msg;
    try {
      msg = JSON.parse(String(data));
    } catch {
      sendJson(ws, ['NOTICE', 'invalid json']);
      return;
    }
    if (!Array.isArray(msg) || msg.length < 1) {
      sendJson(ws, ['NOTICE', 'invalid message']);
      return;
    }

    const type = msg[0];
    const subs = subscriptions.get(ws) || new Map();

    if (type === 'EVENT') {
      const event = msg[1];
      const err = acceptEvent(event);
      if (err) {
        sendJson(ws, ['OK', event?.id || '', false, `invalid: ${err}`]);
        return;
      }
      pruneStore();
      const expiresAt = isEphemeralKind(event.kind) ? Date.now() + EPHEMERAL_TTL_MS : null;
      if (!isEphemeralKind(event.kind) || expiresAt != null) {
        store.set(event.id, { event, expiresAt });
      }
      sendJson(ws, ['OK', event.id, true, '']);
      broadcastEvent(event);
      return;
    }

    if (type === 'REQ') {
      const subId = msg[1];
      const filters = msg.slice(2);
      if (typeof subId !== 'string' || subId.length === 0) {
        sendJson(ws, ['NOTICE', 'invalid subscription id']);
        return;
      }
      if (filters.length === 0 || filters.length > 16) {
        sendJson(ws, ['NOTICE', 'invalid filters']);
        return;
      }
      if (subs.size >= 64 && !subs.has(subId)) {
        sendJson(ws, ['CLOSED', subId, 'error: too many subscriptions']);
        return;
      }
      subs.set(subId, filters);
      subscriptions.set(ws, subs);
      pruneStore();
      for (const { event } of store.values()) {
        if (filters.some((f) => matchesFilter(event, f))) {
          sendJson(ws, ['EVENT', subId, event]);
        }
      }
      sendJson(ws, ['EOSE', subId]);
      return;
    }

    if (type === 'CLOSE') {
      const subId = msg[1];
      if (typeof subId === 'string') subs.delete(subId);
      return;
    }

    sendJson(ws, ['NOTICE', `unsupported: ${String(type)}`]);
  });

  ws.on('close', () => {
    subscriptions.delete(ws);
  });
});

setInterval(pruneStore, 30_000).unref?.();

server.listen(PORT, HOST, () => {
  console.log(`[axycode-nostr-relay] listening on http://${HOST}:${PORT}`);
});
