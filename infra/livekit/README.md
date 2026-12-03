# LiveKit for AXYGATE HC

HC media plane is **isolated from Free Nostr mesh**.

## Local / VPS baseline

1. Install LiveKit server (OSS) and point `HC_LIVEKIT_URL`, `HC_LIVEKIT_API_KEY`, `HC_LIVEKIT_API_SECRET`.
2. Reuse coturn on axygate.com with a **separate TURN realm/credentials** for HC when possible.
3. Do **not** enable recording egress in production configs.
4. Morse station and Free Trystero `appId` must never join LiveKit rooms.

## Token rules

- Join: `canSubscribe=true`, `canPublish=false`
- After floor grant: media-adapter upgrades publish for mic or mic+camera only
- On release/revoke: stop tracks client-side and clear publish permission server-side
