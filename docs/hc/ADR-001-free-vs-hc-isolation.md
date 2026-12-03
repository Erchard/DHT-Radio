# ADR-001 — Free mesh vs AXYGATE HC isolation

**Status:** Accepted  
**Date:** 2026-12-03

## Context

The monorepo ships two products on one domain:

- Free anonymous radio mesh at `/free/`
- AXYGATE HC (commercial Human Connection) at `/`

They must improve independently. Commercial requirements (accounts, SFU, floor control, moderation, payments) must never constrain Free.

## Decision

1. **Free** keeps serverless discovery (Nostr / BroadcastChannel / Manual SDP / optional Rust DHT). No accounts, no LiveKit, no floor server, no payments.
2. **HC** is server-authoritative: Go control plane + PostgreSQL + LiveKit SFU + WSS realtime.
3. Shared infrastructure is limited to TLS, nginx routing, CDN, and coturn (separate TURN realms/credentials preferred).
4. Dependency firewall: `apps/free` and `packages/radio-*` must not import `apps/hc`, `apps/commercial`, `services/*`, LiveKit admin SDKs, or HC moderation modules.
5. Auth cookies for HC use the `hc_` prefix and must not be required by Free.
6. Distinct mesh / media namespaces: Free Trystero `appId` stays `kv84-dht-radio-v1`; HC uses LiveKit rooms keyed by Space UUID — never the Free Nostr room.

## Consequences

- Root site build produces HC into `dist/` and Free into `dist/free/`.
- CI runs Free and HC as separate jobs; Free regressions block Free release without forcing HC code changes into radio-core.
- `packages/radio-core` is Free-only UI/DSP/mesh. HC uses `packages/hc-ui` and `packages/hc-contracts`.
