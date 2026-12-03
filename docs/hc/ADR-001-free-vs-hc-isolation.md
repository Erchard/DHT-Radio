# ADR-001 — Free mesh vs commercial RadioApp vs AXYGATE HC isolation

**Status:** Accepted  
**Date:** 2026-12-03  
**Updated:** 2026-12-03 — commercial RadioApp restored at `/`; HC at `/hc/`

## Context

The monorepo ships three surfaces on one domain:

- **Commercial RadioApp (AXYGATE PTG)** at `/`
- **Free anonymous radio mesh** at `/free/`
- **AXYGATE HC (Human Connection / Quantum)** at `/hc/`

They must improve independently. HC requirements (accounts, SFU, floor control, payments) must never constrain Free or the commercial RadioApp mesh.

## Decision

1. **Free** keeps serverless discovery (Nostr / BroadcastChannel / Manual SDP / optional Rust DHT). No accounts, no LiveKit, no floor server, no payments.
2. **Commercial RadioApp** is a separate moderated mesh (`COMMERCIAL_MESH_CONFIG`) with policy only in `apps/commercial`. Same faceplate/DSP core as Free; isolated appId/room.
3. **HC** is server-authoritative: Go control plane + PostgreSQL + LiveKit SFU + WSS realtime. UI is `packages/hc-ui`, never `RadioApp`.
4. Shared infrastructure is limited to TLS, nginx routing, CDN, and coturn (separate TURN realms/credentials preferred).
5. Dependency firewall: `apps/free` and `packages/radio-*` must not import `apps/hc`, `services/*`, LiveKit admin SDKs, or HC moderation modules. Moderated policy stays in `apps/commercial` only.
6. Auth cookies for HC use the `hc_` prefix and must not be required by Free or commercial RadioApp.
7. Distinct mesh / media namespaces: Free Trystero `appId` stays `kv84-dht-radio-v1`; commercial uses `axycode-commercial-radio-v1`; HC uses LiveKit rooms keyed by Space UUID.

## Consequences

- Root site build: commercial → `dist/`, Free → `dist/free/`, HC → `dist/hc/`.
- CI keeps Free / commercial radio and HC as separable concerns.
- `packages/radio-core` is shared faceplate/DSP/mesh for Free + commercial RadioApp only. HC never imports it.
